import { mkdtempDisposableSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { it, expect } from "vitest";

import { saveFiles } from "../desktop/app/saves";
import { fresh } from "../src/save/profile";
import { openSave } from "../src/save/storage";

it("PC 版は体験版の控えを引き継ぎ、自分のファイルだけを更新する", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "nightjar-"));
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
});

it("PC 版はセーブ本体と控えの両方を検証してから書き換える", () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "nightjar-"));
  const files = saveFiles(root.path, false);
  files.save('{"id":2}', '{"id":1}');
  const before = files.load();
  expect(() => files.save("not json", "{}")).toThrow(SyntaxError);
  expect(() => files.save("{}", "{")).toThrow(SyntaxError);
  expect(() => files.save(null, "{}")).toThrow("Invalid save");
  expect(() => files.save("{}", {})).toThrow("Invalid save");
  expect(() => files.save("x".repeat(1000001), "{}")).toThrow("Invalid save");
  expect(() => files.save("{}", JSON.stringify("あ".repeat(333333)))).toThrow("Invalid save");
  expect(files.load()).toEqual(before);
});
