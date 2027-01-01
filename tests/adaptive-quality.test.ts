import { expect, it } from "vitest";

import { AdaptiveQuality } from "../src/render/adaptive-quality";

function playback(quality = 1, lite = false) {
  const meter = new AdaptiveQuality();
  const view = { quality, lite };
  const run = (frames: number, intervalMs: number) => {
    for (let i = 0; i < frames; i++) meter.sample(view, intervalMs);
  };
  return { view, run, meter };
}

it("60fpsの戦闘と一度だけの読み込み待ちでは画質を維持する", () => {
  const { view, run } = playback();
  run(10, 1000 / 60);
  run(1, 2000);
  run(250, 1000 / 60);
  run(180, 24);
  expect(view).toEqual({ quality: 1, lite: false });
});

it("遅さが続くときに限り倍率を下げ、改善した後は維持する", () => {
  const { view, run } = playback();
  run(20, 1000 / 30);
  expect(view.quality).toBe(1);
  run(5, 1000 / 30);
  expect(view.quality).toBeCloseTo(0.85);
  run(120, 1000 / 60);
  expect(view.quality).toBeCloseTo(0.85);
  expect(view.lite).toBe(false);
});

it("毎フレーム200msかかる場合は再確保を1回に抑え、効果を見てから軽量描画に移る", () => {
  const { view, run } = playback();
  run(4, 200);
  expect(view.quality).toBe(1);
  run(1, 200);
  expect(view).toEqual({ quality: 0.5, lite: false });
  run(5, 200);
  expect(view).toEqual({ quality: 0.5, lite: true });
  run(200, 300);
  expect(view).toEqual({ quality: 0.5, lite: true });
});

it("戦場や設定を切り替えた後は前の計測を引き継がない", () => {
  const { view, run, meter } = playback(0.85);
  run(4, 200);
  meter.reset();
  run(1, 200);
  run(100, 1000 / 60);
  expect(view.quality).toBe(0.85);
  const preset = playback(0.6, true);
  preset.run(48, 35);
  expect(preset.view).toEqual({ quality: 0.5, lite: true });
});

it("中程度の負荷では最低倍率へ飛ばさず、その後の描画時間で再評価する", () => {
  const { view, run } = playback();
  run(14, 60);
  expect(view.quality).toBeCloseTo(0.7);
  run(100, 20);
  expect(view.quality).toBeCloseTo(0.7);
  expect(view.lite).toBe(false);
});
