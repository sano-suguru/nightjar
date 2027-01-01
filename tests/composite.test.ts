import { expect, it } from "vitest";

import { OutlineBounds, packBeams } from "../src/render/composite";
import { CAMERA_HEIGHT } from "../src/render/shaders/common";

const view = { camX: 1190, camY: 1250, offX: 10, offY: -4, zoom: 2, tilt: 0.5, w: 800, h: 500 };

it("画面端にかかる光柱を残し、手前の床では光柱を計算しない", () => {
  const data = new Float32Array(12);
  const near = packBeams(
    data,
    [
      [2600, 1200, 60, 0],
      [1630, 1200, 50, 1],
      [1180, 414, 40, 0.5],
    ],
    view,
  );
  expect(near).toBeGreaterThan(1.99);
  expect(near).toBeLessThanOrEqual(2);
  expect([...data]).toEqual([1630, 1200, 50, 1, 1180, 414, 40, 0.5, 0, 0, 0, 0]);

  expect(packBeams(data, [], view)).toBeGreaterThan(9);
  expect(data).toEqual(new Float32Array(12));
});

it("回転した装備と高い位置の機体が縦画面でも輪郭の検査範囲に入る", () => {
  const bounds = new OutlineBounds();
  bounds.include(1190, 1230, 140, 36, 48, 50, 0.2, -8);
  bounds.include(1210, 1260, 125, 16, 12, 12, 0, 0);
  for (const camera of [view, { ...view, w: 390, h: 844, zoom: 1.2, tilt: 0.88 }]) {
    const [cx, cy, rx, ry] = bounds.project(camera);
    expect(rx).toBeLessThan(0.5);
    expect(ry).toBeLessThan(0.5);
    for (const [x, y, z] of [
      [1160, 1230, 140],
      [1167.2, 1219.6, 190],
      [1220, 1260, 125],
      [1210, 1270, 137],
    ] as const) {
      const k = camera.zoom / (1 - z / CAMERA_HEIGHT);
      const u = 0.5 + ((x - camera.camX + camera.offX) * k) / camera.w;
      const v = 0.5 - ((y - camera.camY + camera.offY - z * camera.tilt) * k) / camera.h;
      expect(Math.abs(cx - u)).toBeLessThanOrEqual(rx + 1e-6);
      expect(Math.abs(cy - v)).toBeLessThanOrEqual(ry + 1e-6);
    }
  }
  bounds.clear();
  expect(bounds.project(view)[2]).toBeLessThan(0);
});
