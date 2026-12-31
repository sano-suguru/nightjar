import { describe, expect, it } from "vitest";

import { MISSIONS } from "../src/content/missions";
import type { Result } from "../src/game/entities";
import { settleMission } from "../src/game/missions/settlement";
import { fresh, parseSave, serializeSave } from "../src/save/profile";

const mission = MISSIONS[0];
const run: Result = { win: true, reason: "完了", ammo: 0, dmg: 0, time: mission.par, kills: 0 };
const debrief = { maxHp: 5600, kits: 3, log: [], special: null };

describe("任務の精算", () => {
  it("弾薬費と修理費を引き、受取額だけを所持金に加える", () => {
    const save = fresh("ja", false);
    save.money = 450;
    save.lost = 2;
    const report = settleMission(save, mission, { ...run, ammo: 123, dmg: 123 }, debrief);
    expect(report).toMatchObject({ first: true, pay: 52000, fix: 172, net: 51705, rank: "S" });
    expect(save).toMatchObject({ money: 52155, lost: 0, done: ["m1"], rank: { m1: "S" } });
    expect(parseSave(serializeSave(save))).toEqual(save);
  });
  it("再挑戦で受取額を下限0にし、達成済みの最高評価を維持する", () => {
    const save = fresh("ja", false);
    settleMission(save, mission, run, debrief);
    const report = settleMission(
      save,
      mission,
      { ...run, ammo: 22000, dmg: 5600, time: mission.par * 2 },
      debrief,
    );
    expect(report).toMatchObject({
      first: false,
      pay: 20800,
      net: 0,
      rank: "C",
      next: { rank: "B" },
    });
    expect(save.money).toBe(52000);
    expect(save.done).toEqual(["m1"]);
    expect(save.rank["m1"]).toBe("S");
  });
  it("特別条件の最高記録と分岐を保存する", () => {
    const save = fresh("ja", false);
    save.done.push("m1");
    save.cond.push("cold");
    save.flag.push("kill");
    const report = settleMission(save, mission, { ...run, flag: "spare" }, debrief);
    expect(report.net).toBe(40560);
    expect(save.flag).toEqual(["spare"]);
    expect(save.best["m1"]).toBe(30);
    save.cond = [];
    settleMission(save, mission, run, debrief);
    expect(save.best["m1"]).toBe(30);
  });
  it.each([
    [false, 1, 900],
    [false, 20, 15600],
    [true, 20, 4000],
  ] as const)("失敗時の回収額（再挑戦 %s、撃破 %i）", (replay, kills, pay) => {
    const save = fresh("ja", false);
    if (replay) save.done.push("m1");
    save.heard = ["guild:x2", "tip:kick"];
    const report = settleMission(
      save,
      mission,
      { ...run, win: false, kills, dmg: 5600, ammo: 2600 },
      debrief,
    );
    expect(report.net).toBe(pay);
    expect(save).toMatchObject({
      money: pay,
      lost: 1,
      done: replay ? ["m1"] : [],
      rank: {},
      heard: ["tip:kick"],
    });
  });
  it("同行者の帰還割合を報酬と評価に反映する", () => {
    const save = fresh("ja", false);
    const report = settleMission(
      save,
      mission,
      { ...run, share: 0.5 },
      { ...debrief, special: { kind: "march", alarms: 0 } },
    );
    expect(report).toMatchObject({
      pay: 26000,
      net: 26000,
      score: 70,
      rank: "A",
      penalty: { objective: 30 },
      next: { rank: "S", minimum: 78 },
    });
  });
  it.each([
    [22, "S"],
    [42, "A"],
    [66, "B"],
  ] as const)("評価の境界で減点 %i なら %s", (deduction, rank) => {
    const save = fresh("ja", false);
    const result = { ...run, dmg: deduction * 100 };
    const report = settleMission(save, mission, result, { ...debrief, maxHp: 4500 });
    expect(report.rank).toBe(rank);
  });
});
