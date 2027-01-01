import { expect, it } from "vitest";

import { bakeMaterials, BOX_FLOATS, BOXES_PER_ROW, MATERIAL_TEXELS } from "../src/render/far";

it("遠景の回転と傾斜を次の行にも焼き込み、元の描画データを維持する", () => {
  const count = BOXES_PER_ROW + 1;
  const boxes = new Float32Array((count + 1) * BOX_FLOATS);
  const wall = BOXES_PER_ROW * BOX_FLOATS;
  boxes.set([110, 220, -740, Math.PI / 2, 80, 60, 200, 0.25], wall);
  boxes.set([0.2, 0.24, 0.31, 1, 0.5, 0.75, 2, -5], wall + 8);
  boxes.fill(99, count * BOX_FLOATS);
  const original = boxes.slice();

  const { pixels, width, height } = bakeMaterials(boxes, count);
  expect(boxes).toEqual(original);
  expect(height).toBe(2);
  expect(width).toBe(BOXES_PER_ROW * MATERIAL_TEXELS);
  const offset = width * 4;
  expect(pixels[offset - BOX_FLOATS]).toBe(1);
  expect(pixels[offset]).toBeCloseTo(0);
  expect(pixels[offset + 1]).toBeCloseTo(1);
  expect(pixels.slice(offset + 2, offset + 7)).toEqual(
    new Float32Array([-740, 200, 0.04, 0.06, 0.0375]),
  );
  expect(pixels[offset + 7]).toBeCloseTo(0.4825, 6);
  expect(pixels.slice(offset + 8, offset + BOX_FLOATS)).toEqual(
    new Float32Array([0.2, 0.24, 0.31, 1, 0.5, 0.75, 548.25, -5]),
  );
  expect(pixels[offset + BOX_FLOATS]).toBe(0);
});

it("昇降機の壁が動くときは必要な行だけ更新し、足りなくなったら領域を広げる", () => {
  const boxes = new Float32Array(BOX_FLOATS * (BOXES_PER_ROW + 1));
  const first = bakeMaterials(boxes, BOXES_PER_ROW);
  boxes[2] = -150;
  const moved = bakeMaterials(boxes, 1, first.pixels);
  expect(moved.pixels).toBe(first.pixels);
  expect(moved.pixels[2]).toBe(-150);
  const more = bakeMaterials(boxes, BOXES_PER_ROW + 1, moved.pixels);
  expect(more.pixels).not.toBe(first.pixels);
  expect(more.height).toBe(2);
  const less = bakeMaterials(boxes, 1, more.pixels);
  expect(less.pixels).toBe(more.pixels);
  expect(less.height).toBe(1);
});
