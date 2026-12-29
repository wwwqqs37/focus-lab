// 纯函数程序化噪音生成（Paul Kellet 粉红噪音 / 布朗噪音）与专注统计核心（零依赖）

export function createRng(seed = 2026) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 生成归一化白噪音 Float32Array ∈ [-1, 1] */
export function generateWhiteNoise(length, seed = 1) {
  const rng = createRng(seed);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    out[i] = rng() * 2 - 1;
  }
  return out;
}

/** Paul Kellet 精简滤波器：白噪音 → 粉红噪音（-3 dB/octave，听感接近自然雨声/瀑布） */
export function generatePinkNoise(length, seed = 2) {
  const rng = createRng(seed);
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let peak = 1e-6;
  for (let i = 0; i < length; i += 1) {
    const white = rng() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const val = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    out[i] = val;
    if (Math.abs(val) > peak) peak = Math.abs(val);
  }
  const scale = 0.9 / peak;
  for (let i = 0; i < length; i += 1) out[i] *= scale;
  return out;
}

/** 泄漏积分器：白噪音 → 布朗噪音（-6 dB/octave，低沉温暖类似深海与车厢轰鸣） */
export function generateBrownNoise(length, seed = 3) {
  const rng = createRng(seed);
  const out = new Float32Array(length);
  let last = 0;
  let peak = 1e-6;
  for (let i = 0; i < length; i += 1) {
    const white = rng() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    out[i] = last;
    if (Math.abs(last) > peak) peak = Math.abs(last);
  }
  const scale = 0.9 / peak;
  for (let i = 0; i < length; i += 1) out[i] *= scale;
  return out;
}

/** 计算相邻差分方差比（平滑低频信号 << 白噪音 ≈ 2.0） */
export function roughnessIndex(samples) {
  let num = 0;
  let den = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const d = samples[i] - samples[i - 1];
    num += d * d;
    den += samples[i] * samples[i];
  }
  return den <= 1e-12 ? 0 : num / den;
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildHeatmapDays(logMap, totalDays = 70, now = new Date()) {
  const days = [];
  for (let i = totalDays - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = todayKey(dt);
    days.push({ key, minutes: Number(logMap[key] || 0) });
  }
  return days;
}

export function computeStreak(logMap, now = new Date()) {
  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = todayKey(dt);
    const mins = Number(logMap[key] || 0);
    if (mins > 0) streak += 1;
    else if (i > 0) break;
  }
  return streak;
}

export const AMBIENT_PRESETS = {
  library: { label: "图书馆深夜", mix: { rain: 0.25, ocean: 0.0, hearth: 0.12, pink: 0.22, brown: 0.48 } },
  rainy: { label: "雨夜自习", mix: { rain: 0.72, ocean: 0.18, hearth: 0.3, pink: 0.14, brown: 0.18 } },
  coast: { label: "海边写码", mix: { rain: 0.08, ocean: 0.78, hearth: 0.0, pink: 0.28, brown: 0.24 } },
  silent: { label: "一键静音", mix: { rain: 0, ocean: 0, hearth: 0, pink: 0, brown: 0 } },
};
