import { expect, it } from "vitest";

import { playCues } from "../src/ui/captions";

it("演出の時刻が飛んでも通過した合図だけを順番に一度ずつ再生する", () => {
  const played: number[] = [];
  const cues: [number, () => void][] = [1, 2, 2, 4].map((time) => [time, () => played.push(time)]);
  let next = playCues(cues, 0, 2);
  expect(played).toEqual([1]);
  next = playCues(cues, next, 5);
  expect(playCues(cues, next, 6)).toBe(cues.length);
  expect(played).toEqual([1, 2, 2, 4]);
});
