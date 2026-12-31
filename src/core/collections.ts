export type NonEmpty<T> = [T, ...T[]];

export function itemAt<T>(items: ArrayLike<T>, index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError(`Index ${index} is outside 0..${items.length - 1}`);
  return item;
}
