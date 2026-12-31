import { expect, it } from "vitest";

import { nearest } from "../src/core/geometry";

it("同じ距離の候補は先頭を優先し、条件外と範囲の境界は除く", () => {
  const origin = { x: 1, y: 2 };
  const a = { x: 4, y: 6 };
  const b = { x: -2, y: -2 };
  expect(nearest(origin, [a, b])).toBe(a);
  expect(nearest(origin, [a, b], (p) => p !== a)).toBe(b);
  expect(nearest(origin, [a, b], undefined, 5)).toBeNull();
});
