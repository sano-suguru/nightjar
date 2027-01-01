import { expect, it } from "vitest";

import { groundMask, MASK_SIZE } from "../src/render/ground";

const pixel = (pixels: Uint8Array, x: number, y: number) => {
  const offset = 4 * (y * MASK_SIZE + x);
  return Array.from(pixels.subarray(offset, offset + 4));
};

it("道路の縁を両方向でぼかし、交差点では白線を途切れさせる", () => {
  const city = groundMask("city");
  expect(pixel(city, 107, 40)).toEqual([126, 0, 0, 255]);
  expect(pixel(city, 40, 107)).toEqual([126, 0, 0, 255]);
  expect(pixel(city, 107, 108)).toEqual([228, 0, 0, 255]);
  expect(pixel(city, 128, 5)).toEqual([255, 127, 0, 255]);
  expect(pixel(city, 128, 128)).toEqual([255, 0, 0, 255]);
  expect(pixel(city, 128, 156)).toEqual([255, 173, 0, 255]);
});

it("同じ道路配置でも地区ごとの舗装と広場の縁を保つ", () => {
  const city = groundMask("city");
  const plant = groundMask("plant");
  expect(pixel(plant, 0, 0)).toEqual([0, 0, 50, 255]);
  expect(pixel(plant, 512, 512)).toEqual([0, 0, 255, 255]);
  expect(pixel(city, 512, 512)).toEqual([0, 0, 0, 255]);
  expect(pixel(plant, 581, 960)).toEqual([0, 0, 191, 255]);
  expect(pixel(city, 581, 960)).toEqual([0, 0, 79, 255]);
});
