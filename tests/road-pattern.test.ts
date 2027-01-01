import { expect, it } from "vitest";

import { RoadPattern } from "../src/render/road-pattern";

const view = { camX: 800, camY: 1200, offX: 0, offY: 0, w: 800, h: 500, zoom: 1 };

it("出撃時のズーム中は焼き込まず、落ち着いた視点から床の模様を再利用する", () => {
  const road = new RoadPattern();
  for (const zoom of [0.45, 0.6, 0.8, 0.95, 1]) {
    expect(road.update({ ...view, zoom })).toBe("live");
  }
  expect(road.update(view)).toBe("bake");
  expect(road.update({ ...view, camX: 825, zoom: 1.02 })).toBe("reuse");
  expect(road.region).toEqual([800, 1200, 1 / 800, 1 / 500]);
  expect(road.update({ ...view, zoom: 1.2 })).toBe("live");
  expect(road.update({ ...view, zoom: 1.2 })).toBe("bake");
  expect(road.region).toEqual([800, 1200, 1.2 / 800, 1.2 / 500]);
});

it("画面の揺れが収まると元の模様を使い、移動は保存した位置からの累積で判定する", () => {
  const road = new RoadPattern();
  road.update(view);
  road.update(view);
  expect(road.update({ ...view, offY: 105 })).toBe("live");
  expect(road.update(view)).toBe("reuse");
  for (const offX of [15, 30, 45, 60, 75]) {
    expect(road.update({ ...view, offX })).toBe("reuse");
  }
  expect(road.update({ ...view, offX: 90, offY: -4 })).toBe("bake");
  expect(road.region).toEqual([710, 1204, 1 / 800, 1 / 500]);
});
