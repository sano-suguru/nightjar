import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MISSIONS, RANGE, START, type Mission, type Loadout } from "../src/content/data";
import { Game } from "../src/game/game";
import { Sound } from "../src/platform/audio";
import { DEFAULT_KEYS } from "../src/platform/keys";
import { World, type Building } from "../src/world/world";

beforeEach(() => {
  vi.stubGlobal("document", {
    createElement() {
      return {
        getContext: () => ({ fillRect() {}, scale() {}, arc() {}, beginPath() {}, fill() {} }),
      };
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

function game(mission: Mission = RANGE, conditions: string[] = [], parts: Partial<Loadout> = {}) {
  return new Game(
    mission,
    { ...START, ...parts },
    new Sound(),
    {
      bind: DEFAULT_KEYS,
      touch: false,
      pad: false,
      read() {},
      rumble() {},
      buf: { r: 0, l: 0, b: 0 },
      hold: { r: false, l: false, b: false, dash: false },
      mx: 0,
      my: 0,
      rx: 0,
      ry: 0,
      mouse: [0, 0],
      stick: null,
      pressDash: false,
      pressRepair: false,
      r: false,
      l: false,
      b: false,
      dash: false,
    },
    [],
    conditions,
  );
}

describe("任務", () => {
  it.each([...MISSIONS, RANGE])("$id は初期装備で開始できる", (mission) => {
    const g = game(mission);
    expect(g.p.hp).toBe(5600);
    expect(g.p.ammo).toEqual(g.spec.wp.map((w) => w.ammo));
    expect(g.p.kits).toBe(3);
    expect(g.u).toContain(g.p);
    for (const unit of g.u) {
      expect([unit.x, unit.y, unit.hp, unit.aim].every(Number.isFinite)).toBe(true);
    }
  });
  it("撃破された自機はクリアできず、確定した結果は上書きしない", () => {
    const g = game();
    g.p.dead = true;
    g.end(true, "無効");
    expect(g.result).toBeFalsy();
    g.end(false, "撃破");
    g.end(false, "時間切れ");
    expect(g.result).toMatchObject({ win: false, reason: "撃破" });
  });
  it("射撃場の帰還地点に入ると終了する", () => {
    const g = game();
    g.p.x = 1200;
    g.p.y = 2330;
    g.script(1 / 60);
    expect(g.result?.win).toBe(true);
  });
});

describe("被弾と修理", () => {
  it("最初の任務では初回用の軽減がかかる", () => {
    const m = MISSIONS.find((m) => m.id === "m1");
    if (!m) throw Error("m1");
    const g = game(m);
    g.hurt(g.p, 100, 10, 0, 0, null);
    expect(g.taken).toBe(62);
    expect(g.p.stag).toBe(7);
  });
  it("精鋭と難易度緩和は乗算される", () => {
    const g = game(RANGE, ["elite"]);
    g.easy = true;
    g.hurt(g.p, 100, 0, 0, 0, null);
    expect(g.taken).toBe(81);
  });
  it("ヨロイの被弾軽減は正面のみ", () => {
    const g = game(RANGE, [], { body: "yoroi" });
    const p = g.p;
    p.aim = 0;
    g.hurt(p, 100, 0, p.x + 10, p.y, null);
    expect(p.max - p.hp).toBe(80);
    g.hurt(p, 100, 0, p.x - 10, p.y, null);
    expect(p.max - p.hp).toBe(180);
  });
  it("ブレイク中だけダメージが増え、復帰直後の再ブレイクを防ぐ", () => {
    const g = game();
    const p = g.p;
    g.hurt(p, 0, p.poise, 0, 0, null);
    expect(p.stun).toBe(1);
    expect(p.stag).toBe(0);
    g.hurt(p, 100, 0, 0, 0, null);
    expect(g.taken).toBe(160);
    p.stun = 0;
    g.t = 2;
    g.hurt(p, 100, p.poise, 0, 0, null);
    expect(g.taken).toBe(260);
    expect(p.stun).toBe(0);
  });
  it("修理は耐久上限を超えず全快なら消費しない", () => {
    const g = game();
    const p = g.p;
    p.hp = 100;
    g.repair(p);
    expect(p.hp).toBe(2900);
    g.repair(p);
    g.repair(p);
    expect(p.hp).toBe(p.max);
    expect(p.kits).toBe(1);
  });
  it("無修理条件では修理できない", () => {
    const g = game(RANGE, ["nokit"]);
    g.p.hp = 600;
    g.repair(g.p);
    expect(g.p.hp).toBe(600);
    expect(g.p.kits).toBe(0);
  });
});

describe("武装と炉", () => {
  const idle: Parameters<Game["stepMech"]>[1] = {
    mx: 0,
    my: 0,
    dash: false,
    hold: false,
    aim: 0,
    fire: [false, false, false],
    tgt: null,
  };
  it("小銃の発射間隔と残弾を守り、補給で弾が戻る", () => {
    const g = game();
    const p = g.p;
    const shoot = () => g.stepMech(p, { ...idle, fire: [true, false, false] }, 1 / 60);
    shoot();
    shoot();
    expect(p.ammo[0]).toBe(259);
    expect(g.spentAmmo).toBe(20);
    expect(g.shots).toHaveLength(1);
    p.cd[0] = 0;
    p.ammo[0] = 0;
    shoot();
    expect(g.shots).toHaveLength(1);
    g.resupply();
    expect(p.ammo[0]).toBe(260);
  });
  it("四連誘導弾は4発を消費して費用を計上する", () => {
    const g = game();
    g.fire(g.p, 2, 0, null);
    expect(g.shots).toHaveLength(4);
    expect(g.p.ammo[2]).toBe(92);
    expect(g.spentAmmo).toBe(180);
  });
  it("厳寒では回復が半減し、排熱口の近くでは2倍になる", () => {
    const g = game(RANGE, ["cold"]);
    g.w.vents.length = 0;
    g.p.en = 0;
    g.stepMech(g.p, idle, 0.1);
    expect(g.p.en).toBeCloseTo(17);
    g.w.vents.push({ x: g.p.x, y: g.p.y, r: 105 });
    g.stepMech(g.p, idle, 0.1);
    expect(g.p.en).toBeCloseTo(51);
  });
});

describe("地形と経路", () => {
  it("同じシードで建物と熱槽を再現する", () => {
    const first = new World(42, "city"),
      second = new World(42, "city");
    expect(first.b).toEqual(second.b);
    expect(first.tanks).toEqual(second.tanks);
  });
  it("別の目的地を探索しても経路が混ざらず、盤面の端を越えて回り込まない", () => {
    const w = new World(42, "lift");
    w.nav.fill(0);
    const a = w.field(),
      b = w.field();
    w.flow(-50, -50, a);
    w.flow(w.W + 100, w.H + 100, b);
    expect(a[0]).toBe(0);
    expect(a[w.N - 1]).toBe(w.N - 1);
    expect(a[a.length - 1]).toBe(w.N + w.M - 2);
    expect(b[0]).toBe(w.N + w.M - 2);
    expect(b[b.length - 1]).toBe(0);
    w.flow(0, 0, b);
    expect(b).toEqual(a);
  });
  it("建物が射線と経路を遮り、破壊後に更新される", () => {
    const w = new World(1, "lift");
    const wall: Building = {
      x: 1220,
      y: 1220,
      w: 40,
      d: 40,
      h: 80,
      hp: 100,
      max: 100,
      ruin: false,
      seed: 0,
      tone: 1,
      sink: 0,
      dead: false,
      prop: 0,
    };
    w.b.push(wall);
    w.navDirty = true;
    const field = w.field();
    const cell = 30 * w.N + 30;
    w.flow(1300, 1220, field);
    expect(field[cell]).toBe(-1);
    expect(field[cell - 1]).toBeGreaterThan(3);
    expect(w.at(1220, 1220)).toBe(wall);
    expect(w.at(1220, 1220, 90)).toBeNull();
    expect(w.ray(1120, 1220, 1320, 1220)).toEqual([0.4, wall]);
    wall.dead = true;
    w.navDirty = true;
    w.flow(1300, 1220, field);
    expect(field[cell]).toBe(2);
    expect(w.los(1120, 1220, 1320, 1220)).toBe(true);
  });
});
