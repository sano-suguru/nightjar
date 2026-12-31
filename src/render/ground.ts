import { itemAt } from "../core/collections";
import { CITY_SIZE, ROAD_WIDTH, ROADS, districts, type District } from "../world/roads";

export const MASK_SIZE = 1024;
const scale = MASK_SIZE / CITY_SIZE;

// 旧路面の 1px のぼかしに合わせ、重み [1, 3, 4, 3, 1] / 12 の累積値で境界を補間する。
function edge(x: number) {
  if (x <= -2) return 0;
  if (x >= 3) return 1;
  if (x < -1) return (x + 2) / 12;
  if (x < 0) return (3 * x + 4) / 12;
  if (x < 1) return (4 * x + 4) / 12;
  if (x < 2) return (3 * x + 5) / 12;
  return (x + 9) / 12;
}

export function groundMask(kind: District) {
  const { plazas, paving } = districts[kind];
  const pixels = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  const rows = [1, 2, 3].map((distance) => {
    const row = new Uint8Array(MASK_SIZE * 4);
    const base = edge(distance) * paving;
    for (let x = 0; x < MASK_SIZE; x++) {
      row[4 * x + 2] = Math.round(base * edge(Math.min(x + 1, MASK_SIZE - x)));
      row[4 * x + 3] = 255;
    }
    return row;
  });
  for (let y = 0; y < MASK_SIZE; y++) {
    const row = itemAt(rows, Math.min(y, 2, MASK_SIZE - y - 1));
    pixels.set(row, y * row.length);
  }
  for (const [x, y, radius] of plazas) {
    const cx = x * scale,
      cy = y * scale,
      r = radius * 0.95 * scale;
    const left = Math.max(0, Math.floor(cx - r - 3)),
      right = Math.min(MASK_SIZE, cx + r + 3);
    const bottom = Math.min(MASK_SIZE, cy + r + 3);
    for (let j = Math.max(0, Math.floor(cy - r - 3)); j < bottom; j++) {
      const dy = j + 0.5 - cy;
      for (let i = left; i < right; i++) {
        const dx = i + 0.5 - cx;
        const amount = edge(r + 0.5 - Math.sqrt(dx * dx + dy * dy));
        const k = 4 * (j * MASK_SIZE + i) + 2;
        pixels[k] = Math.min(255, (pixels[k] ?? 0) + Math.round(255 * amount));
      }
    }
  }
  const rect = (channel: 0 | 1, x: number, y: number, w: number, h: number) => {
    const left = x * scale,
      top = y * scale,
      right = (x + w) * scale,
      bottom = (y + h) * scale;
    const start = Math.max(0, Math.floor(left) - 2),
      end = Math.min(MASK_SIZE, Math.ceil(right) + 2);
    const stop = Math.min(MASK_SIZE, Math.ceil(bottom) + 2);
    for (let j = Math.max(0, Math.floor(top) - 2); j < stop; j++) {
      const value = 255 * (edge(bottom - j) - edge(top - j));
      for (let i = start; i < end; i++) {
        const k = 4 * (j * MASK_SIZE + i) + channel;
        const c = Math.round(value * (edge(right - i) - edge(left - i)));
        const prev = pixels[k] ?? 0;
        pixels[k] =
          channel === 0 ? prev + Math.round(c * (1 - prev / 255)) : Math.min(255, prev + c);
      }
    }
  };
  for (const r of ROADS) {
    rect(0, r - ROAD_WIDTH / 2, 0, ROAD_WIDTH, CITY_SIZE);
    rect(0, 0, r - ROAD_WIDTH / 2, CITY_SIZE, ROAD_WIDTH);
    for (let z = 0; z < CITY_SIZE; z += 44) {
      if (ROADS.some((k) => Math.abs(k - z - 12) < 70)) continue;
      rect(1, r - 2, z, 4, 24);
      rect(1, z, r - 2, 24, 4);
    }
    for (const y of ROADS)
      for (let k = -36; k <= 36; k += 12) {
        rect(1, r + k - 3, y + 56, 6, 18);
        rect(1, r + k - 3, y - 74, 6, 18);
      }
  }
  return pixels;
}
