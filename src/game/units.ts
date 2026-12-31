import { fullAmmo, spec, type Loadout, type Spec } from "../content/equipment";
import { TAU } from "../core/geometry";
import { FOE, type FoeKind, type Kind, type Unit } from "./entities";
import type { Game } from "./game";

export function createUnit(
  game: Game,
  kind: Kind,
  team: number,
  x: number,
  y: number,
  o: { hp: number; r: number; poise: number; name: string },
): Unit {
  return {
    kind,
    team,
    x,
    y,
    z: kind === "drone" ? 42 : 0,
    vx: 0,
    vy: 0,
    stag: 0,
    stagT: 0,
    stun: 0,
    leg: 0,
    aim: game.R() * TAU,
    phase: 0,
    flash: 0,
    rec: [0, 0, 0],
    cd: [0, 0, 0],
    ammo: [0, 0, 0],
    en: 0,
    enT: 0,
    burn: false,
    dashT: 0,
    dashCd: 0,
    boost: 0,
    mel: null,
    sp: null,
    dead: false,
    awake: false,
    t: game.R() * 2,
    t2: 0,
    st: 0,
    obj: false,
    parent: null,
    ox: 0,
    oy: 0,
    sd: game.R() < 0.5 ? 1 : -1,
    walk: 0,
    mul: 1,
    tone: [0.3, 0.3, 0.32],
    kits: 0,
    lead: 0,
    way: 0,
    stepN: 0,
    mate: null,
    look: 0,
    up: 0,
    bl: 0.9,
    wd: 0,
    guard: 0,
    home: [x, y],
    drop: 0,
    lag: 1.57,
    dip: 0,
    dv: 0,
    lx: 0,
    ly: 0,
    pvx: 0,
    pvy: 0,
    brk: 0,
    ...o,
    max: o.hp,
  };
}

export function equipUnit(u: Unit, s: Spec) {
  u.sp = s;
  u.en = s.en;
  u.ammo = fullAmmo(s);
}

export function spawnEnemy(
  game: Game,
  kind: FoeKind,
  x: number,
  y: number,
  o: Partial<Unit> = {},
): Unit {
  const f = FOE[kind];
  const u = Object.assign(
    createUnit(
      game,
      kind,
      1,
      x,
      y,
      game.nu && kind === "drone"
        ? { ...f, hp: 190 }
        : game.nu && kind === "truck"
          ? { ...f, hp: 1300 }
          : f,
    ),
    o,
  );
  u.leg = u.aim;
  game.u.push(u);
  return u;
}

export function spawnNearby(
  game: Game,
  kind: FoeKind,
  x: number,
  y: number,
  rad = 60,
  o: Partial<Unit> = {},
) {
  if (
    game.cond.includes("horde") &&
    ["drone", "walker", "shield", "sniper", "turret"].includes(kind) &&
    game.R() < 0.5
  ) {
    const [a, b] = game.w.near(x, y, rad + 70, game.R);
    spawnEnemy(game, kind, a, b, { ...o });
  }
  const [a, b] = game.w.near(x, y, rad, game.R);
  return spawnEnemy(game, kind, a, b, o);
}

export function spawnAce(
  game: Game,
  name: string,
  x: number,
  y: number,
  lo: Loadout,
  tone: [number, number, number],
  hpMul: number,
  mul: number,
) {
  const s = spec(lo),
    u = createUnit(game, "ace", 1, x, y, { hp: s.ap * hpMul, r: 14, poise: s.poise * 1.9, name });
  equipUnit(u, s);
  u.ammo = [9999, 9999, 9999];
  u.tone = tone;
  u.awake = true;
  u.mul = mul;
  u.kits = 1;
  u.aim = u.leg = Math.PI / 2;
  game.u.push(u);
  return u;
}

export function spawnPair(game: Game, x: number, y: number, o: Partial<Unit> = {}) {
  const [ax, ay] = game.w.near(x - 90, y, 20, game.R),
    [bx, by] = game.w.near(x + 90, y, 20, game.R),
    a = spawnEnemy(game, "link", ax, ay, o),
    b = spawnEnemy(game, "link", bx, by, o);
  b.mate = a;
  a.sd = 1;
  b.sd = -1;
  b.t = a.t = 1.2;
  return Object.assign(a, { mate: b });
}
