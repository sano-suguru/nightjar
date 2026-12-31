import { describe, expect, it, vi } from "vitest";
import { fresh, parseSave, serializeSave, withChoice } from "../src/save/profile";
import { openSave, webStorage } from "../src/save/storage";
import { MISSIONS } from "../src/content/data";
import { unlocked } from "../src/game/missions/progress";
import { purchase } from "../src/game/equipment/purchase";

function browser() {
  const records = new Map<string, string>();
  const data = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      records.set(key, value);
    },
  };
  return {
    data,
    open: (demo = false) =>
      openSave(
        webStorage(() => data, demo),
        fresh("ja", false),
      ),
  };
}

describe("セーブの検証", () => {
  it("購入済みの武器、キー設定、分岐、周回後の任務解放を保持する", () => {
    const profile = fresh("zh-CN", true);
    profile.money = 60000;
    expect(purchase(profile, "right", "mg")).toBe(true);
    profile.set.keys.up = "ArrowUp";
    profile.done = ["z2", "m4"];
    profile.past = ["m1", "m4", "m5", "f1"];
    profile.lap = 2;
    profile.rank["m4"] = "S";
    profile.best["m4"] = 135;
    profile.flag = withChoice(["kill", "mute"], "spare");
    const loaded = parseSave(serializeSave(profile));
    expect(loaded).toEqual(profile);
    expect(loaded?.flag).toEqual(["mute", "spare"]);
    const mission = MISSIONS.find((m) => m.id === "s5");
    if (!loaded || !mission) throw new Error("s5");
    expect(unlocked(mission, loaded.done, false)).toBe(true);
  });
  it("形式違い・範囲外・所有していない装備・キーの衝突を拒否する", () => {
    const p = fresh("en-GB", false);
    const set = p.set;
    const invalid = [
      { version: 2 },
      { version: undefined },
      { money: -1 },
      { money: 1.5 },
      { done: ["unknown"] },
      { done: ["m1", "m1"] },
      { rank: { m1: "X" } },
      { best: { m1: -4 } },
      { lo: { ...p.lo, body: "rifle" } },
      { lo: { ...p.lo, right: "mg" } },
      { flag: ["spare", "kill"] },
      { set: { ...set, lang: "x" } },
      { set: { ...set, bgm: 11 } },
      { set: { ...set, keys: { ...set.keys, up: set.keys.left } } },
      { set: { ...set, keys: { ...set.keys, up: "Escape" } } },
    ];
    for (const patch of invalid)
      expect(parseSave(JSON.stringify({ ...p, ...patch })), JSON.stringify(patch)).toBeNull();
  });
});
describe("保存先", () => {
  it("製品版で初めて保存すると体験版から独立し、進行を消しても再取り込みしない", async () => {
    const { open } = browser();
    const demo = open(true);
    demo.active.done = ["m1"];
    await demo.write(demo.active);
    const full = open();
    expect(full.active.done).toEqual(["m1"]);
    await full.write(fresh("ja", false));
    expect(open().active.done).toEqual([]);
    expect(open(true).active.done).toEqual(["m1"]);
  });
  it("本体の破損を検出したら有効な控えを優先し、次に保存しても控えを失わない", async () => {
    const { open, data } = browser();
    const session = open();
    await session.write({ ...session.active, money: 200 });
    await session.write({ ...session.active, money: 100 });
    data.setItem("nightjar", JSON.stringify({ ...session.active, lo: {} }));
    const restored = open();
    expect(restored.active.money).toBe(200);
    expect(restored.notice).toContain("復元");
    await restored.write({ ...restored.active, money: 250 });
    data.setItem("nightjar", "{");
    expect(open().active.money).toBe(200);
  });
  it("連続保存は呼び出し時点の内容を順番に書き出し、同じ内容で控えを上書きしない", async () => {
    const { open, data } = browser();
    const session = open();
    const p = session.active;
    p.money = 4200;
    const first = session.write(p);
    p.money = 3200;
    await Promise.all([first, session.write(p), session.write(p)]);
    expect(open().active.money).toBe(3200);
    data.setItem("nightjar", "bad json");
    expect(open().active.money).toBe(4200);
  });
  it("書き込み失敗が次の保存を妨げず、検証できない内容では上書きしない", async () => {
    const { open, data } = browser();
    const session = open();
    vi.spyOn(data, "setItem").mockImplementationOnce(() => {
      throw new Error("quota");
    });
    await expect(session.write(session.active)).rejects.toThrow("quota");
    await session.write({ ...session.active, money: 200 });
    await expect(session.write({ ...session.active, money: -1 })).rejects.toThrow();
    expect(open().active.money).toBe(200);
  });
  it("ブラウザの保存領域を使えなくても起動できる", () => {
    const unavailable = webStorage(() => {
      throw new Error("denied");
    }, false);
    const initial = fresh("ja", false);
    const session = openSave(unavailable, initial);
    expect(session.active).toEqual(initial);
    expect(session.notice).toContain("読み込めません");
  });
});
