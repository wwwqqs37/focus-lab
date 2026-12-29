import {
  AMBIENT_PRESETS,
  buildHeatmapDays,
  computeStreak,
  formatClock,
  generateBrownNoise,
  generatePinkNoise,
  generateWhiteNoise,
  todayKey,
} from "./dsp.js";

const STORAGE_KEY = "focus_lab_log_v1";
const CIRC = 2 * Math.PI * 96;

const CHANNELS = [
  { id: "rain", label: "细雨滴答", color: "#56bdf8" },
  { id: "ocean", label: "深海浪潮", color: "#38d6f5" },
  { id: "hearth", label: "暖炉劈啪", color: "#f5b96b" },
  { id: "pink", label: "粉红咖啡噪", color: "#fb7185" },
  { id: "brown", label: "布朗深空噪", color: "#4ade9a" },
];

const clockEl = document.getElementById("clock");
const clockSub = document.getElementById("clock-sub");
const ringFg = document.getElementById("ring-fg");
const btnStart = document.getElementById("btn-start");
const btnReset = document.getElementById("btn-reset");
const btnLogDemo = document.getElementById("btn-log-demo");
const mixerEl = document.getElementById("mixer");
const presetWrap = document.getElementById("preset-buttons");
const heatmapEl = document.getElementById("heatmap");
const statToday = document.getElementById("stat-today");
const statStreak = document.getElementById("stat-streak");
const statTotal = document.getElementById("stat-total");

let mode = "focus";
let totalSec = 25 * 60;
let leftSec = totalSec;
let running = false;
let intervalId = null;

let mix = { ...AMBIENT_PRESETS.library.mix };
let activePreset = "library";

let audioCtx = null;
let gains = {};

function loadLog() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveLog(map) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function addFocusMinutes(minutes) {
  const log = loadLog();
  const key = todayKey();
  log[key] = (Number(log[key]) || 0) + minutes;
  saveLog(log);
  renderStatsAndHeatmap();
}

function renderStatsAndHeatmap() {
  const log = loadLog();
  const todayMin = Number(log[todayKey()] || 0);
  const totalMin = Object.values(log).reduce((a, b) => a + Number(b || 0), 0);
  const streak = computeStreak(log);

  statToday.textContent = `${todayMin}m`;
  statStreak.textContent = `${streak} 天`;
  statTotal.textContent = `${totalMin}m`;

  const days = buildHeatmapDays(log, 70);
  heatmapEl.innerHTML = days
    .map((d) => {
      const cls =
        d.minutes >= 100 ? "lv4" : d.minutes >= 50 ? "lv3" : d.minutes >= 25 ? "lv2" : d.minutes > 0 ? "lv1" : "";
      return `<div class="heat-cell ${cls}" title="${d.key}：${d.minutes} 分钟"></div>`;
    })
    .join("");
}

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const len = audioCtx.sampleRate * 4;

  const makeLoop = (samples) => {
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    buf.getChannelData(0).set(samples);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start();
    return src;
  };

  const makeChannel = (id, samples, filterType, freq, q = 0.7) => {
    const src = makeLoop(samples);
    const filt = audioCtx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = audioCtx.createGain();
    g.gain.value = (mix[id] || 0) * 0.25;
    src.connect(filt);
    filt.connect(g);
    g.connect(audioCtx.destination);
    gains[id] = g;
  };

  makeChannel("rain", generateWhiteNoise(len, 11), "bandpass", 2400, 0.5);
  makeChannel("ocean", generateBrownNoise(len, 22), "lowpass", 420, 0.9);
  makeChannel("hearth", generatePinkNoise(len, 33), "lowpass", 680, 1.2);
  makeChannel("pink", generatePinkNoise(len, 44), "lowpass", 3600, 0.5);
  makeChannel("brown", generateBrownNoise(len, 55), "lowpass", 280, 0.7);
}

function applyGain(id, value) {
  mix[id] = value;
  if (gains[id] && audioCtx) {
    gains[id].gain.setTargetAtTime(value * 0.25, audioCtx.currentTime, 0.08);
  }
}

function renderMixer() {
  mixerEl.innerHTML = CHANNELS.map(
    (c) => `
    <div class="mix-row">
      <span class="mix-name" style="color:${c.color};">${c.label}</span>
      <input type="range" min="0" max="1" step="0.02" value="${mix[c.id] ?? 0}" data-ch="${c.id}" aria-label="${c.label}音量" />
      <span class="mix-val" id="val-${c.id}">${Math.round((mix[c.id] ?? 0) * 100)}%</span>
    </div>
  `
  ).join("");
}

function renderPresets() {
  presetWrap.innerHTML = Object.entries(AMBIENT_PRESETS)
    .map(
      ([id, p]) => `<button class="preset-btn ${id === activePreset ? "is-active" : ""}" data-preset="${id}" type="button">${p.label}</button>`
    )
    .join("");
}

function renderTimer() {
  clockEl.textContent = formatClock(leftSec);
  const progress = totalSec > 0 ? leftSec / totalSec : 1;
  ringFg.style.strokeDashoffset = String(CIRC * (1 - progress));
  ringFg.style.stroke = mode === "focus" ? "#4ade9a" : mode === "short" ? "#56bdf8" : "#f5b96b";
  clockSub.textContent = running
    ? mode === "focus" ? "深度专注中…" : "放松休息中…"
    : leftSec === totalSec ? "准备开始" : "已暂停";
  btnStart.textContent = running ? "暂停" : "开始专注";
}

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    clearInterval(intervalId);
    running = false;
    mode = btn.dataset.mode;
    totalSec = Number(btn.dataset.min) * 60;
    leftSec = totalSec;
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
    renderTimer();
  });
});

btnStart.addEventListener("click", () => {
  if (running) {
    clearInterval(intervalId);
    running = false;
    renderTimer();
    return;
  }
  ensureAudio();
  running = true;
  renderTimer();
  intervalId = setInterval(() => {
    leftSec -= 1;
    if (leftSec <= 0) {
      clearInterval(intervalId);
      running = false;
      leftSec = 0;
      if (mode === "focus") addFocusMinutes(Math.round(totalSec / 60));
    }
    renderTimer();
  }, 1000);
});

btnReset.addEventListener("click", () => {
  clearInterval(intervalId);
  running = false;
  leftSec = totalSec;
  renderTimer();
});

btnLogDemo.addEventListener("click", () => addFocusMinutes(25));

mixerEl.addEventListener("input", (ev) => {
  const ch = ev.target.dataset.ch;
  if (!ch) return;
  ensureAudio();
  const val = Number(ev.target.value);
  applyGain(ch, val);
  const label = document.getElementById(`val-${ch}`);
  if (label) label.textContent = `${Math.round(val * 100)}%`;
  activePreset = "";
  renderPresets();
});

presetWrap.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-preset]");
  if (!btn) return;
  activePreset = btn.dataset.preset;
  if (activePreset !== "silent") ensureAudio();
  const next = AMBIENT_PRESETS[activePreset].mix;
  Object.entries(next).forEach(([id, v]) => applyGain(id, v));
  renderPresets();
  renderMixer();
});

renderPresets();
renderMixer();
renderTimer();
renderStatsAndHeatmap();
