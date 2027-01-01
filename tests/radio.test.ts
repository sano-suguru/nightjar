import { expect, it, vi } from "vitest";

import { RadioLayout } from "../src/ui/radio";

it("同じ通信では改行を使い回し、行の幅を探す間も同じ文字列を二度測らない", () => {
  const measure = vi.fn<(s: string) => number>((s) => s.length * 10);
  const radio = new RadioLayout(measure);
  const lines = () => radio.lines("a b c d e", 90, "10px sans-serif", "en");
  expect(lines()).toEqual(["a b ", "c d e"]);
  const measured = measure.mock.calls.map(([s]) => s);
  expect(new Set(measured).size).toBe(measured.length);
  measure.mockClear();
  expect(lines()).toEqual(["a b ", "c d e"]);
  expect(measure).not.toHaveBeenCalled();
});

it("通信、幅、書体、言語の変更とフォントの読み込みで改行を更新する", () => {
  let scale = 10;
  const measure = vi.fn<(s: string) => number>((s) => s.length * scale);
  const radio = new RadioLayout(measure);
  const message = "one two three";
  expect(radio.lines("one", 120, "small", "en")).toEqual(["one"]);
  expect(radio.lines(message, 120, "small", "en")).toEqual(["one two ", "three"]);
  expect(radio.lines(message, 180, "small", "en")).toEqual([message]);
  scale = 15;
  expect(radio.lines(message, 180, "large", "en")).toHaveLength(2);
  measure.mockClear();
  radio.lines(message, 180, "large", "zh");
  expect(measure).toHaveBeenCalled();
  scale = 10;
  radio.clear();
  expect(radio.lines(message, 180, "large", "zh")).toEqual([message]);
});
