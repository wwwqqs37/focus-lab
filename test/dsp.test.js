import test from "node:test";
import assert from "node:assert/strict";
import {
  buildHeatmapDays,
  computeStreak,
  formatClock,
  generateBrownNoise,
  generatePinkNoise,
  generateWhiteNoise,
  roughnessIndex,
} from "../src/dsp.js";

test("噪声频谱平滑度严格满足：布朗 < 粉红 < 白噪音", () => {
  const N = 8192;
  const white = generateWhiteNoise(N, 1);
  const pink = generatePinkNoise(N, 2);
  const brown = generateBrownNoise(N, 3);

  const rw = roughnessIndex(white);
  const rp = roughnessIndex(pink);
  const rb = roughnessIndex(brown);
  assert.ok(rb < rp && rp < rw, `expected brown(${rb}) < pink(${rp}) < white(${rw})`);
  assert.ok(rw > 1.8 && rw < 2.2, `white noise roughness ~2.0, got ${rw}`);
});

test("所有噪声输出归一化至 [-1, 1] 且无 NaN", () => {
  for (const arr of [
    generateWhiteNoise(2048, 9),
    generatePinkNoise(2048, 9),
    generateBrownNoise(2048, 9),
  ]) {
    for (let i = 0; i < arr.length; i += 1) {
      assert.ok(Number.isFinite(arr[i]) && Math.abs(arr[i]) <= 1.0);
    }
  }
});

test("时钟格式化、热力图与连续打卡天数准确", () => {
  assert.equal(formatClock(1500), "25:00");
  assert.equal(formatClock(65), "01:05");
  assert.equal(formatClock(-3), "00:00");

  const ref = new Date(2026, 11, 29); // 2026-12-29
  const log = {
    "2026-12-29": 25,
    "2026-12-28": 50,
    "2026-12-27": 25,
    "2026-12-25": 40,
  };
  assert.equal(computeStreak(log, ref), 3);
  const days = buildHeatmapDays(log, 10, ref);
  assert.equal(days.length, 10);
  assert.equal(days[days.length - 1].minutes, 25);
});
