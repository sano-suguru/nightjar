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
