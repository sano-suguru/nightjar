import { readdirSync } from "node:fs";

import { expect, it, vi } from "vitest";

import { Samples } from "../src/platform/samples";

it("メニュー、街の順で必要な音だけを読み、戦闘時には同梱の全効果音を揃える", async () => {
  const loaded: string[] = [];
  const samples = new Samples(async (name) => {
    loaded.push(name);
  });
  samples.add("menu");
  await vi.waitFor(() => expect(loaded).toContain("l_wind"));
  expect(loaded).toContain("ui0");
  expect(loaded).not.toContain("foot0");
  expect(loaded).not.toContain("boom0");

  samples.add("town");
  await vi.waitFor(() => expect(loaded).toContain("l_town"));
  expect(loaded).toContain("foot0");
  expect(loaded).not.toContain("boom0");

  samples.add("mission");
  samples.add("town");
  const expected = readdirSync(new URL("../public/snd/", import.meta.url))
    .filter((name) => name.endsWith(".mp3") && !name.startsWith("m_"))
    .toSorted();
  await vi.waitFor(() => expect(loaded.map((name) => name + ".mp3").toSorted()).toEqual(expected));
});

it("画面が連続して変わっても同時に読む音は4つまでで、失敗後も続行する", async () => {
  let active = 0,
    max = 0;
  const complete: string[] = [];
  const samples = new Samples(async (name) => {
    active++;
    max = Math.max(active, max);
    await Promise.resolve();
    active--;
    if (name === "ui0") throw new Error("missing");
    complete.push(name);
  });
  samples.add("menu");
  samples.add("town");
  samples.add("mission");
  await vi.waitFor(() => expect(complete).toContain("l_thrust"));
  expect(max).toBe(4);
  expect(complete).not.toContain("ui0");
});
