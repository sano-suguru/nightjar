import { expect, it } from "vitest";

import {
  bakeMaterials,
  BOX_FLOATS,
  BOXES_PER_ROW,
  MATERIAL_TEXELS,
  canCullBackFaces,
  clipRange,
} from "../src/render/far";
import { NEAR_HEIGHT, SHADOW_HEIGHT } from "../src/render/shaders/common";
import { Scar } from "../src/world/scar";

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

it("自機の手前で透過し得る最初と最後の壁を元の描画順で返す", () => {
  const boxes = new Float32Array(BOX_FLOATS * 5);
  boxes.set([10, 80, -40, 0, 100, 100, 60, 0]);
  boxes.set([10, 75, 0, 0, 40, 32, 210, 0], BOX_FLOATS);
  boxes.set([300, 100, 0, 0, 10, 10, 420, 0], BOX_FLOATS * 2);
  boxes.set([10, 200, 0, 0, 20, 20, 400, 0], BOX_FLOATS * 3);
  boxes.set([10, 300, 0, 0, 20, 20, 400, 0], BOX_FLOATS * 4);
  const { walls } = bakeMaterials(boxes, 5);
  expect(walls.map((wall) => wall.index)).toEqual([0, 1, 2, 3, 4]);
  expect(clipRange(walls, 10, 40, 10, 480, 20, 46)).toEqual({ first: 1, end: 4, damaged: false });
  expect(clipRange(walls, 10, 40, 10, 480, 20, 95)).toEqual({ first: 3, end: 4, damaged: false });
  expect(clipRange(walls, 70, 40, 70, 480, 20, 46)).toBeUndefined();
});

it("回転や張り出し、傾きで透過範囲にかかる壁の上端を残す", () => {
  const box = new Float32Array(BOX_FLOATS);
  box.set([220, 400, -400, Math.PI / 2, 100, 20, 950, -0.5]);
  box[14] = -35;
  const { walls } = bakeMaterials(box, 1);
  expect(clipRange(walls, 200, 20, 200, 560, 6, 26)).toEqual({ first: 0, end: 1, damaged: false });
  expect(clipRange(walls, 190, 20, 190, 560, 6, 26)).toBeUndefined();
});

it("透過の高さに届かなくても傷に重なる壁は削り、床の汚れは除く", () => {
  const boxes = new Float32Array(BOX_FLOATS * 3);
  boxes.set([200, 200, -400, 0, 60, 40, 405, 0]);
  boxes.set([400, 400, -200, 0, 40, 40, 240, 0], BOX_FLOATS);
  boxes.set([100, 90, -200, 0, 40, 40, 200, 0], BOX_FLOATS * 2);
  const { walls } = bakeMaterials(boxes, 3);
  expect(walls).toHaveLength(2);
  const scar = new Scar(643, 649);
  const range = () => clipRange(walls, 32, 30, 32, 40, 20, 36, scar);
  scar.stamp(200, 190, 28, 200, 1);
  expect(range()).toBeUndefined();
  scar.stamp(200, 190, 28, 200, 0);
  expect(range()).toEqual({ first: 0, end: 1, damaged: true });
  scar.stamp(400, 400, 8, 190, 0);
  expect(range()).toEqual({ first: 0, end: 2, damaged: true });
});

it("動く壁と崩れた壁は傷の元の座標だけでは省かない", () => {
  const boxes = new Float32Array(BOX_FLOATS * 2);
  boxes.set([400, 400, 0, 0, 30, 30, 20, 0]);
  boxes[15] = -1;
  boxes.set([500, 100, -400, 0, 40, 40, 200, 0], BOX_FLOATS);
  boxes[BOX_FLOATS + 11] = 4;
  const { walls } = bakeMaterials(boxes, 2);
  const scar = new Scar(640, 640);
  scar.stamp(48, 50, 20, 160, 0);
  expect(clipRange(walls, 100, 50, 100, 160, 10, 56, scar)).toEqual({
    first: 0,
    end: 2,
    damaged: true,
  });
});

it("天面が手前のクリップ面にかかる壁からは裏面も残し、配置換えで判定を更新する", () => {
  const boxes = new Float32Array(BOX_FLOATS * 4);
  for (let i = 0; i < 4; i++) boxes.set([0, 0, -60, 0, 80, 60, 760, 0.25], i * BOX_FLOATS);
  const low = bakeMaterials(boxes, 4);
  expect(low.cullEnd).toBe(4);
  boxes[2 * BOX_FLOATS + 6] = 960;
  expect(bakeMaterials(boxes, 4, low.pixels).cullEnd).toBe(2);
  boxes[7] = 1.1;
  expect(bakeMaterials(boxes, 4, low.pixels).cullEnd).toBe(0);
  expect(bakeMaterials(boxes.subarray(BOX_FLOATS), 1, low.pixels).cullEnd).toBe(1);
});

it("視点と影のクリップ面を別々に判定し、影の境界に届く箱は両面を残す", () => {
  const boxes = new Float32Array(BOX_FLOATS * 2);
  boxes.set([0, 0, -100, 0, 80, 60, SHADOW_HEIGHT + 99, 0.25], BOX_FLOATS);
  expect(canCullBackFaces(boxes, BOX_FLOATS, NEAR_HEIGHT)).toBe(false);
  expect(canCullBackFaces(boxes, BOX_FLOATS, SHADOW_HEIGHT)).toBe(true);
  boxes[BOX_FLOATS + 2] = -99;
  expect(canCullBackFaces(boxes, BOX_FLOATS, SHADOW_HEIGHT)).toBe(false);
});

it("厚みのない箱や天面が反転する箱は影の裏面を省かない", () => {
  const box = new Float32Array(BOX_FLOATS);
  box.set([0, 0, 0, 0, 60, 40, 0, 0]);
  expect(canCullBackFaces(box, 0, SHADOW_HEIGHT)).toBe(false);
  box[6] = 10;
  box[7] = 1.1;
  expect(canCullBackFaces(box, 0, SHADOW_HEIGHT)).toBe(false);
});
