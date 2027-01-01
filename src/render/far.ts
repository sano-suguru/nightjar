import { itemAt } from "../core/collections";
import type { Scar } from "../world/scar";
import { CAMERA_HEIGHT, NEAR_HEIGHT } from "./shaders/common";

export const VEIL_HEIGHT = 30;
export const SCAR_HEIGHT = 0.6;
export const BOX_FLOATS = 16;
export const BOXES_PER_ROW = 64;
export const MATERIAL_TEXELS = BOX_FLOATS / 4;

// 天面が手前のクリップ面で切れると、外からでも裏側が見える。
export function canCullBackFaces(boxes: Float32Array, offset: number, near: number) {
  const height = itemAt(boxes, offset + 6);
  return (
    itemAt(boxes, offset + 4) > 0 &&
    itemAt(boxes, offset + 5) > 0 &&
    height > 0 &&
    itemAt(boxes, offset + 7) < 1 &&
    Math.fround(itemAt(boxes, offset + 2) + height) < Math.floor(near)
  );
}

export interface Occluder {
  index: number;
  checkDamage: boolean;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// 自機を透かす円の中心は、床への投影点と視点を結ぶ直線上を移動する。
export function clipRange(
  walls: readonly Occluder[],
  x: number,
  y: number,
  eyeX: number,
  eyeY: number,
  radius: number,
  front: number,
  scar: Scar | null = null,
) {
  let first = Infinity,
    end = 0,
    damaged = false;
  for (const wall of walls) {
    const damage =
      scar?.wallsDamaged &&
      (wall.checkDamage || scar.touchesWallDamage(wall.left, wall.top, wall.right, wall.bottom));
    if (damage) damaged = true;
    else {
      if (wall.height < VEIL_HEIGHT || wall.bottom < front - 1) continue;
      const u = wall.height / CAMERA_HEIGHT;
      const dx = (eyeX - x) * u,
        dy = (eyeY - y) * u;
      if (
        wall.left > x + Math.max(0, dx) + radius ||
        wall.right < x + Math.min(0, dx) - radius ||
        wall.top > y + Math.max(0, dy) + radius ||
        wall.bottom < y + Math.min(0, dy) - radius
      )
        continue;
    }
    first = Math.min(first, wall.index);
    end = wall.index + 1;
  }
  return end ? { first, end, damaged } : undefined;
}

export function bakeMaterials(boxes: Float32Array, count: number, buffer?: Float32Array) {
  const width = BOXES_PER_ROW * MATERIAL_TEXELS;
  const height = Math.ceil(count / BOXES_PER_ROW);
  const size = width * height * 4;
  const walls: Occluder[] = [];
  let cullEnd = count;
  const pixels = buffer && buffer.length >= size ? buffer : new Float32Array(size);
  pixels.set(boxes.subarray(0, count * BOX_FLOATS));
  for (let i = 0; i < count; i++) {
    const offset = i * BOX_FLOATS;
    const yaw = itemAt(boxes, offset + 3);
    const h = itemAt(boxes, offset + 6);
    const taper = itemAt(boxes, offset + 7) * 0.5;
    const seed = itemAt(boxes, offset + 13);
    const lean = itemAt(boxes, offset + 14);
    const finish = Math.fround(seed * Math.fround(7.31));
    const sx = itemAt(boxes, offset + 4);
    const sy = itemAt(boxes, offset + 5);
    const dx = sx * taper;
    const dy = sy * taper;
    const rise = Math.max(0.0001, h);
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const topZ = Math.fround(itemAt(boxes, offset + 2) + h);
    if (cullEnd === count && !canCullBackFaces(boxes, offset, NEAR_HEIGHT)) cullEnd = i;
    const material = itemAt(boxes, offset + 11);
    const broken = material > 3.5 && material < 4.5;
    if (topZ >= SCAR_HEIGHT || broken) {
      const x = itemAt(boxes, offset),
        y = itemAt(boxes, offset + 1);
      const factor = 0.5 * Math.max(1, Math.abs(1 - 2 * taper));
      const w = sx * factor + Math.abs(lean);
      const depth = sy * factor;
      const rx = Math.abs(cos) * w + Math.abs(sin) * depth;
      const ry = Math.abs(sin) * w + Math.abs(cos) * depth;
      walls.push({
        index: i,
        checkDamage: broken || itemAt(boxes, offset + 15) < -0.5,
        height: topZ,
        left: x - rx,
        right: x + rx,
        top: y - ry,
        bottom: y + ry,
      });
    }
    pixels[offset] = cos;
    pixels[offset + 1] = sin;
    pixels[offset + 3] = h;
    pixels[offset + 4] = (dx - lean) / rise;
    pixels[offset + 5] = (dx + lean) / rise;
    pixels[offset + 6] = dy / rise;
    pixels[offset + 7] = finish - Math.floor(finish);
    pixels[offset + 14] = seed * 731;
  }
  return { width, height, pixels, walls, cullEnd };
}
