import { mkdtempDisposableSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { it, expect } from "vitest";

import { saveFiles } from "../desktop/app/saves.cjs";
import { fresh } from "../src/save/profile";
import { openSave } from "../src/save/storage";

it("PC 版は体験版の控えを引き継ぎ、自分のファイルだけを更新する", async ({ onTestFinished }) => {
  const root = mkdtempDisposableSync(join(tmpdir(), "nightjar-"));
  onTestFinished(() => root.remove());
  const demo = saveFiles(root.path, true);
  const full = saveFiles(root.path, false);
  const profile = fresh("ja", false);
  const session = openSave(demo, profile);
  await session.write({ ...session.active, done: ["m1"] });
  const demoFile = join(root.path, "NightjarDemo", "save", "profile.json");
  writeFileSync(demoFile, "{");
  const game = openSave(full, profile);
  expect(game.active.done).toEqual(["m1"]);
  await game.write({ ...game.active, done: ["m1", "m2"] });
  expect(readFileSync(demoFile, "utf8")).toBe("{");
  const dir = join(root.path, "Nightjar", "save");
  expect(readdirSync(dir)).toEqual(["profile.json", "profile.json.bak"]);
  expect(openSave(full, profile).active.done).toEqual(["m1", "m2"]);
  writeFileSync(join(dir, "profile.json"), "{}");
  expect(openSave(full, profile).active.done).toEqual(["m1"]);
  expect(() => full.save("not json", "{}")).toThrow(SyntaxError);
  expect(() => full.save("x".repeat(1000001), "{}")).toThrow("Invalid save");
  expect(openSave(full, profile).active.done).toEqual(["m1"]);
});
