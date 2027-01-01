import { itemAt } from "../core/collections";

export const BOX_FLOATS = 16;
export const BOXES_PER_ROW = 64;
export const MATERIAL_TEXELS = BOX_FLOATS / 4;

export function bakeMaterials(boxes: Float32Array, count: number, buffer?: Float32Array) {
  const width = BOXES_PER_ROW * MATERIAL_TEXELS;
  const height = Math.ceil(count / BOXES_PER_ROW);
  const size = width * height * 4;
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
    const dx = itemAt(boxes, offset + 4) * taper;
    const dy = itemAt(boxes, offset + 5) * taper;
    const rise = Math.max(0.0001, h);
    pixels[offset] = Math.cos(yaw);
    pixels[offset + 1] = Math.sin(yaw);
    pixels[offset + 3] = h;
    pixels[offset + 4] = (dx - lean) / rise;
    pixels[offset + 5] = (dx + lean) / rise;
    pixels[offset + 6] = dy / rise;
    pixels[offset + 7] = finish - Math.floor(finish);
    pixels[offset + 14] = seed * 731;
  }
  return { width, height, pixels };
}
