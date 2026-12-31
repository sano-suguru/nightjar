import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ACH, earnedAchievements, type AchCtx } from "../src/content/ach";
import { START, LISTS, spec } from "../src/content/equipment";
import { MISSIONS, COND } from "../src/content/missions";
import { ENDINGS } from "../src/content/story";
import { purchase } from "../src/game/equipment/purchase";
import { contract, hasEnding, pendingChoice, TRIAL, unlocked } from "../src/game/missions/progress";
import { EN, PINYIN } from "../src/i18n/en";
import { ZH, HANZI } from "../src/i18n/zh";

function mission(id: string) {
  const match = MISSIONS.find((m) => m.id === id);
  if (!match) throw new Error(id);
  return match;
}
describe("依頼の進行", () => {
  it("体験版では4件を順に解放し、製品版では潜入任務の前提が変わる", () => {
    const done: string[] = [];
    for (const id of ["m1", "m2", "n1", "q1"]) {
      const available = MISSIONS.filter((m) => !done.includes(m.id) && unlocked(m, done, true));
      expect(available.map((m) => m.id)).toEqual([id]);
      done.push(id);
    }
    expect(done).toEqual(TRIAL);
    expect(unlocked(mission("q1"), done, false)).toBe(false);
    expect(unlocked(mission("q1"), [...done, "m3"], false)).toBe(true);
    expect(MISSIONS.filter((m) => unlocked(m, done, true))).toHaveLength(4);
  });
  it.each(["r1", "r2"])("%s を選ぶと他方が閉じ、どちらでもアズマへ進める", (id) => {
    const done = ["m1", "m2", "n1", "m3", "n2"];
    expect(pendingChoice(id, done)).toBe(true);
    expect(unlocked(mission("m4"), done, false)).toBe(false);
    done.push(id);
    expect(pendingChoice(id, done)).toBe(false);
    expect(unlocked(mission(id), done, false)).toBe(true);
    expect(unlocked(mission(id === "r1" ? "r2" : "r1"), done, false)).toBe(false);
    expect(unlocked(mission("m4"), done, false)).toBe(true);
  });
  it("第三の結末には二周目の第五塔が必要で、一つの結末を選ぶと残りが閉じる", () => {
    const done = ["m4", "m5"];
    expect(unlocked(mission("s5"), done, false)).toBe(false);
    expect(unlocked(mission("f3"), done, false)).toBe(false);
    done.push("z2");
    expect(unlocked(mission("s5"), done, false)).toBe(true);
    done.push("s5");
    expect(hasEnding(done)).toBe(false);
    for (const id of ["f1", "f2", "f3"]) {
      expect(ENDINGS[id]).toBeDefined();
      expect(unlocked(mission(id), done, false)).toBe(true);
      const finished = [...done, id];
      expect(hasEnding(finished)).toBe(true);
      expect(["f1", "f2", "f3"].filter((key) => unlocked(mission(key), finished, false))).toEqual([
        id,
      ]);
    }
  });
  it("初回、再挑戦、条件を重ねた再挑戦の報酬を区別する", () => {
    const m = mission("m1"),
      cond = COND.map((c) => c.id);
    expect(contract(m, { done: [], cond })).toEqual({ pay: 52000, conditions: [], bonus: 1 });
    expect(contract(m, { done: ["m1"], cond: [] }).pay).toBe(20800);
    expect(contract(m, { done: ["m1"], cond }).pay).toBe(73320);
  });
});

describe("ガレージ", () => {
  it("初期装備と重量過多の速度補正", () => {
    const stock = spec(START);
    expect(stock).toMatchObject({
      weight: 79,
      load: 112,
      ap: 5600,
      poise: 420,
      en: 1000,
      regen: 340,
    });
    expect(stock.speed).toBeCloseTo(172 * (1.16 - (0.3 * 79) / 112));
    const heavy = spec({ ...START, body: "tsuchi", legs: "saka", back: "vt8" });
    expect(heavy.weight).toBeGreaterThan(heavy.load);
    expect(heavy.dash).toBeCloseTo(720 * 0.86);
  });
  it("購入すると一度だけ支払い、その場で装備する", () => {
    const account = { lo: { ...START }, money: 80000, own: Object.values(START) };
    expect(purchase(account, "right", "mg")).toBe(true);
    expect(purchase(account, "right", "mg")).toBe(false);
    expect(account.money).toBe(54000);
    expect(account.lo.right).toBe("mg");
    expect(account.own.filter((id) => id === "mg")).toHaveLength(1);
  });
  it("所持金不足・装着できない部品の場合は状態を変更しない", () => {
    const account = { lo: { ...START }, money: 25999, own: Object.values(START) };
    const before = structuredClone(account);
    expect(purchase(account, "right", "mg")).toBe(false);
    expect(purchase(account, "gen", "mg")).toBe(false);
    expect(account).toEqual(before);
  });
});

describe("実績と多言語", () => {
  const c: AchCtx = {
    done: ["m1", "f1", "f2"],
    flag: [],
    rank: { m1: "S" },
    best: {},
    total: 0,
    read: 0,
    recs: 0,
    heard: [],
  };
  it("いずれかの周で達成した実績を二重付与しない", () => {
    const earned = earnedAchievements(c, ["NJ_FIRST"]).map((a) => a.id);
    expect(earned).toEqual(["NJ_SKY", "NJ_LIGHT", "NJ_BOTH", "NJ_S"]);
    expect(earnedAchievements(c, ["NJ_FIRST", ...earned])).toEqual([]);
  });
  it("被弾1000以下の実績は軽減なしの勝利でのみ達成", () => {
    const run = { id: "m1", win: true, dmg: 1000, time: 22, kits: 3, press: 0, easy: false };
    const clean = (changes: Partial<typeof run>) =>
      earnedAchievements({ ...c, run: { ...run, ...changes } }, []).some(
        (a) => a.id === "NJ_CLEAN",
      );
    expect(clean({})).toBe(true);
    expect(clean({ easy: true })).toBe(false);
    expect(clean({ win: false })).toBe(false);
    expect(clean({ dmg: 1001 })).toBe(false);
  });
  it("Steam 登録用 CSV とゲーム内の ID・日本語の名前・条件文が一致する", () => {
    const csv = readFileSync(new URL("../desktop/steam-achievements.csv", import.meta.url), "utf8")
      .trim()
      .split(/\r?\n/)
      .slice(1);
    expect(new Set(ACH.map((a) => a.id)).size).toBe(ACH.length);
    expect(csv).toHaveLength(ACH.length);
    const missing = ACH.filter((a) => {
      const row = [a.id, a.name, a.text].map((s) => '"' + s.replaceAll('"', '""') + '"').join(",");
      return !csv.some((line) => line.startsWith(row + ","));
    });
    expect(missing).toEqual([]);
  });
  it("任務、部品、実績に英語と簡体字の訳がある", () => {
    const texts = [
      ...MISSIONS.map((m) => m.title),
      ...Object.values(LISTS)
        .flat()
        .map((p) => p.name),
      ...ACH.flatMap((a) => [a.name, a.text]),
    ];
    expect(texts.filter((text) => !(EN[text] ?? PINYIN[text]))).toEqual([]);
    expect(texts.filter((text) => !(ZH[text] ?? HANZI[text]))).toEqual([]);
  });
});
