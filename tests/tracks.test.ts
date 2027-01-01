import { expect, it } from "vitest";

import { includeTrack, TRACK_GRID } from "../src/render/tracks";

it("焦げ跡だけの地面は薄くしない", () => {
  const tiles = new Set<number>();
  includeTrack(tiles, [160, 410, 40, 40, 0, 0.8, 0], 2400, 2400);
  expect(tiles.size).toBe(0);
});

it("境界をまたぐ足跡の全区画を含め、重なっても薄くするのは一度だけ", () => {
  const tiles = new Set<number>();
  const width = 1280,
    height = 10720;
  for (const angle of [0, 0.45, 1.2, -Math.PI / 2]) {
    includeTrack(
      tiles,
      [width / TRACK_GRID - 5, height / TRACK_GRID + 8, 11, 2, angle, 0.2, 0.8],
      width,
      height,
    );
  }
  expect(tiles).toEqual(new Set([0, 1, TRACK_GRID, TRACK_GRID + 1]));
});

it("離れた足跡の間やマップの外には描かない", () => {
  const tiles = new Set<number>();
  for (const [x, y] of [
    [-10, 2],
    [2400, 2399],
    [2500, 20],
  ] as const)
    includeTrack(tiles, [x, y, 12, 7, 0, 0, 1], 2400, 2400);
  expect(tiles).toEqual(new Set([0, TRACK_GRID ** 2 - 1]));
});
