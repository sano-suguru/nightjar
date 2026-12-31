interface Point {
  x: number;
  y: number;
}

export function nearest<T extends Point>(
  origin: Point,
  items: readonly T[],
  accept?: (item: T) => boolean,
  radius = Infinity,
) {
  let limit = radius * radius,
    closest: T | null = null;
  for (const item of items) {
    if (accept && !accept(item)) continue;
    const dx = item.x - origin.x,
      dy = item.y - origin.y;
    const distance = dx * dx + dy * dy;
    if (distance < limit) {
      closest = item;
      limit = distance;
    }
  }
  return closest;
}

export const TAU = Math.PI * 2,
  clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const angleDelta = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const turn = (a: number, b: number, m: number) => a + clamp(angleDelta(a, b), -m, m);

export const TILT = 0.5;
export const CUT_R = 34;
export interface Cut {
  x: number;
  y: number;
  dx: number;
  dy: number;
  t: number;
}

export const ease = (t: number) => {
  const v = clamp(t);
  return v * v * (3 - 2 * v);
};
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
