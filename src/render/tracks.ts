import type { GroundMark } from "../game/entities";

export const TRACK_GRID = 16;

export function includeTrack(
  tiles: Set<number>,
  [x, y, w, h, , , track]: GroundMark,
  width: number,
  height: number,
) {
  if (track <= 0) return;
  const radius = Math.hypot(w, h) + 1;
  const left = Math.max(0, Math.floor(((x - radius) * TRACK_GRID) / width));
  const right = Math.min(TRACK_GRID - 1, Math.floor(((x + radius) * TRACK_GRID) / width));
  const top = Math.max(0, Math.floor(((y - radius) * TRACK_GRID) / height));
  const bottom = Math.min(TRACK_GRID - 1, Math.floor(((y + radius) * TRACK_GRID) / height));
  for (let row = top; row <= bottom; row++)
    for (let col = left; col <= right; col++) tiles.add(row * TRACK_GRID + col);
}
