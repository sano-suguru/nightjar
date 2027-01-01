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

function paintRoads(pixels: Uint8Array, paving: number) {
  const profile = new Float64Array(MASK_SIZE);
  for (const center of ROADS) {
    const start = (center - ROAD_WIDTH / 2) * scale,
      end = (center + ROAD_WIDTH / 2) * scale;
    for (let i = Math.floor(start) - 2; i < Math.ceil(end) + 2; i++)
      profile[i] = edge(end - i) - edge(start - i);
  }
  const rows = new Map<number, Uint8Array>();
  for (let y = 0; y < MASK_SIZE; y++) {
    const fadeY = edge(Math.min(y + 1, MASK_SIZE - y));
    const across = itemAt(profile, y);
    let row = fadeY === 1 ? rows.get(across) : undefined;
    if (!row) {
      row = new Uint8Array(MASK_SIZE * 4);
      for (let x = 0; x < MASK_SIZE; x++) {
        const fadeX = edge(Math.min(x + 1, MASK_SIZE - x));
        const vertical = Math.round(255 * fadeY * itemAt(profile, x));
        const horizontal = Math.round(255 * across * fadeX);
        row[4 * x] = vertical + Math.round(horizontal * (1 - vertical / 255));
        row[4 * x + 2] = Math.round(paving * fadeY * fadeX);
        row[4 * x + 3] = 255;
      }
      if (fadeY === 1) rows.set(across, row);
    }
    pixels.set(row, y * row.length);
  }
}

function paintStripes(pixels: Uint8Array) {
  const horizontal = new Float64Array(MASK_SIZE);
  const stripe = (x: number, y: number, w: number, h: number) => {
    const left = x * scale,
      top = y * scale,
      right = (x + w) * scale,
      bottom = (y + h) * scale;
    const start = Math.max(0, Math.floor(left) - 2),
      end = Math.min(MASK_SIZE, Math.ceil(right) + 2);
    const stop = Math.min(MASK_SIZE, Math.ceil(bottom) + 2);
    for (let i = start; i < end; i++) horizontal[i] = edge(right - i) - edge(left - i);
    for (let j = Math.max(0, Math.floor(top) - 2); j < stop; j++) {
      const value = 255 * (edge(bottom - j) - edge(top - j));
      for (let i = start; i < end; i++) {
        const k = 4 * (j * MASK_SIZE + i) + 1;
        const c = Math.round(value * itemAt(horizontal, i));
        pixels[k] = Math.min(255, (pixels[k] ?? 0) + c);
      }
    }
  };
  for (const r of ROADS) {
    for (let z = 0; z < CITY_SIZE; z += 44) {
      if (ROADS.some((k) => Math.abs(k - z - 12) < 70)) continue;
      stripe(r - 2, z, 4, 24);
      stripe(z, r - 2, 24, 4);
    }
    for (const y of ROADS)
      for (let k = -36; k <= 36; k += 12) {
        stripe(r + k - 3, y + 56, 6, 18);
        stripe(r + k - 3, y - 74, 6, 18);
      }
  }
}

export function groundMask(kind: District) {
  const { plazas, paving } = districts[kind];
  const pixels = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  paintRoads(pixels, paving);
  paintStripes(pixels);
  for (const [x, y, radius] of plazas) {
    const cx = x * scale,
      cy = y * scale,
      r = radius * 0.95 * scale;
    const inner2 = Math.max(0, r - 2.5) ** 2,
      outer2 = (r + 2.5) ** 2;
    const left = Math.max(0, Math.floor(cx - r - 3)),
      right = Math.min(MASK_SIZE, cx + r + 3);
    const bottom = Math.min(MASK_SIZE, cy + r + 3);
    for (let j = Math.max(0, Math.floor(cy - r - 3)); j < bottom; j++) {
      const dy = j + 0.5 - cy;
      for (let i = left; i < right; i++) {
        const dx = i + 0.5 - cx;
        const distance2 = dx * dx + dy * dy;
        if (distance2 >= outer2) continue;
        const k = 4 * (j * MASK_SIZE + i) + 2;
        if (distance2 < inner2) pixels[k] = 255;
        else {
          const amount = edge(r + 0.5 - Math.sqrt(distance2));
          pixels[k] = Math.min(255, (pixels[k] ?? 0) + Math.round(255 * amount));
        }
      }
    }
  }
  return pixels;
}
