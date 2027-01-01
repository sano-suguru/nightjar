import { describe, expect, it } from "vitest";

import { Scar } from "../src/world/scar";

describe("地形の損傷", () => {
  it("壁の損傷を蓄積し、しきい値で通路が開く", () => {
    const map = new Scar(80, 80);
    map.stamp(36, 36, 4, 127, 0);
    expect(map.open(36, 36)).toBe(false);
    expect(map.wallsDamaged).toBe(true);
    map.stamp(36, 36, 4, 1, 0);
    expect(map.open(36, 36)).toBe(true);
    expect(map.near(44, 36, 8)).toBe(true);
  });
  it("床の跡は壁を開かず、外周は破壊できない", () => {
    const map = new Scar(80, 80);
    map.line(4, 36, 1, 0, 72, 6, 255, 1);
    expect(map.near(36, 36, 40)).toBe(false);
    expect(map.wallsDamaged).toBe(false);
    map.line(4, 36, 1, 0, 72, 6, 255, 0);
    expect(map.open(36, 36)).toBe(true);
    expect(map.open(4, 36)).toBe(false);
    expect(map.open(76, 36)).toBe(false);
  });
});
