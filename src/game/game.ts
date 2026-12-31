import { itemAt } from "../core/collections";
import { Odd } from "./odd";
import {
  squads,
  mate,
  role,
  rules,
  wound,
  plate,
  thru,
  draw as omens,
  convoy,
  chase,
  type Rain,
} from "./roles";
// 出撃中のすべて: 機体の挙動、敵の思考、弾、任務の進行
import { tr, lang } from "../i18n/i18n";
import { TILT, CUT_R } from "../render/gl";
import type { Renderer, Cut } from "../render/gl";
import {
  SLABS,
  OX,
  OY,
  builder,
  gantry,
  shifted,
  paint as paintShaft,
  Y as SY,
} from "../world/shaftmap";
import type { AtlasUV, Rect } from "../world/shaftmap";
import { ROADS, blockEdge } from "../world/roads";
import { World, rng } from "../world/world";
import type { Building, Rng } from "../world/world";
import {
  spec,
  KANJI,
  CALM,
  weaponSlots,
  fireSounds,
  fullAmmo,
  type WeaponIndex,
} from "../content/data";
import { Hunt } from "./hunt";
import type { Loadout, Mission, Spec, Weapon } from "../content/data";
import { mech, foe, surveyor, linked, sitter, person, setWear, setHusk } from "../render/models";
import type { Sound } from "../platform/audio";
import type { Input } from "../platform/input";

const crestOf = (n: string) =>
  n.includes("ミミズク")
    ? "owl"
    : n.includes("シラサギ")
      ? "heron"
      : n.includes("ヤマセミ")
        ? "king"
        : undefined;
export type FoeKind = keyof typeof FOE;
type Kind = FoeKind | "ace" | "player";
export interface Unit {
  kind: Kind;
  team: number;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  max: number;
  stag: number;
  poise: number;
  stagT: number;
  stun: number;
  leg: number;
  aim: number;
  phase: number;
  flash: number;
  rec: [number, number, number];
  cd: [number, number, number];
  ammo: [number, number, number];
  en: number;
  enT: number;
  burn: boolean;
  dashT: number;
  dashCd: number;
  boost: number;
  mel: { t: number; w: Weapon; a: number; hit: Set<Unit>; far: boolean } | null;
  sp: Spec | null;
  dead: boolean;
  awake: boolean;
  t: number;
  t2: number;
  st: number;
  obj: boolean;
  parent: Unit | null;
  ox: number;
  oy: number;
  sd: number;
  walk: number;
  mul: number;
  tone: [number, number, number];
  kits: number;
  lead: number;
  way: number;
  stepN: number;
  mate: Unit | null;
  look: number;
  up: number;
  bl: number;
  wd: number;
  guard: number;
  home: [number, number];
  drop: number;
  lag: number;
  vy2?: number;
  buddy?: Unit | null;
  ward?: Unit | null;
  perch?: Building | null;
  hop?: { x0: number; y0: number; z0: number; t: number; b: Building };
  fly?: number;
  fa?: number;
  lagT?: number;
  dip: number;
  dv: number;
  lx: number;
  ly: number;
  pvx: number;
  pvy: number;
  brk: number;
}
interface Ctl {
  mx: number;
  my: number;
  aim: number;
  fire: [boolean, boolean, boolean];
  dash: boolean;
  hold: boolean;
  tgt: Unit | null;
}
interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  team: number;
  dmg: number;
  imp: number;
  life: number;
  splash: number;
  w?: string;
  tgt: Unit | null;
  turn: number;
  loft: boolean;
  own: Unit;
  big: number;
  age: number;
  up?: Unit;
}
interface Part {
  k: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  max: number;
  len: number;
  wid: number;
  grow: number;
  rot: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  grav: number;
  sd: number;
}
interface Flash {
  x: number;
  y: number;
  z: number;
  rad: number;
  r: number;
  g: number;
  b: number;
  t: number;
  max: number;
}
export interface Result {
  win: boolean;
  reason: string;
  ammo: number;
  dmg: number;
  time: number;
  kills: number;
  flag?: string;
  /** 連れて帰れた割合 */ share?: number;
  after?: string[];
}
/** 戦場にいる人。撃たれることはない。騒ぎになると逃げて隠れる */
interface Folk {
  x: number;
  y: number;
  a: number;
  ph: number;
  st: number;
  t: number;
  hx: number;
  hy: number;
  c: number;
  sit: boolean;
  wave: boolean;
  gone: boolean;
  h: number;
}
const COAT: [number, number, number][] = [
  [0.4, 0.34, 0.27],
  [0.3, 0.31, 0.33],
  [0.46, 0.42, 0.36],
  [0.36, 0.26, 0.22],
];
const TAU = Math.PI * 2,
  cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const adiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const turn = (a: number, b: number, m: number) => a + cl(adiff(a, b), -m, m);
const FOE = {
  drone: { hp: 130, r: 13, poise: 60, name: "ウォッチャー", spd: 135, rng: 210 },
  walker: { hp: 460, r: 15, poise: 200, name: "センチネル", spd: 78, rng: 300 },
  shield: { hp: 720, r: 17, poise: 420, name: "バルワーク", spd: 88, rng: 130 },
  turret: { hp: 640, r: 16, poise: 400, name: "タレット", spd: 0, rng: 430 },
  tank: { hp: 1250, r: 22, poise: 520, name: "ハウザー", spd: 52, rng: 400 },
  sniper: { hp: 380, r: 15, poise: 150, name: "マークスマン", spd: 60, rng: 620 },
  truck: { hp: 1700, r: 24, poise: 1e9, name: "熱輸送車", spd: 60, rng: 0 },
  core: { hp: 15000, r: 48, poise: 1e9, name: "熱源", spd: 0, rng: 0 },
  whale: { hp: 7600, r: 46, poise: 1e9, name: "ハクゲイの炉", spd: 58, rng: 0 },
  gen: { hp: 2600, r: 28, poise: 1e9, name: "増熱炉", spd: 0, rng: 0 },
  survey: { hp: 520, r: 18, poise: 260, name: "サーベイヤー", spd: 66, rng: 300 },
  link: { hp: 980, r: 18, poise: 420, name: "テザー", spd: 105, rng: 0 },
  sit: { hp: 6200, r: 26, poise: 1500, name: "ゲートキーパー", spd: 0, rng: 0 },
  plow: { hp: 4300, r: 34, poise: 1500, name: "グラインダー", spd: 62, rng: 520 },
  crowd: { hp: 2400, r: 34, poise: 1e9, name: "歩く人の列", spd: 0, rng: 0 },
  siren: { hp: 1100, r: 20, poise: 1e9, name: "サイレン", spd: 0, rng: 0 },
  dummy: { hp: 900, r: 16, poise: 260, name: "的", spd: 0, rng: 0 },
  wturret: { hp: 2300, r: 22, poise: 1e9, name: "ハクゲイの砲", spd: 0, rng: 560 },
  gill: { hp: 3000, r: 66, poise: 1e9, name: "ハクゲイの排熱口", spd: 0, rng: 0 },
};

export class Game {
  /** 遊び方の違う任務の進行 */ alt: Odd | null = null;
  /** 新しい戦い方の任務か */ nu = false;
  lit = 0;
  mateT = 0;
  rain: Rain[] = [];
  juked = false;
  jukeT = 0;
  dashAgo = 9;
  kicks = 0;
  jukes = 0;
  /** 戦いの熱。曲と灯がこれを見る */ heat = 0;
  src = "";
  focus: { u: Unit | null; n: number; t: number } = { u: null, n: 0, t: 0 };
  edge2 = 0;
  still = 0;
  mercy: Unit | null = null;
  mercyT = 0;
  wasDash = false;
  entry = 0;
  folk: Folk[] = [];
  fires: [number, number][] = [];
  fallB: (Building & Required<Pick<Building, "top">>)[] = [];
  pit: { r: Rect; t: number }[] = [];
  hv: [number, number] = [0, -1];
  last5 = 0;
  sum = 0;
  w: World;
  p: Unit;
  u: Unit[] = [];
  shots: Shot[] = [];
  parts: Part[] = [];
  fl: Flash[] = [];
  t = 0;
  R: Rng;
  spec: Spec;
  target: Unit | null = null;
  mouseAim: [number, number] = [0, 0];
  hits: { a: number; t: number; d: number; n: string }[] = [];
  tip = "";
  shake = 0;
  hurtV = 0;
  stop = 0;
  ended = 0;
  result: Result | null = null;
  spentAmmo = 0;
  taken = 0;
  kills = 0;
  radio: { who: string; text: string; t: number; max: number; calm: boolean; w: number }[] = [];
  /** この出撃で聞いた無線 */ log: [string, string][] = [];
  /** 敵が離れてからの秒数 */ lull = 9;
  /** 近くで起きている敵の数 */ close = 0;
  objText = "";
  timer = -1;
  core: Unit | null = null;
  boss: Unit | null = null;
  spots: { x: number; y: number; done: boolean; p: number }[] = [];
  exit: { x: number; y: number } | null = null;
  fP!: Int16Array;
  fC!: Int16Array;
  cuts: Cut[] = [];
  marks: { x: number; y: number; t: number; s: number }[] = [];
  cols: { b: Building; t: number }[] = [];
  slabs: { x: number; y: number; w: number; z: number; vz: number; s: number; r: Rect }[] = [];
  cine = 0;
  placeT = 5;
  gy = 0;
  chase = 0;
  mach = 0;
  machT = 0;
  gate = 0;
  later: { t: number; f: () => void }[] = [];
  safe: [number, number] = [0, 0];
  fall = 0;
  ft = 0;
  ph = 0;
  waveT = 0;
  said = new Set<string>();
  lost = 0;
  route: [number, number][] = [];
  stepT = 0;
  autoFire = true;
  calm = false;
  constructor(
    public m: Mission,
    public lo: Loadout,
    public snd: Sound,
    public inp: Pick<
      Input,
      | "bind"
      | "touch"
      | "pad"
      | "read"
      | "rumble"
      | "buf"
      | "hold"
      | "mx"
      | "my"
      | "rx"
      | "ry"
      | "mouse"
      | "stick"
      | "pressDash"
      | "pressRepair"
      | "r"
      | "l"
      | "b"
      | "dash"
    >,
    public flags: string[] = [],
    public cond: string[] = [],
    public paint: [[number, number, number], [number, number, number]] = [
      [0.96, 0.97, 1],
      [0.24, 0.27, 0.33],
    ],
  ) {
    this.R = rng(m.seed * 31 + 5);
    this.w = new World(m.seed, m.map);
    this.fP = this.w.field();
    this.fC = this.w.field();
    this.spec = spec(lo);
    this.p = this.unit("player", 0, this.w.start[0], this.w.start[1], {
      hp: this.spec.ap,
      r: 14,
      poise: this.spec.poise,
      name: "ヨダカ",
    });
    this.arm(this.p, this.spec);
    this.p.aim = this.p.leg = -Math.PI / 2;
    this.p.kits = cond.includes("nokit") ? 0 : 3;
    this.p.tone = paint[0];
    this.u.push(this.p);
    this.nu = m.type !== "range";
    this.setup();
  }
  unit(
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
      aim: this.R() * TAU,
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
      t: this.R() * 2,
      t2: 0,
      st: 0,
      obj: false,
      parent: null,
      ox: 0,
      oy: 0,
      sd: this.R() < 0.5 ? 1 : -1,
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
  arm(u: Unit, s: Spec) {
    u.sp = s;
    u.en = s.en;
    u.ammo = fullAmmo(s);
  }
  spawn(kind: FoeKind, x: number, y: number, o: Partial<Unit> = {}): Unit {
    const f = FOE[kind];
    const u = Object.assign(
      this.unit(
        kind,
        1,
        x,
        y,
        this.nu && kind === "drone"
          ? { ...f, hp: 190 }
          : this.nu && kind === "truck"
            ? { ...f, hp: 1300 }
            : f,
      ),
      o,
    );
    u.leg = u.aim;
    this.u.push(u);
    return u;
  }
  at(kind: FoeKind, x: number, y: number, rad = 60, o: Partial<Unit> = {}) {
    if (
      this.cond.includes("horde") &&
      ["drone", "walker", "shield", "sniper", "turret"].includes(kind) &&
      this.R() < 0.5
    ) {
      const [a, b] = this.w.near(x, y, rad + 70, this.R);
      this.spawn(kind, a, b, { ...o });
    }
    const [a, b] = this.w.near(x, y, rad, this.R);
    return this.spawn(kind, a, b, o);
  }
  ace(
    name: string,
    x: number,
    y: number,
    lo: Loadout,
    tone: [number, number, number],
    hpMul: number,
    mul: number,
  ) {
    const s = spec(lo),
      u = this.unit("ace", 1, x, y, { hp: s.ap * hpMul, r: 14, poise: s.poise * 1.9, name });
    this.arm(u, s);
    u.ammo = [9999, 9999, 9999];
    u.tone = tone;
    u.awake = true;
    u.mul = mul;
    u.kits = 1;
    u.aim = u.leg = Math.PI / 2;
    this.u.push(u);
    return u;
  }
  say(who: string, text: string, calm = false) {
    const x = tr(text),
      n = tr(who);
    this.radio.push({
      who: n,
      text: x,
      t: 0,
      max: Math.max(2.8, x.length * (lang === "en" ? 0.056 : lang === "zh" ? 0.15 : 0.115) + 1.4),
      calm,
      w: 0,
    });
    if (!this.log.some((l) => l[1] === x)) this.log.push([n, x]);
  }
  /** 急ぎの無線に席を空ける。まだ読まれていない、急がない話は残す */
  cut() {
    this.radio = this.radio.filter((m) => m.calm && !m.t);
  }
  /** 次に流す無線。敵が近いあいだは、急がない話を後ろへ回す */
  private voice(dt: number, k = 1) {
    this.close = this.u.reduce(
      (n, u) =>
        n +
        +(
          u.team === 1 &&
          !u.dead &&
          u.awake &&
          u.stun <= 0 &&
          u.kind !== "dummy" &&
          u.kind !== "truck" &&
          Math.hypot(u.x - this.p.x, u.y - this.p.y) < 360
        ),
      0,
    );
    this.lull = this.close || this.hurtV > 0.15 ? 0 : this.lull + dt;
    let m = this.radio[0];
    if (m && !m.t && m.calm && !this.result && this.lull < 1 && (m.w += dt) < 30) {
      const i = this.radio.findIndex((q) => !q.calm);
      if (i < 0) return;
      m = itemAt(this.radio.splice(i, 1), 0);
      this.radio.unshift(m);
    }
    if (m) {
      if (!m.t) this.snd.play("radio");
      m.t += dt * k;
      if (m.t > m.max) this.radio.shift();
    }
  }
  once(k: string, f: () => void) {
    if (!this.said.has(k)) {
      this.said.add(k);
      f();
    }
  }
  foes() {
    return this.u.filter(
      (u) =>
        u.team === 1 &&
        !u.dead &&
        u.kind !== "siren" &&
        u.kind !== "wturret" &&
        u.kind !== "gill" &&
        u.kind !== "whale",
    );
  }

  // ================= 任務 =================
  mid(i: number) {
    const l = this.m.mid[i];
    if (l) this.say(l[0], l[1], CALM[this.m.id]?.includes(i));
  }
  /** 閉める弁 */ valves: { x: number; y: number; p: number; done: boolean }[] = [];
  /** 街灯。記録を取り戻すごとに点く */ posts: { x: number; y: number; on: number }[] = [];
  still2: { x: number; y: number; a: number; h: number; sit: boolean }[] = [];
  marksT: { x: number; y: number; r: number; l: [string, string] }[] = [];
  dark = 0;
  cell: Building | null = null;
  hatsu = 0;
  wait(t: number, f: () => void) {
    this.later.push({ t, f });
  }
  pair(x: number, y: number, o: Partial<Unit> = {}) {
    const [ax, ay] = this.w.near(x - 90, y, 20, this.R),
      [bx, by] = this.w.near(x + 90, y, 20, this.R),
      a = this.spawn("link", ax, ay, o),
      b = this.spawn("link", bx, by, o);
    b.mate = a;
    a.sd = 1;
    b.sd = -1;
    b.t = a.t = 1.2;
    return Object.assign(a, { mate: b });
  }
  setup() {
    this.m.open.forEach((l) => this.say(l[0], l[1]));
    const c = this.m;
    switch (c.type) {
      case "sweep":
        this.at("walker", 1200, 1700, 60);
        this.at("drone", 1200, 1560, 60);
        this.at("walker", 600, 1500, 40);
        this.at("walker", 690, 1500, 40);
        this.at("drone", 1500, 1560, 50);
        this.at("walker", 1500, 1400, 60);
        this.at("turret", 1200, 1440, 30, { guard: Math.PI / 2, aim: Math.PI / 2 });
        break;
      case "convoy":
        this.p.x = 1500;
        this.p.y = 860;
        this.route = [
          [-60, 300],
          [2100, 300],
          [2100, 1500],
          [300, 1500],
          [300, 2100],
          [2470, 2100],
        ];
        if (this.nu) {
          convoy(this);
          break;
        }
        for (let i = 0; i < 5; i++) {
          const truck = this.spawn("truck", -60 - i * 150, 300, { aim: 0, way: 1, awake: true });
          this.at("drone", 300 + i * 90, 380, 60, { parent: truck });
          if (i % 2 === 0) this.at("walker", 380 + i * 120, 300, 50, { parent: truck });
        }
        this.at("walker", 1900, 1500);
        this.at("walker", 2100, 700, 80);
        this.at("tank", 1200, 1500, 60);
        this.at("shield", 600, 2000, 80);
        this.at("turret", 1500, 1500, 40);
        this.at("sniper", 700, 1500, 60);
        break;
      case "defend":
      case "last": {
        const last = c.type === "last";
        this.core = this.spawn("core", 1200, 1200, {
          team: 0,
          name: last ? "制御核" : "第二熱源",
          aim: 0,
        });
        if (last) this.core.hp = this.core.max = 21000;
        this.p.x = 1200;
        this.p.y = 1340;
        this.timer = 100;
        this.waveT = 4;
        this.w.vents.push({ x: 1040, y: 1290, r: 105 }, { x: 1360, y: 1110, r: 105 });
        break;
      }
      case "collect": {
        const nine = c.id === "n1";
        if (c.id === "k1") {
          for (const [x, y] of [
            [330, 1560],
            [2070, 1560],
            [1200, 380],
          ] as const)
            this.spots.push({ x, y, done: false, p: 0 });
          for (const [k, x, y] of [
            ["drone", 1100, 1800],
            ["walker", 1420, 1700],
            ["drone", 1400, 1420],
            ["walker", 330, 1340],
            ["turret", 330, 1720],
            ["drone", 480, 1500],
            ["shield", 2070, 1380],
            ["walker", 2070, 1760],
            ["turret", 900, 560],
            ["turret", 1500, 560],
            ["drone", 1000, 760],
            ["drone", 1400, 760],
          ] as const)
            this.at(k, x, y, 40);
          break;
        }
        const positions: [number, number][] = nine
          ? [
              [560, 1500],
              [1860, 1500],
              [1200, 640],
            ]
          : [
              [560, 1480],
              [1840, 1240],
              [1200, 420],
            ];
        for (const [x, y] of positions) {
          const [a, b] = this.w.near(x, y, 30, this.R);
          this.spots.push({ x: a, y: b, done: false, p: 0 });
        }
        if (nine) {
          const s = itemAt(this.spots, 2),
            b: Building = {
              x: s.x,
              y: s.y,
              w: 54,
              d: 46,
              h: 96,
              hp: 420,
              max: 420,
              ruin: false,
              seed: 0.31,
              tone: 0.42,
              sink: 0,
              dead: false,
              prop: 0,
            };
          this.w.b = this.w.b.filter(
            (o) => !(Math.abs(o.x - s.x) < o.w / 2 + 34 && Math.abs(o.y - s.y) < o.d / 2 + 30),
          );
          this.w.b.push(b);
          this.w.navDirty = true;
          this.cell = b;
        }
        if (nine) {
          this.at("drone", 900, 1900);
          this.at("survey", 900, 1560, 60);
          this.at("walker", 620, 1600, 80);
          this.at("drone", 1500, 1760);
          this.at("survey", 1900, 1620, 80);
          this.at("walker", 1500, 1500, 60);
          this.pair(1200, 820);
          this.at("drone", 1300, 700);
        } else if (c.id === "m4") {
          this.at("turret", 1050, 520, 40);
          this.at("turret", 1350, 520, 40);
        } else {
          this.at("drone", 700, 1700);
          this.at("drone", 640, 1560);
          this.at("walker", 620, 1400, 80);
          this.at("sniper", 1500, 1480, 60);
          this.at("walker", 1800, 1330, 80);
          this.at("walker", 1760, 1180, 90);
          this.at("turret", 1050, 520, 40);
          this.at("turret", 1350, 520, 40);
          this.at("tank", 1200, 700, 60);
        }
        break;
      }
      case "lift":
        this.valves = [];
        for (const x of [1060, 1340]) this.spawn("drone", x, 1000, { awake: true, drop: 420 });
        break;
      case "raid":
        for (const [x, y] of [
          [600, 1750],
          [1800, 1800],
          [600, 640],
          [1800, 640],
        ] as const) {
          const [a, b] = this.w.near(x, y, 40, this.R);
          this.spawn("gen", a, b, { aim: 0, awake: true });
          for (let k = 0; k < 2; k++) this.at("turret", a + (k ? 1 : -1) * 90, b + 60, 50);
          this.at("walker", a, b + 130, 70);
          this.at(y > 1000 ? "drone" : "shield", a + 60, b - 80, 60);
        }
        this.at("survey", 1200, 1500, 60);
        this.at("drone", 1200, 900);
        break;
      case "duel": {
        this.p.y = 1500;
        const a = (this.boss = this.ace(
          "ミミズク",
          1200,
          640,
          { body: "kagami", legs: "saka", right: "mg", left: "blade", back: "vt8", gen: "ro3" },
          [0.19, 0.18, 0.2],
          3.5,
          0.56,
        ));
        a.t = 2;
        break;
      }
      case "boss": {
        this.p.x = 1200;
        this.p.y = 2110;
        this.wh = new Hunt(this);
        break;
      }
      case "sneak":
      case "cold":
      case "march":
      case "quiet":
        this.alt = new Odd(this, c.type);
        break;
      case "range":
        for (const [x, y] of [
          [1090, 2130],
          [1310, 2130],
          [1200, 2085],
          [1200, 1950],
        ] as const)
          this.spawn("dummy", x, y, { aim: Math.PI / 2, awake: true });
        this.p.y = 2210;
        this.exit = { x: 1200, y: 2330 };
        break;
      case "cross":
        this.gy = SY.a1 - 130;
        this.chase = SY.a1 + 420;
        this.at("walker", OX - 90, OY - 1760, 20);
        this.at("walker", OX + 90, OY - 1850, 20);
        this.at("survey", OX, OY - 2380, 20);
        break;
    }
    this.objText = c.goal;
    this.safe = [this.p.x, this.p.y];
    if (!["shaft", "mill", "lift"].includes(this.w.kind) && c.type !== "range") {
      this.entry = 0.001;
      this.p.z = 520;
    }
    this.people();
  }
  /** 人と焚き火を置く。拾い手は機体の足もとで手を振る */
  people() {
    const id = this.m.id,
      camp = (x: number, y: number, n: number, wave = false) => {
        const [a, b] = this.w.near(x, y, 30, this.R);
        this.fires.push([a, b]);
        for (let i = 0; i < n; i++) {
          const q = (i / n) * TAU + this.R() * 0.6,
            X = a + Math.cos(q) * 15,
            Y = b + Math.sin(q) * 13;
          let hx = X,
            hy = Y,
            bd = 1e9;
          for (const o of this.w.b)
            if (!o.dead && o.prop === 0) {
              const d = Math.hypot(o.x - X, o.y - Y);
              if (d < bd) {
                bd = d;
                hx = o.x;
                hy = o.y;
              }
            }
          this.folk.push({
            x: X,
            y: Y,
            a: q + Math.PI,
            ph: this.R() * 6,
            st: 0,
            t: this.R() * 0.7,
            hx,
            hy,
            c: (this.R() * 4) | 0,
            sit: i % 2 === 1,
            wave: wave && i % 2 === 0,
            gone: false,
            h: 1.25 + this.R() * 0.15,
          });
        }
      };
    if (id === "m1") {
      camp(1090, 2180, 4, true);
      camp(560, 1980, 3);
      camp(1860, 1760, 3);
    } else if (id === "m2") {
      camp(1390, 940, 3, true);
      camp(420, 1820, 4);
      camp(1700, 1180, 3);
    } else if (id === "n1") {
      camp(1090, 2200, 3, true);
      camp(900, 1230, 3);
    } else if (id === "m3") {
      camp(1380, 1420, 3);
      for (let i = 0; i < 11; i++)
        this.folk.push({
          x: 1130 + (i % 4) * 44 + this.R() * 20,
          y: 1290 + ((i / 4) | 0) * 46 + this.R() * 20,
          a: 1.57,
          ph: this.R() * 6,
          st: 1,
          t: 0,
          hx: 1200 + (this.R() - 0.5) * 160,
          hy: 2330,
          c: (this.R() * 4) | 0,
          sit: false,
          wave: false,
          gone: false,
          h: 1.25 + this.R() * 0.15,
        });
    } else if (id === "f1") camp(1330, 2230, 3, true);
    else if (id === "r1" || id === "r2") camp(1090, 2190, 2);
    else if (id === "m4") {
      // アズマの人々。三年前の夜のまま、雪をかぶっている
      for (const [x, y, n] of [
        [1100, 2060, 3],
        [860, 1900, 2],
        [940, 1560, 4],
        [660, 1440, 3],
        [1540, 1640, 2],
        [1470, 1300, 4],
        [1760, 1290, 3],
        [1060, 1080, 2],
        [1330, 980, 3],
        [1120, 700, 4],
        [1290, 660, 3],
        [1200, 330, 6],
      ] as const)
        for (let i = 0; i < n; i++) {
          const [a, b] = this.w.near(
            x + (this.R() - 0.5) * 60,
            y + (this.R() - 0.5) * 46,
            18,
            this.R,
          );
          this.still2.push({
            x: a,
            y: b,
            a: this.R() * TAU,
            h: this.R() < 0.25 ? 1.15 : 1.65 + this.R() * 0.3,
            sit: this.R() < 0.35,
          });
        }
      for (const x of [856, 1456])
        for (let y = 2060; y > 380; y -= 210) this.posts.push({ x, y, on: 0 });
      this.posts.push({ x: 1090, y: 330, on: 0 }, { x: 1310, y: 330, on: 0 });
      this.marksT = [
        {
          x: 900,
          y: 1960,
          r: 170,
          l: ["ツグミ", "雪をかぶってるの、柱じゃないよ。……踏まないで。"],
        },
        {
          x: 900,
          y: 1500,
          r: 150,
          l: ["ツグミ", "その角がパン屋。閉まる前に行くと、耳をおまけしてくれた。"],
        },
        { x: 1500, y: 1500, r: 160, l: ["ツグミ", "学校の前だ。……ごめん、そこは黙ってて。"] },
        {
          x: 1200,
          y: 760,
          r: 190,
          l: ["ツグミ", "広場。出撃の前は、いつもここで整列した。あなた、毎回遅れてた。"],
        },
      ];
    }
  }
  stepFolk(dt: number) {
    const p = this.p;
    for (const f of this.folk) {
      if (f.gone) continue;
      const d = Math.hypot(p.x - f.x, p.y - f.y),
        hot =
          (this.heat > 0 &&
            (this.u.some(
              (u) => u.team === 1 && !u.dead && u.awake && Math.hypot(u.x - f.x, u.y - f.y) < 300,
            ) ||
              this.shots.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < 90))) ||
          (d < 46 && Math.hypot(p.vx, p.vy) > 60);
      if (f.st === 0) {
        if (hot) {
          f.t -= dt;
          if (f.t < 0) f.st = 1;
        } else if (d < 170 && f.wave) f.a = Math.atan2(p.y - f.y, p.x - f.x);
        f.ph += dt * 0.3;
      } else {
        const a =
          Math.atan2(f.hy - f.y, f.hx - f.x) +
          (f.hy > 2300 ? Math.sin(f.ph * 0.1 + f.c) * 0.25 : 0);
        f.a = turn(f.a, a, dt * 9);
        f.x += Math.cos(f.a) * 62 * dt;
        f.y += Math.sin(f.a) * 62 * dt;
        f.ph += dt * 13;
        if (this.w.at(f.x, f.y, 5) || Math.hypot(f.hx - f.x, f.hy - f.y) < 12) f.gone = true;
      }
    }
  }
  edge(): [number, number] {
    const a = itemAt(ROADS, (this.R() * ROADS.length) | 0),
      s = (this.R() * 4) | 0;
    return s === 0 ? [a, 40] : s === 1 ? [a, 2360] : s === 2 ? [40, a] : [2360, a];
  }
  wave(list: FoeKind[], obj: number, near = false, north = false, south = false) {
    for (const q of squads(list)) {
      let [x, y] = this.edge();
      if (near) {
        const a = north
          ? -Math.PI / 2 + (this.R() - 0.5) * 1.5
          : south
            ? Math.PI / 2 + (this.R() - 0.5) * 1.5
            : this.R() * TAU;
        [x, y] = this.w.near(
          cl(1200 + Math.cos(a) * 760, 60, 2340),
          cl(1200 + Math.sin(a) * 760, 60, 2340),
          40,
          this.R,
        );
      }
      const o = this.R() < obj;
      for (const k of q) this.at(k, x, y, q.length > 1 ? 60 : 30, { awake: true, obj: o });
    }
  }
  get activeBoss() {
    if (!this.boss) throw new Error(`${this.m.id}: ボスが出現していません`);
    return this.boss;
  }
  get objectiveCore() {
    if (!this.core) throw new Error(`${this.m.id}: 護衛対象が未設定です`);
    return this.core;
  }
  script(dt: number) {
    const T = "ツグミ",
      left = this.foes().length;
    switch (this.m.type) {
      case "sweep":
        this.objText = `警備機を倒す 残り${left}機`;
        if (this.ph === 0 && !left) {
          this.ph = 1;
          this.mid(0);
          this.p.kits = Math.min(3, this.p.kits + 1);
          this.resupply();
          this.tip = "supply";
          this.snd.play("repair");
          this.snd.play("alert");
          for (const [x, y] of [
            [560, 860],
            [1860, 1010],
          ] as const) {
            const [a, b] = this.w.near(x, y, 60, this.R);
            this.spawn("siren", a, b, { awake: true, t: 2.5 });
            this.at("walker", a, b + 120, 60, { awake: false });
          }
          this.at("walker", 1160, 980, 60);
          this.at("walker", 1240, 980, 60);
        } else if (this.ph === 1) {
          const n = this.u.filter((u) => u.kind === "siren" && !u.dead).length;
          this.objText = `警報塔サイレンを倒す 残り${n}本`;
          if (!n) {
            this.ph = 2;
            this.mid(1);
            this.mid(2);
            this.p.kits = Math.min(3, this.p.kits + 1);
            this.resupply();
            this.tip = "supply";
            this.snd.play("quake");
            const x = ROADS[this.p.x < 1200 ? 2 : 1],
              y = this.p.y > 1200 ? 300 : 2050;
            this.boss = this.spawn("plow", x, y, {
              awake: true,
              t: 3,
              aim: y < 1200 ? Math.PI / 2 : -Math.PI / 2,
            });
          }
        } else if (this.ph === 2) {
          this.objText =
            this.activeBoss.stun > 0
              ? "今だ。むき出しの砕氷車を叩く"
              : "砕氷車グラインダーを建物にぶつける";
          if (this.activeBoss.dead) {
            for (const u of this.foes()) this.hurt(u, 1e5, 0, u.x + 5, u.y, this.p);
            this.end(true, "配管区が静かになった");
          }
        }
        break;
      case "convoy": {
        const trucks = this.u.filter((u) => u.kind === "truck" && !u.dead),
          dead = 5 - trucks.length - this.lost;
        if (this.ph) {
          this.objText = `公社の追手を退ける ${this.nu && this.said.has("w2") ? 2 : 1}/2組 残り${left}機`;
          for (const u of this.u) if (u.kind === "truck" && !u.dead) u.stun = 9;
          if (this.nu && this.waveT < -4 && (left <= 1 || this.waveT < -45))
            this.once("w2", () => {
              chase(this, 1);
              this.waveT = 2;
            });
          if (!left && this.waveT < 0 && (!this.nu || this.said.has("w2")))
            this.end(true, "車列を止め、追手を退けた");
          this.waveT -= dt;
          break;
        }
        this.objText = `輸送車を止める ${dead}/4両` + (this.lost ? ` 逃走${this.lost}` : "");
        if (dead >= 1) this.once("a", () => this.mid(0));
        if (this.lost === 1)
          this.once("b", () => {
            this.mid(0);
            this.mid(1);
            this.snd.play("alert");
          });
        if (dead >= 4) {
          this.ph = 1;
          this.waveT = 1;
          for (const u of this.u)
            if (
              u.team === 1 &&
              u.kind !== "truck" &&
              !u.dead &&
              Math.hypot(u.x - this.p.x, u.y - this.p.y) > 700
            )
              u.dead = true;
          for (const u of this.u)
            if (u.kind === "truck" && !u.dead) {
              u.team = 0;
              u.vx = u.vy = 0;
            }
          this.p.kits = Math.min(3, this.p.kits + 1);
          this.resupply();
          this.mid(2);
          this.snd.play("alert");
          if (this.nu) {
            chase(this, 0);
            for (const u of this.foes()) u.awake = true;
          } else
            this.wave(
              ["tank", "shield", "shield", "sniper", "walker", "walker", "drone", "drone", "drone"],
              0,
              true,
            );
        } else if (this.lost >= 2) this.end(false, "輸送車に逃げられた");
        break;
      }
      case "defend":
      case "last": {
        const last = this.m.type === "last",
          c = this.objectiveCore;
        this.objText = `${c.name}を守る`;
        if (!last && this.ph === 0) {
          if (this.timer < 68)
            this.once("leak", () => {
              for (const [x, y] of [
                [700, 1190],
                [1690, 1210],
              ] as const) {
                const [a, b] = this.w.near(x, y, 40, this.R);
                this.valves.push({ x: a, y: b, p: 0, done: false });
              }
              this.cut();
              this.say(
                "公社の担当者",
                "熱管が二本、外れました。漏れているあいだは、熱源がもちません。弁を閉めてください。",
              );
              this.snd.play("fell", 0.7);
              this.shake = 8;
              this.tip = "valve";
            });
          const open = this.valves.filter((v) => !v.done);
          if (open.length) {
            this.objText = `外れた熱管の弁を閉める 残り${open.length}か所`;
            c.hp -= 24 * open.length * dt;
            if (c.hp <= 0) this.die(c, null);
            for (const v of open) {
              if (Math.hypot(v.x - this.p.x, v.y - this.p.y) < 58) {
                v.p += dt / 1.7;
                if (v.p >= 1) {
                  v.done = true;
                  this.snd.play("clamp", 1.2);
                  this.ring(v.x, v.y, 80, 0.9, 0.92, 0.95);
                  if (this.valves.every((q) => q.done))
                    this.once("shut", () => this.say(T, "止まった。圧、戻ってる。"));
                }
              } else v.p = Math.max(0, v.p - dt * 0.4);
              if (Math.random() < dt * 40)
                this.part(0, v.x, v.y, 8, {
                  vx: (Math.random() - 0.5) * 60,
                  vy: -50 - Math.random() * 70,
                  vz: 60,
                  len: 12,
                  wid: 12,
                  grow: 40,
                  max: 1.2,
                  r: 0.86,
                  g: 0.84,
                  b: 0.82,
                  a: 0.6,
                });
            }
          }
          if (this.timer < 31)
            this.once("ram", () => {
              this.cut();
              this.say(
                T,
                "砕氷車! 熱源に、まっすぐ向かってる。横から崩すか、手前の建物にぶつけて!",
              );
              const y = this.p.y > 1200 ? 300 : 2080,
                u = this.spawn("plow", 1200, y, {
                  awake: true,
                  obj: true,
                  t: 4,
                  aim: y < 1200 ? Math.PI / 2 : -Math.PI / 2,
                });
              this.boss = u;
              this.tip = "ram";
              this.snd.play("quake");
            });
          if (this.boss && !this.boss.dead && !open.length)
            this.objText = "熱源へ突っ込む砕氷車を止める";
        }
        if (this.ph === 0) {
          this.timer = Math.max(0, this.timer - dt);
          this.waveT -= dt;
          if (this.waveT <= 0 && this.timer > 8) {
            const n = (100 - this.timer) / 100;
            this.waveT = last ? 11.5 : 13.5;
            let l: FoeKind[] = ["drone", "drone", "walker"];
            if (last) {
              const north = n < 0.5;
              l = north
                ? ["drone", "drone", "drone", "walker", "walker", n > 0.25 ? "sniper" : "drone"]
                : ["walker", "shield", "shield", "tank", n > 0.75 ? "tank" : "walker"];
              if (left < 13) this.wave(l, 0.5, true, north, !north);
              if (!north)
                this.once("union", () => {
                  this.cut();
                  this.say(
                    "機構の声",
                    "北が引きました。……南、組合です。砕氷車を持ち出しています。",
                  );
                  this.spawn("plow", 1200, 2100, {
                    awake: true,
                    obj: true,
                    t: 5,
                    aim: -Math.PI / 2,
                  });
                });
              return;
            }
            if (this.boss && !this.boss.dead) {
              if (left < 9) this.wave(["drone", "walker"], 0.45, true);
              return;
            }
            if (n > 0.15) l.push("walker", "drone");
            if (n > 0.3) l.push("shield");
            if (n > 0.42) l.push("tank");
            if (n > 0.6) l.push("sniper", "drone");
            if (left < 12) this.wave(l, 0.45, true);
          }
          if (this.timer < 50)
            this.once("h", () => {
              this.mid(0);
              this.resupply();
              this.snd.play("repair");
            });
          if (!last && this.timer < 24) this.once("h2", () => this.mid(1));
          if (c.hp < c.max * 0.4)
            this.once("c", () => {
              this.say(T, `${c.name}がもたない! 近くの敵を先に!`);
              this.snd.play("alert");
            });
          if (this.timer <= 0) {
            if (!last) this.end(true, "熱源を守り抜いた");
            else {
              this.ph = 1;
              this.timer = -1;
              for (const u of this.u) {
                u.obj = false;
                if (u.team === 1 && Math.hypot(u.x - this.p.x, u.y - this.p.y) > 420) u.dead = true;
              }
              this.p.kits = 3;
              this.resupply();
              this.mid(1);
              this.snd.play("alert");
              if (this.flags.includes("spare")) {
                const o = this.ace(
                  "ミミズク",
                  this.p.x + 90,
                  this.p.y + 60,
                  {
                    body: "kagami",
                    legs: "saka",
                    right: "mg",
                    left: "blade",
                    back: "vt8",
                    gen: "ro3",
                  },
                  [0.19, 0.18, 0.2],
                  2,
                  0.55,
                );
                o.team = 0;
                this.say("ミミズク", "夜番だ。……一人で足りるなら、帰る。");
              }
              this.boss = this.ace(
                "公社監査官 シラサギ",
                1200,
                420,
                {
                  body: "hari",
                  legs: "yotsu",
                  right: "laser",
                  left: "blade",
                  back: "ms4",
                  gen: "ro3",
                },
                [0.38, 0.38, 0.41],
                1.15,
                0.32,
              );
            }
          }
        } else {
          this.objText = "最後の2機を退ける";
          const a = this.u.filter((x) => x.kind === "ace" && !x.dead && x.team === 1);
          if (this.ph === 1 && this.activeBoss.hp < this.activeBoss.max * 0.4) {
            this.ph = 2;
            this.mid(2);
            this.resupply();
            this.tip = "supply";
            this.snd.play("alert");
            a.push(
              this.ace(
                "組合頭 ヤマセミ",
                1200,
                1990,
                { body: "tsuchi", legs: "kuta", right: "bz", left: "sgL", back: "hg", gen: "ro2" },
                [0.34, 0.27, 0.24],
                0.62,
                0.3,
              ),
            );
            this.p.kits = Math.min(3, this.p.kits + 1);
          }
          if (a[0]) this.boss = this.boss && a.includes(this.boss) ? this.boss : a[0];
          else this.end(true, "制御核を守り抜いた");
        }
        if (c.dead) this.end(false, `${c.name}が失われた`);
        break;
      }
      case "collect": {
        const nine = this.m.id === "n1",
          n = this.spots.filter((s) => s.done).length;
        const shut = nine && !!this.cell && !this.cell.dead;
        const mill = this.m.id === "k1";
        if (mill) this.w.run = n;
        const thing = mill ? "軸" : nine ? "発信機" : this.m.id === "r2" ? "帳簿" : "記録装置";
        this.objText =
          n < 3
            ? nine && n === 2 && this.spots[2]?.done === false
              ? shut
                ? "柱を削って、中の人を助け出す"
                : "ハツのそばで止まる"
              : mill
                ? `軸を起こす ${n}/3`
                : `${thing}を回収する ${n}/3`
            : "帰投地点へ戻る";
        if (nine && !shut && this.spots[2]?.done === false) this.hatsu = 1;
        if (this.m.id === "m4") {
          const q = this.marksT.find((m) => Math.hypot(m.x - this.p.x, m.y - this.p.y) < m.r);
          if (q && this.heat <= 0 && !this.radio.length) {
            this.marksT = this.marksT.filter((m) => m !== q);
            this.say(q.l[0], q.l[1]);
          }
          const want = (this.posts.length * n) / 3;
          this.posts.forEach((o, i) => {
            if (i < want) o.on = Math.min(1, o.on + dt * 0.7);
          });
        }
        for (const s of this.spots)
          if (!s.done && !(shut && s === this.spots[2])) {
            const d = Math.hypot(s.x - this.p.x, s.y - this.p.y);
            if (d < 58) {
              s.p += dt / 2.6;
              if (s.p >= 1) {
                s.done = true;
                this.snd.play("ok");
                this.ring(s.x, s.y, 80, 0.9, 0.92, 0.95);
                const k = this.spots.filter((q) => q.done).length;
                if (nine && s === this.spots[2]) {
                  this.hatsu = 2;
                  this.say("ハツ", "……外だ。外の音だ。");
                } else this.mid(nine ? (this.said.has("r1") ? 1 : 0) : k - 1);
                if (nine && s !== this.spots[2]) this.said.add("r1");
                if (nine && k === 2 && this.spots[2]?.done === false) this.mid(2);
                if (k === 3 && this.m.id !== "r2") this.mid(3);
                if (this.m.id === "r2" && k === 2) {
                  this.mid(3);
                  this.at("plow", s.x, s.y - 200, 240, { awake: true, t: 3 });
                }
                const l: FoeKind[] = nine
                  ? k === 1
                    ? ["walker", "drone", "survey"]
                    : k === 2
                      ? ["shield", "walker", "drone"]
                      : ["survey", "shield", "walker", "drone", "drone"]
                  : this.m.id === "m4"
                    ? k === 1
                      ? ["walker", "walker", "drone"]
                      : k === 2
                        ? ["shield", "walker", "sniper", "drone"]
                        : ["tank", "shield", "sniper", "drone", "drone"]
                    : k === 1
                      ? ["walker", "drone", "drone"]
                      : k === 2
                        ? ["shield", "walker", "drone", "drone"]
                        : ["tank", "shield", "drone", "drone", "sniper"];
                for (const q of l) this.at(q, s.x, s.y, 330, { awake: true });
                if (k === 2 || (nine && k === 3)) this.pair(s.x, s.y + 160, { awake: true });
                this.snd.play("alert");
                if (k === 3) this.exit = { x: 1200, y: 2270 };
              }
            } else s.p = Math.max(0, s.p - dt * 0.5);
          }
        if (this.exit && Math.hypot(this.exit.x - this.p.x, this.exit.y - this.p.y) < 80)
          this.end(
            true,
            nine
              ? "ハツを連れて帰った"
              : this.m.id === "k1"
                ? "軸が三本とも、回りだした"
                : this.m.id === "r2"
                  ? "帳簿を三冊とも持ち出した"
                  : "記録をすべて持ち帰った",
          );
        break;
      }
      case "lift":
        this.lift(dt);
        break;
      case "raid": {
        const g = this.u.filter((u) => u.kind === "gen" && !u.dead).length,
          n = 4 - g;
        this.objText = `増熱炉を破壊する ${n}/4基`;
        if (n > this.ph) {
          this.ph = n;
          this.mid(n - 1);
          this.snd.play("alert");
          if (n < 4)
            this.wave(
              n === 1
                ? ["walker", "drone", "plow"]
                : n === 2
                  ? ["shield", "walker", "sniper", "drone", "drone"]
                  : ["tank", "shield", "walker", "walker", "drone", "drone"],
              0,
              true,
            );
          if (n === 2) this.pair(1200, 1200, { awake: true });
          this.resupply();
          if (n === 2) this.p.kits = Math.min(3, this.p.kits + 1);
        }
        if (!g) this.end(true, "増熱炉をすべて止めた");
        break;
      }
      case "duel": {
        const b = this.activeBoss;
        this.objText = "ミミズクを撃破する";
        if (b.hp < b.max * 0.72)
          this.once("a", () => {
            this.cut();
            this.resupply();
            this.say("ミミズク", "足もとを見ろ。ここはもう、街じゃない。");
            this.tip = "pit";
            this.snd.play("fell");
            this.shake = 12;
            for (const r of [
              { x0: 800, x1: 1040, y0: 640, y1: 850 },
              { x0: 1360, x1: 1600, y0: 640, y1: 850 },
              { x0: 1090, x1: 1310, y0: 960, y1: 1150 },
            ]) {
              this.pit.push({ r, t: 3.2 });
              this.w.holes++;
              const cx = (r.x0 + r.x1) / 2,
                cy = (r.y0 + r.y1) / 2;
              for (let i = 0; i < 9; i++) {
                const a = (i / 9) * TAU;
                this.w.scar.line(cx, cy, Math.cos(a), Math.sin(a), 110, 4, 220, 1);
              }
            }
          });
        if (b.hp < b.max * 0.42)
          this.once("b", () => {
            this.mid(1);
            this.say("ツグミ", "灯が落ちた。……目だけ追って。赤いのが、彼。");
            this.dark = 17;
            this.snd.play("gate");
          });
        this.dark = Math.max(0, this.dark - dt);
        if (this.mercy) this.dark = 0;
        this.stepFlare(b, dt);
        {
          const p = this.p,
            dx = p.x - b.x,
            dy = p.y - b.y,
            d = Math.hypot(dx, dy) || 1;
          if (d < 40 && !p.mel) {
            const k = ((40 - d) * Math.min(1, dt * 14)) / d;
            p.x += dx * k;
            p.y += dy * k;
            this.w.push(p, () => {});
          }
        }
        if (b.dead) {
          this.end(true, "ミミズク、沈黙");
          if (this.result) this.result.flag = "kill";
          break;
        }
        if (!this.mercy && b.hp <= b.max * 0.125) {
          this.mercy = b;
          this.mercyT = 0;
          this.flare = null;
          this.tip = "mercy";
          this.shots = [];
          this.cut();
          this.mid(2);
          this.mid(3);
          b.stun = 99;
          b.vx = b.vy = 0;
          this.target = null;
        }
        if (this.mercy) {
          this.mercyT += dt;
          b.stun = 99;
          this.objText = `とどめを刺すか、離れて見逃すか ${Math.max(0, Math.ceil(12 - this.mercyT))}`;
          if (
            this.mercyT > 12 ||
            (this.mercyT > 2.5 && Math.hypot(b.x - this.p.x, b.y - this.p.y) > 430)
          ) {
            this.end(true, "ミミズクを残して、街へ戻った");
            if (this.result) this.result.flag = "spare";
          }
        }
        break;
      }
      case "boss": {
        if (!this.wh) throw new Error("追跡戦が未設定です");
        this.wh.step(dt);
        break;
      }
      case "range":
        this.p.ammo = fullAmmo(this.spec);
        this.p.hp = this.p.max;
        this.last5 -= dt;
        if (this.last5 < 0) this.sum = 0;
        this.objText = this.sum
          ? `的に与えた損傷 ${Math.round(this.sum)}`
          : "的を撃つ。白い輪でドックへ戻る";
        if (Math.hypot(1200 - this.p.x, 2330 - this.p.y) < 46) this.end(true, "");
        break;
      case "sneak":
      case "cold":
      case "march":
      case "quiet":
        if (!this.alt) throw new Error("特殊任務が未設定です");
        this.alt.step(dt);
        break;
      case "cross":
        this.cross(dt);
        break;
    }
    if (this.p.dead)
      this.end(
        false,
        this.killer
          ? `決め手は${KANJI[this.killer] ? KANJI[this.killer] + " " : ""}${this.killer}の一撃だった`
          : "機体大破",
      );
  }
  // ---- 大竪坑: 橋、九層街の端、建設機の床、座者台、地下門
  /** 昇降機。階を上がりながら戦い、最後の区間だけは何も来ない */
  lv = 0;
  floor() {
    return Math.min(112, 1 + Math.round(this.w.rise / 135));
  }
  fallIn(k: FoeKind) {
    const a = this.R() * TAU,
      q = 120 + this.R() * 170,
      x = cl(1200 + Math.cos(a) * q, 900, 1500),
      y = cl(1200 + Math.sin(a) * q, 900, 1500);
    this.spawn(k, x, y, { awake: true, drop: k === "drone" ? 200 : 380 });
  }
  lift(dt: number) {
    const w = this.w,
      f = this.floor(),
      left = this.foes().length,
      go = (to: number, v: number) => {
        const end = (to - 1) * 135,
          on = w.rise < end;
        this.lv +=
          ((on ? Math.min(v, (end - w.rise) * 1.6 + 30) : 0) - this.lv) * Math.min(1, dt * 2.2);
        if (on) w.rise = Math.min(end, w.rise + this.lv * dt);
        return !on;
      },
      stop = () => {
        this.lv = 0;
        this.shake = 11;
        this.snd.play("fell", 0.7);
        this.snd.play("clamp");
      };
    this.waveT -= dt;
    const drip = (l: FoeKind[], max: number, gap: number) => {
      if (this.waveT <= 0 && left < max) {
        this.waveT = gap;
        for (const k of l) this.fallIn(k);
        this.snd.play("dash", 0.5);
      }
    };
    if (this.ph === 0) {
      this.objText = `昇降機で上がる ${f}階`;
      drip(f < 14 ? ["walker", "drone"] : ["walker", "shield", "drone"], 5, 6);
      if (go(30, 210)) {
        stop();
        this.ph = 1;
        this.mid(0);
        for (const x of [900, 1500])
          this.valves.push({ x, y: x < 1200 ? 1470 : 930, p: 0, done: false });
        this.waveT = 1.5;
      }
    } else if (this.ph === 1) {
      const v = this.valves.filter((q) => !q.done);
      this.objText = `錘の留め具を外す 残り${v.length}か所`;
      drip(["walker", "drone", "drone"], 6, 7);
      for (const q of v) {
        if (Math.hypot(q.x - this.p.x, q.y - this.p.y) < 58) {
          q.p += dt / 2.2;
          if (q.p >= 1) {
            q.done = true;
            this.snd.play("clamp", 1.2);
            this.ring(q.x, q.y, 80, 0.9, 0.92, 0.95);
            this.shake = 6;
          }
        } else q.p = Math.max(0, q.p - dt * 0.4);
      }
      if (!v.length) {
        this.ph = 2;
        this.waveT = 2;
        this.snd.play("gate");
        this.resupply();
      }
    } else if (this.ph === 2) {
      this.objText = `昇降機で上がる ${f}階`;
      drip(f < 52 ? ["shield", "walker", "drone"] : ["sniper", "walker", "drone"], 6, 7);
      this.placeT -= dt;
      if (f > 34 && f < 72 && Math.random() < dt * 0.42 && this.marks.length < 2)
        this.marks.push({
          x: cl(this.p.x + (Math.random() - 0.5) * 160, 920, 1480),
          y: cl(this.p.y + (Math.random() - 0.5) * 160, 920, 1480),
          t: 1.1,
          s: 24,
        });
      if (f > 46)
        this.once("lk", () => {
          this.pair(1200, 1000, { awake: true });
        });
      if (go(75, 230)) {
        stop();
        this.ph = 3;
        this.mid(1);
        this.dark = 40;
        this.waveT = 99;
        for (const k of ["tank", "walker", "walker", "shield"] as const) this.fallIn(k);
      }
    } else if (this.ph === 3) {
      this.objText = `降りてきた敵を倒す 残り${left}機`;
      this.dark = Math.max(3, this.dark - dt);
      if (this.t > 0 && !left) {
        this.once("more", () => {
          for (const k of ["sniper", "drone", "drone", "shield"] as const) this.fallIn(k);
        });
        if (!this.foes().length) {
          this.ph = 4;
          this.dark = 1.2;
          this.snd.play("gate");
          this.rest();
          this.cut();
        }
      }
    } else if (this.ph === 4) {
      this.dark = Math.max(0, this.dark - dt);
      this.objText = `昇降機で上がる ${f}階`;
      if (f >= 88) this.once("q1", () => this.mid(2));
      if (f >= 97) this.once("q2", () => this.mid(3));
      if (go(112, 190)) {
        this.ph = 5;
        this.shake = 4;
        this.snd.play("clamp");
        this.mid(4);
        this.spots.push({ x: 1200, y: 920, done: false, p: 0 });
      }
    } else {
      const q = itemAt(this.spots, 0);
      this.objText = "住民の原簿を取り出す";
      if (Math.hypot(q.x - this.p.x, q.y - this.p.y) < 62) {
        q.p += dt / 3;
        if (q.p >= 1 && !q.done) {
          q.done = true;
          this.snd.play("ok");
          this.end(true, "十一万の名前を持ち帰った");
        }
      } else q.p = Math.max(0, q.p - dt * 0.5);
    }
  }
  /** 屋内の仕掛け。帯は敵も運び、押し型は敵も潰す */
  pressed = 0;
  indoor(dt: number) {
    const w = this.w;
    if (!w.run) return;
    for (const u of this.u)
      if (!u.dead && u.kind !== "drone" && u.kind !== "turret" && u.drop <= 0) {
        const [a, b] = w.drift(u.x, u.y);
        if (a || b) {
          u.x += a * dt;
          u.y += b * dt;
          w.push(u, () => {});
        }
      }
    for (const q of w.press) {
      if (w.run <= q.z) continue;
      const a = q.t % q.per,
        n = (q.t += dt) % q.per;
      if (n >= a) continue;
      const v = this.vol(q.x, q.y);
      this.snd.play("slab", v * 0.8);
      if (v > 0.3) this.shake += 2.5 * v;
      this.dust(q.x, q.y, 8, 26);
      for (const u of this.u.slice())
        if (
          !u.dead &&
          u.kind !== "drone" &&
          u.drop <= 0 &&
          Math.abs(u.x - q.x) < q.s + u.r * 0.3 &&
          Math.abs(u.y - q.y) < q.s + u.r * 0.3
        ) {
          this.cause = "押し型";
          this.hurt(u, u === this.p ? 620 : 1300, 500, u.x, u.y + 1, u === this.p ? null : this.p);
          if (u !== this.p && u.dead) this.pressed++;
        }
    }
  }
  /** ミミズクの排熱。張りつかれると輪で予告してから噴く。離れるか、回避で抜ける */
  flare: { t: number } | null = null;
  hug = 0;
  stepFlare(b: Unit, dt: number) {
    const p = this.p,
      d = Math.hypot(p.x - b.x, p.y - b.y);
    if (this.mercy || b.dead) return;
    if (this.flare) {
      if (b.stun > 0) {
        this.flare = null;
        this.hug = 0;
        return;
      }
      b.vx *= 0.86;
      b.vy *= 0.86;
      this.flare.t -= dt;
      if (this.flare.t <= 0) {
        this.flare = null;
        this.hug = -2.6;
        this.ring(b.x, b.y, 150, 1, 0.45, 0.16);
        this.flash(b.x, b.y, 24, 240, 1, 0.5, 0.2, 0.4);
        this.snd.play("boom", 0.8);
        this.shake += 7;
        this.dust(b.x, b.y, 14, 60);
        if (d < 128 && p.dashT <= 0) {
          this.cause = "排熱";
          this.hurt(p, 760, 520, b.x, b.y, b);
          const a = Math.atan2(p.y - b.y, p.x - b.x);
          p.vx += Math.cos(a) * 320;
          p.vy += Math.sin(a) * 320;
        }
      }
      return;
    }
    this.hug =
      d < 120 && !(b.stun > 0)
        ? this.hug + dt
        : Math.max(Math.min(0, this.hug + dt), this.hug - dt * 0.5);
    if (this.hug > 1.1) {
      this.flare = { t: 0.75 };
      this.snd.play("hydro", 0.7);
      this.tip = "flare";
    }
  }
  rest() {
    this.p.hp = Math.min(this.p.max, this.p.hp + this.p.max * 0.4);
    this.p.kits = Math.min(3, this.p.kits + 1);
    this.resupply();
    this.say("ツグミ", "補給を落とした。弾と修理剤、受け取って。");
    this.snd.play("repair");
  }
  cross(dt: number) {
    const p = this.p,
      y = p.y - OY,
      mob = this.u.filter((u) => u.team === 1 && !u.dead && u.kind !== "sit").length,
      dropIn = (k: FoeKind, x: number, yy: number, h: number) =>
        this.spawn(k, OX + x, OY + yy, { awake: true, drop: h }),
      sit = this.u.find((u) => u.kind === "sit");
    this.machT += dt;
    if (this.ph === 0) {
      this.objText = "橋を渡る";
      if (y < SY.edge + 8) {
        this.ph = 1;
        this.cine = 0.001;
        this.snd.play("quake");
      }
    } else if (this.ph === 1) {
      if (this.cine < 6) this.cine += dt;
      if (
        this.u.some((u) => u.kind === "survey" && !u.dead && Math.hypot(u.x - p.x, u.y - p.y) < 500)
      )
        this.once("s", () => this.mid(0));
      if (y < -2760) {
        this.ph = 2;
        this.lead = 0;
      }
    } else if (this.ph === 2) {
      this.objText = "足場を確保する";
      if (this.lead === 0 && y < -2840) {
        this.lead = 1;
        dropIn("walker", -150, -3240, 380);
        dropIn("walker", 40, -3320, 460);
        dropIn("shield", 210, -3200, 540);
        this.snd.play("alert");
      } else if (this.lead === 1 && !mob) {
        this.lead = 2;
        this.wait(0.8, () => {
          const a = this.pair(OX, OY - 3230, { awake: true, drop: 420 });
          a.mate.drop = 440;
          dropIn("survey", 220, -3340, 540);
          dropIn("drone", -160, -3380, 0);
          this.lead = 3;
        });
      } else if (this.lead === 3 && !mob) {
        this.ph = 3;
        this.lead = 0;
        this.mach = 0;
        this.rest();
        this.mid(1);
      }
    } else if (this.ph === 3) {
      this.objText = "建設機を待つ";
      this.mach += dt;
      if (this.mach > 2) {
        this.once("q", () => this.snd.play("quake"));
        this.shake = Math.max(this.shake, 2.4);
      }
      if (this.mach > 7) {
        this.ph = 4;
        this.lead = 0;
        this.mid(2);
      }
    } else if (this.ph === 4) {
      this.objText = "床が落ちる前に走る";
      const n = SLABS[this.lead],
        sp = n ? cl(300 + (this.gy + 780 - y) * 1.1, 190, 560) : 420;
      this.gy -= sp * dt;
      this.shake = Math.max(this.shake, 0.8);
      if (n && this.gy < n.y) {
        const w = n.w + 34;
        this.slabs.push({
          x: n.x + OX,
          y: n.y + OY,
          w,
          z: 232,
          vz: 0,
          s: 1,
          r: { x0: n.x + OX - w / 2, x1: n.x + OX + w / 2, y0: n.y + OY - 126, y1: n.y + OY + 126 },
        });
        const via = (m: typeof n | undefined) =>
            m
              ? (Math.max(m.x - m.w / 2, n.x - n.w / 2) + Math.min(m.x + m.w / 2, n.x + n.w / 2)) /
                2
              : n.x,
          e0 = via(SLABS[this.lead - 1]),
          e1 = via(SLABS[this.lead + 1]),
          room = (x: number) => Math.min(Math.abs(x - e0), Math.abs(x - e1)),
          left = n.x - n.w / 2 + 30,
          right = n.x + n.w / 2 - 30,
          x = room(left) >= room(right) ? left : right;
        if ([3, 5, 8, 10, 12, 13, 15, 17, 19].includes(this.lead) && room(x) > 88)
          this.wait(0.6, () => this.marks.push({ x: x + OX, y: n.y + OY - 10, t: 0.7, s: 29 }));
        this.lead++;
      }
      if (this.slabs.length > 2 && y < SY.a1 - 60)
        this.chase -= cl((this.chase - y - 380) * 1.4 + 230, 130, 420) * dt;
      for (const s of this.slabs)
        if (s.s === 3 && s.y - OY - 122 > this.chase) {
          s.s = 2;
          s.vz = 0;
          this.w.decks = this.w.decks.filter((d) => d !== s.r);
          this.snd.play("crush", cl(1 - Math.abs(s.y - p.y) / 900, 0.1, 0.8));
          this.dust(s.x, s.y, 6, 26, 0.4);
        }
      if (y < SY.b0 - 60) {
        this.ph = 5;
        this.lead = 0;
        this.rest();
        this.spawn("sit", OX, OY - 9140, { st: -1, aim: Math.PI / 2 });
        this.mid(3);
      }
    } else if (this.ph === 5) {
      this.objText = this.lead < 4 ? "広場の敵を倒す" : "座者を退ける";
      if (this.lead === 0 && y < SY.b0 - 110) {
        this.lead = 1;
        (
          [
            [-230, -9270],
            [210, -9240],
            [-60, -9400],
            [250, -8950],
          ] as const
        ).forEach(([x, q], i) => dropIn(i === 1 ? "shield" : "walker", x, q, 380 + i * 60));
        this.snd.play("alert");
      } else if (this.lead === 1 && !mob) {
        this.lead = 2;
        this.wait(0.8, () => {
          const a = this.pair(OX + 60, OY - 9330, { awake: true, drop: 440 });
          a.mate.drop = 460;
          dropIn("survey", -240, -9200, 520);
          dropIn("sniper", 300, -9450, 560);
          dropIn("drone", 0, -9400, 0);
          dropIn("drone", 120, -9420, 0);
          this.lead = 3;
        });
      } else if (this.lead === 3 && !mob) {
        this.lead = 4;
        this.rest();
        this.mid(4);
        this.wait(1.8, () => {
          if (sit) {
            sit.st = 0;
            sit.t = 1;
            this.boss = sit;
          }
        });
      }
      if (sit?.dead) {
        this.ph = 6;
        this.mid(5);
        this.wait(1.2, () => this.snd.play("quake"));
      }
    } else if (this.ph === 6) {
      this.objText = "地下門へ入る";
      this.gate = Math.min(1, this.gate + dt * 0.34);
      if (this.gate < 1) {
        this.shake = Math.max(this.shake, 2);
        if (this.gate > 0.5)
          for (const b of this.w.b)
            if (b.prop === 8 && Math.abs(b.x - OX) < 20 && b.w < 300) {
              b.dead = true;
              this.w.navDirty = true;
            }
      }
      this.exit = { x: OX, y: OY + SY.b1 - 320 };
      if (Math.hypot(this.exit.x - p.x, this.exit.y - p.y) < 90)
        this.end(true, "アズマの地下門へたどり着いた");
    }
    for (const s of this.slabs) {
      if (s.s === 1) {
        s.vz -= 1500 * dt;
        s.z += s.vz * dt;
        if (s.z <= 0) {
          s.z = 0;
          s.s = 3;
          this.w.decks.push(s.r);
          this.snd.play("slab", cl(1.1 - Math.abs(s.y - p.y) / 1500, 0.2, 1));
          for (const q of [-1, 1]) this.dust(s.x + q * s.w * 0.45, s.y + 110, 4, 18, 0.4);
        }
      } else if (s.s === 2) {
        s.vz -= 420 * dt;
        s.z += s.vz * dt;
      }
    }
    this.slabs = this.slabs.filter((s) => s.z > -5200);
  }
  lead = 0;
  seenW: [number, number, number] = [0, 0, 0];
  used = { move: 0, dash: 0, hold: 0, w: [0, 0, 0] satisfies [number, number, number] };
  /** 損傷を軽くする設定 */ easy = false;
  supT = 0;
  resupply() {
    this.supT = 3;
    this.p.ammo = fullAmmo(this.spec);
  }
  end(win: boolean, reason: string) {
    if (this.result) return;
    if (win && this.p.dead) return;
    this.ended = win
      ? Math.max(3.2, Math.min(7, this.radio.reduce((s, r) => s + r.max - r.t, 0) + 0.3))
      : 2.8;
    this.result = {
      win,
      reason,
      ammo: Math.round(this.spentAmmo),
      dmg: Math.round(this.taken),
      time: this.t,
      kills: this.kills,
    };
    if (win) for (const u of this.u) if (u.team === 1 && !u.dead && u.kind !== "truck") u.stun = 9;
  }

  // ================= 演出 =================
  part(k: number, x: number, y: number, z: number, o: Partial<Part>) {
    if (this.parts.length > 1500) return;
    this.parts.push({
      k,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      t: 0,
      max: 0.5,
      len: 6,
      wid: o.len ?? 6,
      grow: 0,
      rot: 0,
      r: 1,
      g: 1,
      b: 1,
      a: 1,
      drag: 1,
      grav: 0,
      sd: Math.random(),
      ...o,
    });
  }
  flash(
    x: number,
    y: number,
    z: number,
    rad: number,
    r: number,
    g: number,
    b: number,
    max: number,
  ) {
    if (this.fl.length < 90) this.fl.push({ x, y, z, rad, r, g, b, t: 0, max });
  }
  ring(x: number, y: number, rad: number, r: number, g: number, b: number) {
    this.part(3, x, y, 8, {
      len: rad * 0.2,
      wid: rad * 0.2,
      grow: rad * 2.6,
      max: 0.38,
      r,
      g,
      b,
      a: 0.8,
      drag: 0,
    });
  }
  sparks(x: number, y: number, z: number, n: number, a: number, sp: number, red: boolean) {
    for (let i = 0; i < n; i++) {
      const q = a + (Math.random() - 0.5) * sp,
        v = 120 + Math.random() * 300;
      this.part(2, x, y, z, {
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v,
        vz: Math.random() * 120,
        grav: 420,
        max: 0.14 + Math.random() * 0.3,
        len: 7,
        wid: 1,
        rot: q,
        r: 1,
        g: red ? 0.35 : 0.8,
        b: red ? 0.2 : 0.65,
        drag: 3,
      });
    }
  }
  vol(x: number, y: number) {
    this.snd.pan = cl((x - this.p.x) / 620, -0.65, 0.65);
    return cl(1.15 - Math.hypot(x - this.p.x, y - this.p.y) / 900, 0, 1);
  }
  /** 小さな壊れ方。0 火花と破片と雪煙だけ / 1 短い火と黒煙。火の塊は出さない */
  pop2(x: number, y: number, z: number, s: number, lv: 0 | 1) {
    const v = this.vol(x, y),
      rnd = Math.random,
      th = rnd() * TAU,
      snowy = this.w.kind !== "mill" && this.w.kind !== "lift" && this.w.kind !== "belly",
      w = snowy ? 0.8 : 0.38,
      low = z < 34;
    this.snd.play("boom", v * (lv ? 0.62 : 0.34));
    this.shake = Math.min(16, this.shake + s * (lv ? 0.06 : 0.025) * v);
    this.flash(
      x,
      y,
      z,
      s * (lv ? 3.4 : 2.2),
      lv ? 0.8 : 0.45,
      lv ? 0.42 : 0.32,
      lv ? 0.2 : 0.22,
      lv ? 0.14 : 0.07,
    );
    if (lv)
      for (let i = 0; i < 2; i++) {
        const a = th + i * 2.6,
          q = s * 0.16;
        this.part(6, x + Math.cos(a) * q, y + Math.sin(a) * q, z, {
          vx: Math.cos(a) * 26,
          vy: Math.sin(a) * 26,
          vz: 26,
          drag: 2,
          len: s * 0.3,
          wid: s * 0.3,
          grow: s * 0.55,
          max: 0.34 + rnd() * 0.2,
          rot: rnd() * TAU,
          g: 0.72,
          b: 1,
          a: 0.95,
        });
      }
    for (let i = 0; i < (lv ? 3 : 1); i++) {
      const c = lv ? 0.11 + rnd() * 0.08 : 0.3,
        l = s * (lv ? 0.34 : 0.22) * (0.8 + rnd() * 0.5);
      this.part(7, x + (rnd() - 0.5) * s * 0.4, y + (rnd() - 0.5) * s * 0.4, z + 6, {
        vx: 14 + rnd() * 10,
        vy: -5,
        vz: 20 + rnd() * 22,
        drag: 0.9,
        len: l,
        wid: l,
        grow: l * (lv ? 1.1 : 0.9),
        max: (lv ? 1 : 0.6) + rnd() * 0.6,
        rot: rnd() * TAU,
        r: c,
        g: c,
        b: c * 1.04,
        a: lv ? 0.55 : 0.34,
      });
    }
    if (low)
      for (let i = 0; i < (lv ? 7 : 5); i++) {
        const a = rnd() * TAU,
          u = s * (1.8 + rnd() * 2),
          l = s * (0.13 + rnd() * 0.12) + 2;
        this.part(7, x, y, 3, {
          vx: Math.cos(a) * u,
          vy: Math.sin(a) * u,
          vz: 12 + rnd() * 26,
          drag: 3.6,
          len: l,
          wid: l,
          grow: l * 1.8,
          max: 0.4 + rnd() * 0.4,
          rot: rnd() * TAU,
          r: w,
          g: w,
          b: w * 1.03,
          a: 0.5,
        });
      }
    for (let i = 0; i < (lv ? 8 : 5); i++) {
      const a = rnd() * TAU,
        q = 60 + rnd() * 170,
        l = 1.4 + rnd() * (lv ? 4 : 2.4);
      this.part(4, x, y, z, {
        vx: Math.cos(a) * q,
        vy: Math.sin(a) * q,
        vz: 70 + rnd() * 170,
        grav: 460,
        len: l,
        wid: l * 0.6,
        rot: a,
        max: 0.6 + rnd() * 0.6,
        r: 0.15,
        g: 0.15,
        b: 0.16,
        drag: 0.6,
      });
    }
    this.sparks(x, y, z, lv ? 9 : 6, th, TAU, true);
    if (this.w.onDeck(x, y) && low)
      this.pend.push([x, y, s * (lv ? 0.95 : 0.55), s * (lv ? 0.85 : 0.5), th, lv ? 0.55 : 0.3, 0]);
  }
  /** 膝から崩れて、動かなくなった機械 */ husks: { u: Unit; t: number; a: number }[] = [];
  /** くすぶり続ける跡 */ smol: { x: number; y: number; t: number; s: number }[] = [];
  /** 爆発。白い閃光、火の塊、黒煙、残り火の順。k: tank 熱槽の火柱 / air 空中の小さな破裂 / dust 火より粉塵 */
  boom(x: number, y: number, z: number, s: number, k: "" | "tank" | "air" | "dust" | "shot" = "") {
    if (k !== "tank" && k !== "dust" && (s < 66 || k === "shot")) {
      this.pop2(x, y, z, Math.min(s, 62), k === "air" || s < 34 ? 0 : 1);
      return;
    }
    const v = this.vol(x, y),
      rnd = Math.random,
      th = rnd() * TAU,
      snowy = this.w.kind !== "mill" && this.w.kind !== "lift" && this.w.kind !== "belly",
      hot = k === "dust" ? 0.35 : 1;
    this.snd.play(s > 70 ? "big" : "boom", v * cl(s / 40, 0.4, 1));
    this.shake = Math.min(16, this.shake + s * 0.13 * v);
    this.flash(x, y, z + 10, s * 5, 0.95 * hot, 0.72 * hot, 0.5 * hot, 0.09);
    this.flash(x, y, z, s * 4.6, 1.1 * hot, 0.46 * hot, 0.16 * hot, k === "tank" ? 0.95 : 0.5);
    this.part(1, x, y, z + 6, {
      len: s * 1.25,
      wid: s * 1.25,
      max: 0.07,
      r: 1,
      g: 0.92,
      b: 0.8,
      a: 0.85 * hot,
    });
    for (let i = 0; i < 7; i++) {
      const a = th + i * 0.9 + rnd() * 0.5,
        l = s * (0.5 + rnd() * 0.9);
      this.part(2, x + Math.cos(a) * l * 0.7, y + Math.sin(a) * l * 0.7, z + 6, {
        len: l,
        wid: s * 0.05 + 1,
        rot: a,
        max: 0.05 + rnd() * 0.05,
        r: 1,
        g: 0.84,
        b: 0.6,
        a: hot,
      });
    }
    if (k === "air") {
      for (let i = 0; i < 3; i++) {
        const a = th + i * 2.1,
          q = s * 0.3;
        this.part(6, x + Math.cos(a) * q, y + Math.sin(a) * q, z, {
          vx: Math.cos(a) * 30,
          vy: Math.sin(a) * 30,
          vz: -10,
          len: s * 0.55,
          wid: s * 0.55,
          grow: s * 0.5,
          max: 0.5 + rnd() * 0.35,
          rot: rnd() * TAU,
          r: 1,
          g: 1,
          b: 0.7,
          a: 1,
        });
      }
    } else {
      const n = 4 + Math.min(7, (s * 0.07) | 0);
      for (let i = 0; i < n; i++) {
        const a = th + (i / n) * TAU + rnd() * 0.6,
          q = i ? s * (0.18 + rnd() * 0.34) : 0,
          l = s * (i ? 0.42 + rnd() * 0.3 : 0.74);
        this.part(6, x + Math.cos(a) * q, y + Math.sin(a) * q, z + rnd() * 12, {
          vx: Math.cos(a) * s * (0.5 + rnd() * 0.9),
          vy: Math.sin(a) * s * (0.5 + rnd() * 0.9),
          vz: 16 + rnd() * 34,
          drag: 2.6,
          len: l * 0.62,
          wid: l * 0.62,
          grow: l * 0.85,
          max: 0.75 + rnd() * 0.55 + s * 0.004,
          rot: rnd() * TAU,
          g: hot,
          b: 0.5 + rnd() * 0.5,
          a: 1,
        });
      }
      // 熱槽は火柱になって立ちのぼる
      if (k === "tank")
        for (let i = 0; i < 7; i++)
          this.wait(0.03 + i * 0.07, () => {
            const a = rnd() * TAU,
              l = s * (0.52 - i * 0.03);
            this.part(6, x + Math.cos(a) * 7, y + Math.sin(a) * 7, z + 8, {
              vz: 150 + i * 24,
              vx: Math.cos(a) * 12 + 14,
              vy: Math.sin(a) * 12,
              drag: 1.1,
              len: l * 0.6,
              wid: l * 0.6,
              grow: l * 0.55,
              max: 1.0 + rnd() * 0.5,
              rot: rnd() * TAU,
              g: 1,
              b: 0.8,
              a: 1,
            });
          });
      // 風下へ流れていく煙
      for (let i = 0; i < 2 + s * 0.035; i++) {
        const c = 0.09 + rnd() * 0.1,
          l = s * (0.4 + rnd() * 0.3);
        this.part(7, x + (rnd() - 0.5) * s * 0.7, y + (rnd() - 0.5) * s * 0.7, z + 14, {
          vx: 16 + rnd() * 16,
          vy: -5 - rnd() * 8,
          vz: 26 + rnd() * 34,
          drag: 0.7,
          len: l,
          wid: l,
          grow: l * 0.55,
          max: 1.7 + rnd() * 1.6,
          rot: rnd() * TAU,
          r: c,
          g: c,
          b: c * 1.04,
          a: 0.62,
        });
      }
      // 雪と粉塵が、地面を這って広がる
      const w = snowy ? 0.84 : 0.4;
      for (let i = 0; i < 9 + s * 0.09; i++) {
        const a = rnd() * TAU,
          u = s * (2.4 + rnd() * 2.2),
          l = s * (0.2 + rnd() * 0.2);
        this.part(7, x + Math.cos(a) * s * 0.35, y + Math.sin(a) * s * 0.35, 3, {
          vx: Math.cos(a) * u,
          vy: Math.sin(a) * u,
          vz: 8 + rnd() * 30,
          drag: 3.6,
          len: l,
          wid: l,
          grow: l * 1.9,
          max: 0.55 + rnd() * 0.6,
          rot: rnd() * TAU,
          r: w,
          g: w * 1.01,
          b: w * 1.03,
          a: 0.55,
        });
      }
      for (let i = 0; i < s * 0.22; i++) {
        const a = rnd() * TAU,
          q = 60 + rnd() * 210,
          l = 1.5 + rnd() * 3.5,
          em = i % 3 === 0;
        this.part(em ? 1 : 4, x, y, z, {
          vx: Math.cos(a) * q,
          vy: Math.sin(a) * q,
          vz: 90 + rnd() * 220,
          grav: 460,
          len: em ? 3.4 : l,
          wid: em ? 3.4 : l * 0.6,
          rot: a,
          max: (em ? 1.3 : 0.7) + rnd() * 0.7,
          r: em ? 1 : 0.12,
          g: em ? 0.42 : 0.12,
          b: em ? 0.12 : 0.13,
          drag: 0.6,
        });
      }
      if (s > 34 && this.w.onDeck(x, y)) this.smol.push({ x, y, t: 5 + s * 0.05, s });
      if (this.smol.length > 14) this.smol.shift();
      if (this.w.onDeck(x, y)) {
        this.pend.push([x, y, s * 1.55, s * 1.45, th, 0.8, 0]);
        for (let i = 0; i < 3 + s * 0.05; i++) {
          const a = th + rnd() * TAU,
            q = s * (0.7 + rnd() * 0.9),
            l = s * (0.12 + rnd() * 0.3);
          this.pend.push([
            x + Math.cos(a) * q,
            y + Math.sin(a) * q,
            l * 1.6,
            l * 0.5,
            a,
            0.3 + rnd() * 0.35,
            0,
          ]);
        }
      }
    }
    this.sparks(x, y, z, Math.min(26, (s * 0.4) | 0), 0, TAU, true);
  }
  pend: [number, number, number, number, number, number, number][] = [];
  dust(x: number, y: number, n: number, s: number, a = 0.5) {
    for (let i = 0; i < n; i++) {
      const q = Math.random() * TAU,
        v = Math.random() * s * 3;
      this.part(0, x, y, 3, {
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v,
        vz: 8,
        drag: 3,
        len: s,
        wid: s,
        grow: s * 1.3,
        max: 0.5 + Math.random() * 0.6,
        r: 0.8,
        g: 0.82,
        b: 0.85,
        a,
      });
    }
  }
  crush = (b: Building) => {
    if (b.dead) return;
    b.dead = true;
    b.sink = 1;
    this.dust(b.x, b.y, 3, 8, 0.4);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * TAU;
      this.part(4, b.x, b.y, 6, {
        vx: Math.cos(a) * 90,
        vy: Math.sin(a) * 90,
        vz: 90,
        grav: 420,
        len: 3,
        wid: 2,
        rot: a,
        max: 0.6,
        r: 0.2,
        g: 0.2,
        b: 0.21,
      });
    }
    this.snd.play("crush", this.vol(b.x, b.y));
  };
  /** 壁や建物を欠けさせる。床には焦げと溝が残る */
  dig(x: number, y: number, r: number, amt: number) {
    for (const b of this.w.b)
      if (this.w.solid(b) && Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.y - y) < b.d / 2 + r) {
        const was = this.w.scar.open(x, y);
        this.w.scar.stamp(x, y, r, amt, 0);
        if (b.hp < 1e7 && b.prop === 0) {
          const k = this.w.worn(b),
            lim = b === this.cell ? 0.34 : 0.44;
          b.hp = Math.min(b.hp, b.max * Math.max(0, 1 - k / lim));
          if (b.hp <= 0) {
            this.hv = [b.x - x, b.y - y];
            b.hp = 0;
            this.hitB(b, 1);
            return;
          }
        }
        if (!was && this.w.scar.open(x, y)) {
          this.chips(x, y, 40, 4, 130);
          this.dust(x, y, 2, r * 0.8, 0.4);
        }
        return;
      }
  }
  chips(x: number, y: number, z: number, n: number, v: number) {
    for (let i = 0; i < n; i++) {
      const q = Math.random() * TAU,
        s = 1.4 + Math.random() * 3.4;
      this.part(4, x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 26, z, {
        vx: Math.cos(q) * Math.random() * v,
        vy: Math.sin(q) * Math.random() * v,
        vz: 20 + Math.random() * 220,
        grav: 600,
        len: s,
        wid: s * 0.6,
        rot: q,
        max: 0.6 + Math.random() * 0.8,
        r: 0.24,
        g: 0.24,
        b: 0.25,
        drag: 0.5,
      });
    }
  }
  tank(q: { x: number; y: number; hp: number; t: number }, d: number) {
    if (q.hp <= 0) return;
    q.hp -= d;
    if (q.hp <= 0) q.t = 0.16;
  }
  tanksAt(x: number, y: number, r: number, d: number) {
    let h = false;
    for (const q of this.w.tanks)
      if (q.hp > 0 && Math.hypot(q.x - x, q.y - y) < r + 12) {
        this.tank(q, d);
        h = true;
      }
    return h;
  }
  hitB(b: Building, d: number) {
    if (b.dead) return;
    if (this.src === "bz" || this.src === "bzL") d *= 3;
    b.hp -= d;
    if (b.hp > 0) return;
    if (b.prop) {
      this.crush(b);
      return;
    }
    b.dead = true;
    this.w.navDirty = true;
    if (
      b.h > 58 &&
      !b.ruin &&
      b !== this.cell &&
      !this.cols.some((c) => c.b === b) &&
      this.w.worn(b) < 0.2
    ) {
      this.topple(b);
      return;
    }
    // 大きく削れていれば、その場で崩れ落ちる
    for (let i = 0; i < Math.min(16, 4 + (b.w * b.d) / 700); i++) {
      const X = b.x + (Math.random() - 0.5) * b.w * 1.15,
        Y = b.y + (Math.random() - 0.5) * b.d * 1.15;
      this.w.debris.push({
        x: X,
        y: Y,
        w: 10 + Math.random() * 20,
        d: 8 + Math.random() * 15,
        h: 4 + Math.random() * 9,
        yaw: Math.random() * 3,
        s: Math.random(),
        t: b.tone,
      });
      if (i % 2) this.chips(X, Y, b.h * 0.5, 3, 140);
      const a = Math.atan2(Y - b.y, X - b.x),
        l = 16 + Math.random() * 14,
        c = 0.5 + Math.random() * 0.16;
      for (const h of [4, b.h * 0.4])
        this.part(7, X, Y, h, {
          vx: Math.cos(a) * (h > 5 ? 30 : 120),
          vy: Math.sin(a) * (h > 5 ? 30 : 120),
          vz: h > 5 ? -26 : 14,
          drag: 1.8,
          len: l,
          wid: l,
          grow: 26,
          max: 1.1 + Math.random() * 1.1,
          rot: Math.random() * 6,
          r: c,
          g: c,
          b: c * 1.03,
          a: 0.7,
        });
    }
    if (this.w.debris.length > 160) this.w.debris.splice(0, this.w.debris.length - 160);
    this.snd.play("fell", this.vol(b.x, b.y) * 0.7);
    for (const q of this.w.b)
      if (q.prop === 9 && Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.y - b.y) < b.d / 2)
        q.dead = true;
    const v = this.vol(b.x, b.y);
    this.snd.play("big", v * 0.8);
    this.shake = Math.min(14, this.shake + 7 * v);
    const n = Math.min(26, ((b.w * b.d) / 420) | 0) + 6;
    for (let i = 0; i < n; i++) {
      const c = 0.4 + Math.random() * 0.25;
      this.part(
        0,
        b.x + (Math.random() - 0.5) * b.w,
        b.y + (Math.random() - 0.5) * b.d,
        Math.random() * b.h * 0.5,
        {
          vx: (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.5) * 90,
          vz: 10,
          drag: 1.6,
          len: 26,
          wid: 26,
          grow: 26,
          max: 1.3 + Math.random() * 1.6,
          r: c,
          g: c,
          b: c * 1.03,
          a: 0.7,
        },
      );
    }
  }

  /** 撃たれた側と反対へ傾き、床に倒れこむ。重いものは床ごと落ちる */
  topple(b: Building) {
    const [hx, hy] = this.hv,
      hz = Math.abs(hx) * b.d > Math.abs(hy) * b.w;
    const falling = Object.assign(b, {
      top: { ax: hz ? Math.sign(hx) || 1 : 0, ay: hz ? 0 : Math.sign(hy) || -1, t: 0, hit: false },
    });
    for (const q of this.w.b)
      if (q.prop === 9 && Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.y - b.y) < b.d / 2)
        q.dead = true;
    const v = this.vol(b.x, b.y);
    this.snd.play("fell", v);
    this.shake = Math.min(12, this.shake + 4 * v);
    this.dust(b.x + (falling.top.ax * b.w) / 2, b.y + (falling.top.ay * b.d) / 2, 8, 22, 0.5);
    this.chips(b.x, b.y, b.h * 0.6, 10, 150);
    this.fallB.push(falling);
  }
  stepFall(dt: number) {
    for (const b of this.fallB) {
      const q = b.top;
      q.t += dt;
      if (!q.hit && Math.random() < dt * 30)
        this.dust(
          b.x + (Math.random() - 0.5) * b.w,
          b.y + (Math.random() - 0.5) * b.d,
          1,
          20,
          0.45,
        );
      if (q.hit || q.t < 1.35) continue;
      q.hit = true;
      const L = Math.min(b.h, 210),
        S = q.ax ? b.d : b.w,
        cx = b.x + q.ax * (b.w / 2 + L / 2),
        cy = b.y + q.ay * (b.d / 2 + L / 2),
        hw = q.ax ? L / 2 : S / 2,
        hd = q.ax ? S / 2 : L / 2,
        v = this.vol(cx, cy);
      this.snd.play("big", v);
      this.shake = Math.min(16, this.shake + 11 * v);
      for (let i = 0; i < 44; i++) {
        const x = cx + (Math.random() - 0.5) * hw * 2.3,
          y = cy + (Math.random() - 0.5) * hd * 2.3,
          c = 0.26 + Math.random() * 0.24,
          a = Math.atan2(y - cy, x - cx);
        this.part(0, x, y, 6 + Math.random() * 20, {
          vx: Math.cos(a) * 130,
          vy: Math.sin(a) * 130,
          vz: 20,
          drag: 1.7,
          len: 30 + Math.random() * 16,
          wid: 30 + Math.random() * 16,
          grow: 34,
          max: 1.6 + Math.random() * 2.2,
          r: c,
          g: c,
          b: c * 1.04,
          a: 0.95,
        });
      }
      {
        const n = Math.max(6, ((hw * hd) / 420) | 0);
        for (let i = 0; i < Math.min(22, n); i++)
          this.w.debris.push({
            x: cx + (Math.random() - 0.5) * hw * 1.8,
            y: cy + (Math.random() - 0.5) * hd * 1.8,
            w: 12 + Math.random() * 26,
            d: 9 + Math.random() * 18,
            h: 4 + Math.random() * 11,
            yaw: Math.random() * 3,
            s: Math.random(),
            t: b.tone,
          });
        if (this.w.debris.length > 160) this.w.debris.splice(0, this.w.debris.length - 160);
      }
      for (let i = 0; i < 5; i++)
        this.chips(
          cx + (Math.random() - 0.5) * hw * 2,
          cy + (Math.random() - 0.5) * hd * 2,
          20,
          4,
          220,
        );
      for (const u of this.u.slice())
        if (
          !u.dead &&
          u.kind !== "drone" &&
          u.kind !== "core" &&
          Math.abs(u.x - cx) < hw + u.r * 0.5 &&
          Math.abs(u.y - cy) < hd + u.r * 0.5
        ) {
          this.cause = "倒れた建物";
          this.hurt(u, u === this.p ? 420 : 760, 420, b.x, b.y, u === this.p ? null : this.p);
        }
      for (const o of this.w.b)
        if (
          o !== b &&
          !o.dead &&
          o.hp < 1e7 &&
          Math.abs(o.x - cx) < hw + o.w / 2 &&
          Math.abs(o.y - cy) < hd + o.d / 2
        ) {
          if (o.prop) this.crush(o);
          else {
            this.hv = [q.ax, q.ay];
            this.hitB(o, 420);
          }
        }
      this.tanksAt(cx, cy, Math.min(hw, hd), 99);
      // 床が保つかどうか。道と、任務に要る場所は抜けない
      const r: Rect = {
          x0: Math.max(cx - hw * 0.82, blockEdge(cx, false)),
          x1: Math.min(cx + hw * 0.82, blockEdge(cx, true)),
          y0: Math.max(cy - hd * 0.82, blockEdge(cy, false)),
          y1: Math.min(cy + hd * 0.82, blockEdge(cy, true)),
        },
        near = (x: number, y: number, m: number) =>
          x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m;
      if (
        this.w.kind === "shaft" ||
        b.h < 84 ||
        this.w.holes >= 7 ||
        r.x1 - r.x0 < 46 ||
        r.y1 - r.y0 < 46 ||
        near(1200, 2270, 120) ||
        this.spots.some((s) => near(s.x, s.y, 70)) ||
        this.w.vents.some((s) => near(s.x, s.y, 40)) ||
        (this.core && near(this.core.x, this.core.y, 160)) ||
        this.u.some((u) => u.kind === "gen" && near(u.x, u.y, 60)) ||
        this.w.b.some(
          (o) =>
            !o.dead &&
            o.prop !== 1 &&
            o.prop !== 2 &&
            o.x + o.w / 2 > r.x0 - 4 &&
            o.x - o.w / 2 < r.x1 + 4 &&
            o.y + o.d / 2 > r.y0 - 4 &&
            o.y - o.d / 2 < r.y1 + 4,
        )
      )
        continue;
      this.w.holes++;
      this.pit.push({ r, t: 1.05 });
      this.snd.play("crush", v);
      for (let i = 0; i < 9; i++) {
        const a = Math.random() * TAU;
        this.w.scar.line(
          cx,
          cy,
          Math.cos(a),
          Math.sin(a),
          Math.min(hw, hd) * (0.6 + Math.random() * 0.5),
          4,
          200,
          1,
        );
      }
    }
    this.fallB = this.fallB.filter((b) => b.top.t < 2.2);
    for (const q of this.pit) {
      q.t -= dt;
      const r = q.r,
        w = r.x1 - r.x0,
        h = r.y1 - r.y0;
      if (Math.random() < dt * 26)
        this.dust(r.x0 + Math.random() * w, r.y0 + Math.random() * h, 1, 12, 0.5);
      if (q.t > 0) continue;
      this.w.cutDeck(r);
      this.snd.play("fell", this.vol(r.x0 + w / 2, r.y0 + h / 2));
      this.shake = Math.min(12, this.shake + 7);
      const nx = Math.max(2, Math.round(w / 34)),
        ny = Math.max(2, Math.round(h / 34));
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          this.w.chunks.push({
            x: r.x0 + ((i + 0.5) * w) / nx,
            y: r.y0 + ((j + 0.5) * h) / ny,
            z: 0,
            vz: -Math.random() * 150,
            w: (w / nx) * 0.96,
            d: (h / ny) * 0.96,
            yaw: 0,
            sp: (Math.random() - 0.5) * 0.9,
            s: Math.random(),
          });
      for (const b of this.w.b)
        if (
          b.x + b.w * 0.3 > r.x0 &&
          b.x - b.w * 0.3 < r.x1 &&
          b.y + b.d * 0.3 > r.y0 &&
          b.y - b.d * 0.3 < r.y1
        ) {
          b.dead = true;
          b.prop = 7;
        }
      for (let i = 0; i < 12; i++) {
        const e = (Math.random() * 4) | 0,
          x = e < 2 ? r.x0 + Math.random() * w : e === 2 ? r.x0 : r.x1,
          y = e < 2 ? (e ? r.y0 : r.y1) : r.y0 + Math.random() * h;
        this.chips(x, y, 4, 2, 90);
        this.dust(x, y, 1, 26, 0.5);
      }
      this.w.debris = this.w.debris.filter(
        (k) => !(k.x > r.x0 && k.x < r.x1 && k.y > r.y0 && k.y < r.y1),
      );
      this.w.tanks = this.w.tanks.filter(
        (k) => !(k.x > r.x0 && k.x < r.x1 && k.y > r.y0 && k.y < r.y1),
      );
      for (const u of this.u)
        if (
          !u.dead &&
          u !== this.p &&
          u.kind !== "drone" &&
          !u.sp &&
          u.kind !== "whale" &&
          u.x > r.x0 &&
          u.x < r.x1 &&
          u.y > r.y0 &&
          u.y < r.y1
        ) {
          this.down.push({ u, z: 0, v: 0 });
          u.dead = true;
          if (u.mate) {
            u.mate.mate = null;
            u.mate.stun = 8;
          }
          this.kills++;
        }
    }
    this.pit = this.pit.filter((q) => q.t > 0);
    for (const d of this.down) {
      d.v += 700 * dt;
      d.z -= d.v * dt;
    }
    this.down = this.down.filter((d) => d.z > -2600);
  }
  down: { u: Unit; z: number; v: number }[] = [];

  // ================= 損傷 =================
  /** 自機の装備の癖 */
  quirk(u: Unit, d: number, imp: number): [number, number] {
    const L = this.lo,
      w = this.src,
      p = this.p,
      dist = Math.hypot(u.x - p.x, u.y - p.y) || 1;
    if (w === "rifle") {
      if (this.focus.u !== u || this.t > this.focus.t) this.focus = { u, n: 0, t: 0 };
      this.focus.n++;
      this.focus.t = this.t + 2;
      d *= 1 + Math.min(0.45, this.focus.n * 0.035);
    }
    if ((w === "mg" || w === "mgL") && u.stun > 0) d *= 1.45;
    if ((w === "sg" || w === "sgL") && dist < 105) {
      imp *= 1.6;
      if (u.poise < 1e4 && u.kind !== "sit" && u.kind !== "turret") {
        u.vx += ((u.x - p.x) / dist) * 70;
        u.vy += ((u.y - p.y) / dist) * 70;
      }
    }
    if (w === "dmr" && (!u.awake || dist > 400)) d *= 1.5;
    if (w === "pile" && u.stun > 0) d *= 1.8;
    if (w === "blade") {
      p.en = Math.min(this.spec.en, p.en + 160);
      if (p.burn) p.burn = false;
    }
    if (w === "burst") {
      if (this.focus.u !== u || this.t > this.focus.t) this.focus = { u, n: 0, t: this.t + 0.5 };
      if (++this.focus.n >= 3) {
        imp += 90;
        this.focus.n = 0;
      }
    }
    if (this.edge2 > 0) d *= 1.35;
    if (L.gen === "ro2") d *= 1 + (0.18 * p.en) / this.spec.en;
    return [d, imp];
  }
  hurt(u: Unit, d: number, imp: number, x: number, y: number, by: Unit | null) {
    if (u === this.mercy && this.mercyT < 2) return;
    if (by === this.p && u !== this.p) [d, imp] = this.quirk(u, d, imp);
    if (this.nu && by === this.p && u !== this.p && u.team === 1)
      [d, imp] = wound(this, u, d, imp, x, y);
    if (u === this.p) {
      if (this.cond.includes("elite")) {
        d *= 1.35;
        imp *= 1.2;
      }
      if (this.easy) {
        d *= 0.6;
        imp *= 0.7;
      }
      if (this.lo.body === "yoroi" && Math.abs(adiff(u.aim, Math.atan2(y - u.y, x - u.x))) < 0.9)
        d *= 0.8;
    }
    if (u.kind === "plow" && u.stun <= 0) {
      d *= 0.38;
      imp *= 0.5;
      if (by === this.p) this.tip = u.obj ? "ram" : "plow";
    }
    if (this.m.type === "duel" && u === this.boss && !this.mercy)
      d = Math.min(d, Math.max(0, u.hp - u.max * 0.12));
    if (u.dead || (this.result && u === this.p)) return;
    if (u === this.p && this.m.id === "m1" && !this.cond.length) {
      d *= 0.62;
      imp *= 0.7;
    }
    if (u === this.p && by && by !== this.p) this.killer = by.name;
    else if (u === this.p) {
      this.killer = this.cause;
      if (this.cause === "熱槽の爆発") this.tip = "tank";
    }
    if (!u.awake && this.alt?.still(u)) {
      if (this.alt.frozen.has(u)) d *= 0.22;
      else if (by === this.p && ["blade", "pile", "nata"].includes(this.src)) {
        d *= 5;
        imp *= 3;
      } else u.awake = true;
    } else if (!u.awake) {
      u.awake = true;
      for (const q of this.u)
        if (q.team === 1 && Math.hypot(q.x - u.x, q.y - u.y) < 260) q.awake = true;
    }
    if (
      !this.nu &&
      u.kind === "shield" &&
      !(by === this.p && this.src === "nata") &&
      Math.abs(adiff(u.aim, Math.atan2(y - u.y, x - u.x))) < 0.95 &&
      u.stun <= 0
    ) {
      d *= 0.18;
      imp *= 0.7;
      this.sparks(x, y, 20, 3, u.aim, 2, false);
    }
    if (u.drop > 60 || (u.st < 0 && u.kind === "sit")) return;
    if (u.kind === "sit" && u.stun <= 0 && u.guard > 0) {
      const mel = !!by?.mel;
      d *= mel ? 0.4 : 0.14;
      imp *= mel ? 0.8 : 0.4;
      this.sparks(x, y, 30, 4, Math.atan2(y - u.y, x - u.x), 1.6, false);
      if (mel) this.snd.play("clash", 0.5);
    }
    if ((u.kind === "whale" || u.kind === "gill") && by?.mel) d *= 1.5;
    if (u.kind === "gill" && !u.st) {
      d *= 0.08;
      if (by === this.p) {
        this.tip = "gill";
        this.sparks(x, y, 14, 3, Math.random() * TAU, 2, false);
      }
    }
    if (u.kind === "crowd") d = (d > 1000 ? 900 : d) * (this.easy ? 0.1 : 0.17);
    if (u.kind === "core")
      d *=
        (this.m.type === "last" ? 0.46 : 0.4) *
        (u.hp < u.max * 0.4 ? 0.6 : 1) *
        (this.easy ? 0.55 : 1);
    if (u.stun > 0) d *= 1.6;
    if (by && by.mul !== 1) {
      d *= by.mul;
      imp *= 0.55;
    }
    if (u === this.p) {
      d *= 1;
      this.taken += d;
      {
        const far = (q: Unit) => Math.hypot(q.x - this.p.x, q.y - this.p.y) > 300,
          a = Math.atan2(y - this.p.y, x - this.p.x),
          a2 = by && by !== this.p ? Math.atan2(by.y - this.p.y, by.x - this.p.x) : a,
          h = this.hits.find((k) => Math.abs(adiff(k.a, a2)) < 0.3 && k.t < 0.9);
        if (h) {
          h.t = 0;
          h.d += d;
          h.a = a2;
          if (h.d > 240 && by && by !== this.p) h.n = far(by) ? by.name : "";
        } else
          this.hits.push({
            a: a2,
            t: 0,
            d,
            n: d > 240 ? (by && by !== this.p ? (far(by) ? by.name : "") : this.cause) : "",
          });
        if (this.hits.length > 6) this.hits.shift();
      }
      this.hurtV = Math.min(1, this.hurtV + d / 500);
      this.shake = Math.min(14, this.shake + d / 60);
      this.snd.play("hurt", cl(d / 200, 0.35, 1));
      this.inp.rumble(cl(d / 500, 0.15, 1), 90 + Math.min(260, d * 0.4));
      if (this.p.hp > this.p.max * 0.3 && this.p.hp - d <= this.p.max * 0.3) {
        this.snd.play("alert");
        this.once("low", () =>
          this.say(
            "ツグミ",
            this.p.kits
              ? "損傷が大きい。修理剤、残ってるでしょう。使って。"
              : "損傷が大きい。……いったん離れて。",
          ),
        );
      }
    } else if (by === this.p) this.snd.play("hit");
    if (u.kind === "dummy") {
      this.sum += d;
      this.last5 = 4;
    }
    const b0 = u.brk;
    u.hp -= d;
    if (u === this.p && u.hp < u.max * 0.6 && u.kits) this.tip = "fix";
    u.flash = 1;
    u.stagT = 1.1;
    if (u.team === 1) {
      const k = 1 - u.hp / u.max;
      u.brk = k > 0.75 ? 2 : k > 0.45 ? 1 : 0;
      if (u.brk > b0 && u.hp > 0 && u.kind !== "drone") {
        const a = Math.atan2(u.y - y, u.x - x);
        for (let i = 0; i < 6; i++) {
          const q = a + (Math.random() - 0.5) * 1.8,
            v = 70 + Math.random() * 170,
            l = 3 + Math.random() * 6;
          this.part(4, u.x, u.y, 22, {
            vx: Math.cos(q) * v,
            vy: Math.sin(q) * v,
            vz: 90 + Math.random() * 140,
            grav: 480,
            len: l,
            wid: l * 0.55,
            rot: q,
            max: 1.4 + Math.random(),
            r: 0.3,
            g: 0.3,
            b: 0.31,
            drag: 0.5,
          });
        }
        this.sparks(u.x, u.y, 24, 9, a, 2, true);
        this.snd.play("crush", this.vol(u.x, u.y) * 0.8);
      }
    }
    if (u.sp) {
      u.dv += Math.min(60, d * 0.09);
      const l = Math.hypot(u.x - x, u.y - y) || 1;
      u.lx += ((u.x - x) / l) * Math.min(2.4, d * 0.006);
      u.ly += ((u.y - y) / l) * Math.min(2.4, d * 0.006);
    }
    if (u.stun <= 0 && u.poise < 1e8 && !(u === this.p && this.t < this.calmT)) {
      u.stag += imp;
      if (u.stag >= u.poise) {
        u.stag = 0;
        if (u === this.p) {
          this.tip = "stun";
          this.calmT = this.t + 5;
        } else if (by === this.p && u.kind !== "dummy")
          this.tip = this.nu && ["walker", "shield", "sniper"].includes(u.kind) ? "kick" : "break";
        u.stun =
          u === this.p ? (this.lo.body === "tsuchi" ? 0.5 : 1.0) : u.kind === "whale" ? 4 : 2.3;
        u.mel = null;
        this.snd.play("stun", this.vol(u.x, u.y));
        this.ring(u.x, u.y, 70, 1, 1, 1);
        this.flash(u.x, u.y, 24, 160, 1, 1, 1, 0.3);
        if (u.sp) this.stop = 0.05;
      }
    }
    if (u.hp <= 0) this.die(u, by);
  }
  die(u: Unit, by: Unit | null) {
    if (u.kind === "dummy") {
      u.hp = u.max;
      u.stun = 1.6;
      u.brk = 0;
      this.ring(u.x, u.y, 60, 1, 0.9, 0.8);
      this.snd.play("stun", 0.7);
      return;
    }
    if (u.kind === "crowd") {
      u.hp = 0;
      u.dead = true;
      return;
    }
    u.hp = 0;
    u.dead = true;
    if (u.mate) {
      u.mate.stun = 8;
      u.mate.mate = null;
      u.mate = null;
    }
    const big =
      u.kind === "plow"
        ? 90
        : u.kind === "siren"
          ? 56
          : u.kind === "gen"
            ? 95
            : u.kind === "sit"
              ? 80
              : u.kind === "whale" || u.kind === "core"
                ? 130
                : u.sp
                  ? 80
                  : u.kind === "tank" ||
                      u.kind === "truck" ||
                      u.kind === "wturret" ||
                      u.kind === "gill"
                    ? 62
                    : 36;
    if (
      (u.kind === "walker" || u.kind === "shield" || u.kind === "sniper") &&
      u.z < 5 &&
      this.w.onDeck(u.x, u.y, 8) &&
      Math.random() < 0.55
    ) {
      this.husks.push({ u, t: 0, a: (Math.random() - 0.5) * 1.2 });
      if (this.husks.length > 14) this.husks.shift();
      this.snd.play("slab", this.vol(u.x, u.y) * 0.45);
      this.sparks(u.x, u.y, 20, 8, Math.random() * TAU, 3, true);
      this.dust(u.x, u.y, 4, 9, 0.4);
    } else
      this.boom(
        u.x,
        u.y,
        u.z + 14,
        big,
        u.kind === "drone" ? "air" : u.kind === "truck" || u.kind === "gen" ? "tank" : "",
      );
    if (u.team === 1 && by === this.p) this.kills++;
    if (big > 70) {
      this.stop = 0.12;
      for (let i = 0; i < 7; i++)
        this.late.push([
          0.15 + i * 0.2,
          u.x + (Math.random() - 0.5) * u.r * 1.8,
          u.y + (Math.random() - 0.5) * u.r * 1.8,
          40 + Math.random() * 30,
        ]);
    }
    if (u.kind === "gen") {
      this.w.vents.push({ x: u.x, y: u.y, r: 90 });
      this.splash(u.x, u.y, 130, 320, 120, -1, this.p);
    }
    if (u.kind === "truck") {
      this.w.vents.push({ x: u.x, y: u.y, r: 80 });
      this.splash(u.x, u.y, 90, 260, 120, -1, this.p);
    }
    if (this.target === u) this.target = null;
  }
  calmT = 0;
  killer = "";
  cause = "";
  late: [delay: number, x: number, y: number, size: number][] = [];
  splash(x: number, y: number, rad: number, d: number, imp: number, team: number, by: Unit) {
    for (const u of this.u) {
      if (u.dead || u.team === team || (team === 1 && u.team === 1)) continue;
      const l = Math.max(0, Math.hypot(u.x - x, u.y - y) - u.r);
      if (l < rad) {
        const k = 1 - (l / rad) * 0.6;
        this.hurt(u, d * k, imp * k, x, y, by);
      }
    }
    this.tanksAt(x, y, rad * 0.7, 99);
    for (let i = 0; i < 5; i++)
      this.dig(
        x + (Math.random() - 0.5) * rad * 0.8,
        y + (Math.random() - 0.5) * rad * 0.8,
        rad * 0.42,
        255,
      );
    for (const b of this.w.b)
      if (
        !b.dead &&
        Math.abs(b.x - x) < b.w / 2 + rad * 0.6 &&
        Math.abs(b.y - y) < b.d / 2 + rad * 0.6
      ) {
        this.hv = [b.x - x, b.y - y];
        this.hitB(b, d * 1.6);
      }
  }
  inside(u: Unit, x: number, y: number, z: number, pad: number) {
    if (this.nu && u.kind === "shield" && u.stun <= 0 && plate(u, x, y, pad)) return true;
    if (u.perch && z < u.z * 0.6) return false;
    if (false as boolean) {
      const c = Math.cos(u.leg),
        s = Math.sin(u.leg),
        dx = x - u.x,
        dy = y - u.y,
        f = dx * c + dy * s,
        q = -dx * s + dy * c;
      return Math.abs(f) < 92 + pad && Math.abs(q) < 58 + pad;
    }
    return Math.hypot(u.x - x, u.y - y) < u.r + pad;
  }

  // ================= 武器 =================
  fire(u: Unit, i: WeaponIndex, a: number, tgt: Unit | null) {
    if (!u.sp) return;
    const w = u.sp.wp[i],
      pl = u === this.p;
    if (pl) this.used.w[i]++;
    u.cd[i] = w.cd * (pl ? 1 : 1.25);
    u.rec[i] = 1;
    if (w.en) {
      u.en -= w.en;
      u.enT = 0.5;
      if (u.en <= 0) {
        u.en = 0;
        u.burn = true;
      }
    }
    if (pl && w.ammo > 0) this.spentAmmo += w.cost * (w.kind === "missile" ? w.n : 1);
    if (w.kind === "melee") {
      const far = !!tgt && Math.hypot(tgt.x - u.x, tgt.y - u.y) > tgt.r + 34;
      u.mel = { t: 0, w, a, hit: new Set(), far };
      this.snd.play(fireSounds[w.vis], this.vol(u.x, u.y));
      return;
    }
    if (w.ammo > 0) u.ammo[i] -= w.kind === "missile" ? w.n : 1;
    const sd = i === 0 ? 13 : i === 1 ? -13 : 9,
      fw = i === 2 ? 26 : 30,
      z = i === 2 ? 32 : 20,
      c = Math.cos(a),
      s = Math.sin(a),
      x = u.x + c * fw - s * sd,
      y = u.y + s * fw + c * sd,
      v = this.vol(u.x, u.y),
      red = u.team === 1;
    this.snd.play(fireSounds[w.vis], v);
    if (pl) this.shake = Math.min(12, this.shake + Math.min(5, (w.dmg * w.n) / 170));
    if (w.kind === "beam") {
      this.src = pl ? w.id : "";
      this.beam(u, x, y, a, w);
      this.src = "";
      return;
    }
    if (w.kind === "missile") {
      for (let k = 0; k < w.n; k++) {
        const q = a + (k - (w.n - 1) / 2) * 0.28,
          loft = w.vis === "vt";
        this.shots.push({
          x: u.x - s * 9,
          y: u.y + c * 9,
          z: 36,
          vx: Math.cos(q) * w.speed * 0.7,
          vy: Math.sin(q) * w.speed * 0.7,
          team: u.team,
          dmg: w.dmg,
          imp: w.imp,
          life: 3.2 + k * 0.03,
          splash: w.splash,
          w: w.id,
          tgt,
          turn: 3.4 + k * 0.16,
          loft,
          own: u,
          big: 1,
          age: -k * 0.05,
        });
      }
      this.flash(x, y, z, 120, 1, 0.7, 0.5, 0.2);
      this.dust(u.x - c * 20, u.y - s * 20, 4, 9, 0.35);
      return;
    }
    // 自機と近すぎる壁の中に銃口が出ないよう、中心からの線で確かめる
    const [k] = this.w.ray(u.x, u.y, x, y);
    const ox = u.x + (x - u.x) * k * 0.95,
      oy = u.y + (y - u.y) * k * 0.95;
    const aim = tgt && pl ? Math.atan2(u.y + s * 400 - oy, u.x + c * 400 - ox) : a;
    for (let n = 0; n < w.n; n++) {
      const q =
          aim +
          (Math.random() - 0.5) *
            2 *
            w.spread *
            (pl && this.lo.legs === "futa" && w.n === 1 ? 0.35 : 1),
        sp = w.speed * (pl ? 1 : 0.62) * (w.n > 1 ? 0.85 + Math.random() * 0.3 : 1);
      this.shots.push({
        x: ox,
        y: oy,
        z,
        vx: Math.cos(q) * sp,
        vy: Math.sin(q) * sp,
        team: u.team,
        dmg: w.dmg,
        imp: w.imp,
        life: w.range / sp,
        splash: w.splash,
        w: w.id,
        tgt: null,
        turn: 0,
        loft: false,
        own: u,
        big: w.splash ? 2 : w.dmg > 50 ? 1 : 0,
        age: 0,
        ...(tgt && this.nu && tgt.z > 46 && { up: tgt }),
      });
    }
    const m = w.splash ? 26 : w.n > 1 ? 22 : 13;
    this.part(1, x, y, z, {
      len: m,
      wid: m,
      max: 0.06,
      r: 1,
      g: red ? 0.4 : 0.88,
      b: red ? 0.25 : 0.75,
    });
    this.part(2, x + c * m * 0.5, y + s * m * 0.5, z, {
      len: m,
      wid: m * 0.3,
      rot: a,
      max: 0.05,
      r: 1,
      g: red ? 0.5 : 0.9,
      b: red ? 0.3 : 0.8,
    });
    this.flash(x, y, z, m * 8, 0.9, red ? 0.35 : 0.75, red ? 0.2 : 0.6, 0.07);
    if (w.splash || w.n > 1) {
      this.dust(x, y, 4, 9, 0.3);
      u.vx -= c * 60;
      u.vy -= s * 60;
      u.dv += w.splash ? 55 : 34;
    }
  }
  beam(
    u: Unit,
    x: number,
    y: number,
    a: number,
    w: { range: number; dmg: number; imp: number; vis: string },
  ) {
    this.hv = [Math.cos(a), Math.sin(a)];
    const c = Math.cos(a),
      s = Math.sin(a),
      big = w.vis === "ray",
      red = u.team === 1,
      hitw = thru(u === this.p ? this.target?.perch : null, () =>
        this.w.ray(x, y, x + c * w.range, y + s * w.range),
      ),
      b = hitw[1],
      k = big ? 1 : hitw[0],
      L = w.range * k;
    if (big) {
      this.cuts.push({ x: x - c * 40, y: y - s * 40, dx: c, dy: s, t: 0 });
      if (this.cuts.length > 4) this.cuts.shift();
      this.w.scar.line(x - c * 30, y - s * 30, c, s, L, CUT_R - 5, 255, 0);
      this.w.scar.line(x, y, c, s, L, 5, 120, 1);
      for (const q of this.w.b)
        if (!q.dead && q.hp < 1e7)
          for (let d = 0; d < L; d += 24)
            if (Math.abs(x + c * d - q.x) < q.w / 2 && Math.abs(y + s * d - q.y) < q.d / 2) {
              this.hitB(q, w.dmg * 0.8);
              break;
            }
      for (let d = 0; d < L; d += 30) {
        this.tanksAt(x + c * d, y + s * d, 24, 99);
        if (d % 90 === 0) {
          this.dust(x + c * d, y + s * d, 2, 20, 0.4);
          this.chips(x + c * d, y + s * d, 60, 2, 150);
        }
      }
    } else if (b) {
      this.hitB(b, w.dmg);
      this.dig(x + c * (L + 5), y + s * (L + 5), 13, 200);
      for (let i = 0; i < 5; i++)
        this.part(1, x + c * L, y + s * L, 20 + Math.random() * 6, {
          vz: -20,
          vx: (Math.random() - 0.5) * 20,
          vy: 6,
          len: 7,
          wid: 7,
          grow: -6,
          max: 0.7 + Math.random() * 0.5,
          r: 1,
          g: 0.42,
          b: 0.14,
          a: 0.8,
        });
      for (let d = 0; d < L; d += 20) this.tanksAt(x + c * d, y + s * d, 3, w.dmg);
    }
    for (const q of this.u.slice()) {
      if (q.dead || q.team === u.team) continue;
      const dx = q.x - x,
        dy = q.y - y,
        f = dx * c + dy * s;
      if (f < -10 || f > L + q.r) continue;
      if (Math.abs(-dx * s + dy * c) < q.r + (big ? 14 : 5)) {
        this.hurt(q, w.dmg, w.imp, x + c * f, y + s * f, u);
        this.sparks(q.x, q.y, 20, big ? 12 : 5, a, 1.6, red);
      }
    }
    for (let d = 0; d < L; d += big ? 14 : 22)
      this.pend.push([x + c * d, y + s * d, big ? 30 : 12, big ? 26 : 9, a, big ? 0.3 : 0.1, 0]);
    const g = red ? 0.3 : 0.88,
      bl = red ? 0.16 : 1,
      r = red ? 1 : 0.8;
    this.part(2, x + (c * L) / 2, y + (s * L) / 2, 20, {
      len: L / 2,
      wid: big ? 13 : 3.6,
      rot: a,
      max: big ? 0.4 : 0.16,
      r,
      g,
      b: bl,
      drag: 0,
    });
    for (let d = 0; d < L; d += 90)
      this.flash(x + c * d, y + s * d, 20, big ? 170 : 90, r, g, bl, big ? 0.4 : 0.14);
    if (hitw[0] < 1 && !big) {
      this.sparks(x + c * L, y + s * L, 20, 8, a + 3.14, 2, red);
      this.dust(x + c * L, y + s * L, 2, 8, 0.4);
    }
  }
  shoot(
    u: Unit,
    a: number,
    sp: number,
    d: number,
    imp: number,
    o: {
      splash?: number;
      range?: number;
      big?: number;
      off?: number;
      side?: number;
      z?: number;
    } = {},
  ) {
    const c = Math.cos(a),
      s = Math.sin(a),
      f = o.off ?? 24,
      sd = o.side ?? 0;
    const x = u.x + c * f - s * sd,
      y = u.y + s * f + c * sd,
      z = o.z ?? (u.kind === "drone" ? 34 : 18);
    this.shots.push({
      x,
      y,
      z,
      vx: c * sp,
      vy: s * sp,
      team: u.team,
      dmg: d,
      imp,
      life: (o.range ?? 620) / sp,
      splash: o.splash ?? 0,
      tgt: null,
      turn: 0,
      loft: false,
      own: u,
      big: o.big ?? 0,
      age: 0,
    });
    const m = o.splash ? 22 : 9;
    this.part(1, x, y, z, { len: m, wid: m, max: 0.07, g: 0.4, b: 0.24 });
    this.flash(x, y, z, m * 8, 0.9, 0.3, 0.16, 0.07);
    u.rec[0] = 1;
  }

  // ================= 人型機の挙動(自機・敵エース共通) =================
  stepMech(u: Unit, c: Ctl, dt: number) {
    const s = u.sp;
    if (!s) throw new Error("機体の装備が未設定です");
    let mx = c.mx,
      my = c.my;
    const ml = Math.hypot(mx, my);
    u.aim = turn(u.aim, c.aim, dt * (u.stun > 0 ? 0 : 13));
    const qk = u === this.p && this.lo.legs === "yotsu" && this.still > 0.25 ? 1.3 : 1;
    for (const [i] of weaponSlots) {
      u.cd[i] = Math.max(0, u.cd[i] - dt * qk);
      u.rec[i] = Math.max(0, u.rec[i] - dt * 9);
    }
    u.dashCd -= dt;
    u.dashT -= dt;
    u.enT -= dt;
    const warm = this.w.vents.some((v) => Math.hypot(v.x - u.x, v.y - u.y) < v.r);
    const me = u === this.p;
    if (u.enT <= 0) {
      u.en = Math.min(
        s.en,
        u.en +
          s.regen *
            dt *
            (warm ? 2 : 1) *
            (u.burn ? 0.75 : 1) *
            (me && this.cond.includes("cold") ? 0.5 : 1),
      );
      if (u.burn && u.en > s.en * (me && this.lo.gen === "ro1" ? 0.28 : 0.5)) u.burn = false;
    }
    let tv = s.speed * (u.burn ? 0.8 : 1) * (me && this.alt?.kind === "quiet" ? 0.6 : 1),
      want = 0;
    if (u.stun > 0) {
      mx = my = 0;
    } else {
      if (c.dash && u.dashCd <= 0 && !u.burn && !u.mel) {
        let dx = mx,
          dy = my;
        if (ml < 0.2) {
          dx = Math.cos(u.aim);
          dy = Math.sin(u.aim);
        } else {
          dx /= ml;
          dy /= ml;
        }
        u.vx = dx * s.dash;
        u.vy = dy * s.dash;
        u.dashT = 0.17;
        u.dashCd = 0.36;
        u.en -= me && this.lo.gen === "ro3" ? 133 : 190;
        u.enT = 0.45;
        if (u.en <= 0) {
          u.en = 0;
          u.burn = true;
          if (me) this.vent();
        }
        this.snd.play("dash", this.vol(u.x, u.y));
        u.boost = 1.5;
        const a = Math.atan2(-dy, -dx);
        this.dust(u.x, u.y, 6, 10, 0.5);
        for (let i = 0; i < 7; i++)
          this.part(2, u.x - dx * 14, u.y - dy * 14, 20, {
            vx: -dx * 260,
            vy: -dy * 260,
            len: 14,
            wid: 2.4,
            rot: a + (Math.random() - 0.5) * 0.7,
            max: 0.16,
            r: 1,
            g: 0.75,
            b: 0.6,
          });
        this.flash(u.x, u.y, 20, 150, 1, 0.7, 0.55, 0.16);
      } else if (c.hold && !u.burn && ml > 0.2) {
        tv *= 1.72;
        want = 1;
        if (!(this.m.type === "cross" && this.ph === 4)) {
          u.en -= (me && this.lo.legs === "kake" ? 156 : 260) * dt;
          u.enT = 0.3;
        }
        if (u.en <= 0) {
          u.en = 0;
          u.burn = true;
          if (u === this.p) {
            this.snd.play("empty");
            this.tip = "burn";
            this.vent();
          }
        }
      }
      if (u.mel) {
        const m = u.mel;
        m.t += dt;
        const pile = m.w.vis === "pile",
          D = pile ? 0.34 : 0.3;
        if (m.t < D * 0.55 && m.far) {
          const v = pile ? 460 : 640;
          if (c.tgt && !c.tgt.dead) {
            m.a = turn(m.a, Math.atan2(c.tgt.y - u.y, c.tgt.x - u.x), dt * 9);
            if (Math.hypot(c.tgt.x - u.x, c.tgt.y - u.y) < c.tgt.r + 26) m.far = false;
          }
          u.vx = Math.cos(m.a) * v;
          u.vy = Math.sin(m.a) * v;
          u.boost = 1.2;
        } else {
          u.vx *= 0.86;
          u.vy *= 0.86;
        }
        u.aim = m.a;
        if (m.t > D * 0.3) this.slash(u, m, pile);
        if (m.t > D) u.mel = null;
      } else if (u.dashT <= 0) {
        const k = 1 - Math.exp(-dt * 8);
        u.vx += (mx * tv - u.vx) * k;
        u.vy += (my * tv - u.vy) * k;
      }
      if (!u.mel)
        for (const [i] of weaponSlots)
          if (c.fire[i] && u.cd[i] <= 0) {
            const w = s.wp[i];
            if (w.ammo > 0 && u.ammo[i] <= 0) {
              if (u === this.p) {
                this.snd.play("empty");
                u.cd[i] = 0.4;
              }
              continue;
            }
            if (w.en && u.burn) continue;
            if (w.kind === "missile" && !c.tgt && u !== this.p) continue;
            let a = c.aim;
            const g = c.tgt;
            if (g && w.kind === "gun") {
              const d = Math.hypot(g.x - u.x, g.y - u.y),
                T =
                  Math.min(0.8, d / (w.speed * (u === this.p ? 1 : 0.62))) *
                  (u === this.p ? 0.95 : 0.7);
              a = Math.atan2(g.y + g.vy * T - u.y, g.x + g.vx * T - u.x);
            }
            this.fire(u, i, a, g);
            if (u.mel) break;
          }
    }
    if (u.stun > 0) {
      u.vx *= 0.9;
      u.vy *= 0.9;
    }
    u.boost += ((want || (ml > 0.75 && u.stun <= 0 ? 0.45 : 0)) - u.boost) * Math.min(1, dt * 9);
    this.move(u, dt);
    {
      const ax = (u.vx - u.pvx) / dt,
        ay = (u.vy - u.pvy) / dt,
        l = Math.hypot(ax, ay);
      u.pvx = u.vx;
      u.pvy = u.vy;
      const k = Math.min(3.4, l * 0.0021),
        gx = l > 1 ? (-ax / l) * k : 0,
        gy = l > 1 ? (-ay / l) * k : 0,
        q = 1 - Math.exp(-dt * 11);
      u.lx += (gx - u.lx) * q;
      u.ly += (gy - u.ly) * q;
      u.dv += (-u.dip * 210 - u.dv * 17) * dt;
      u.dip = cl(u.dip + u.dv * dt, -1.2, 7.5);
      if (u.dashT > 0.13) u.dv = Math.max(u.dv, 62);
      // 踏ん張り: 速い移動から止まるとき、足が床を掻く
      const sp = Math.hypot(u.vx, u.vy),
        slow = l > 520 && ax * u.vx + ay * u.vy < 0 && sp > 90 && ml < 0.3;
      if (slow) {
        u.dv = Math.max(u.dv, 26);
        u.brk += dt;
        const d = Math.atan2(u.vy, u.vx),
          fx = Math.cos(d),
          fy = Math.sin(d);
        if (s.legs.vis !== "tank")
          for (const offset of [-8, 8]) {
            this.pend.push([u.x - fy * offset, u.y + fx * offset, 9, 2.2, d, 0, 0.5]);
            if (Math.random() < dt * 40)
              this.sparks(u.x - fy * offset, u.y + fx * offset, 2, 2, d, 0.7, false);
          }
        if (Math.random() < dt * 34)
          this.part(0, u.x + fx * 8, u.y + fy * 8, 3, {
            vx: u.vx * 0.5,
            vy: u.vy * 0.5,
            vz: 12,
            drag: 3,
            len: 8,
            wid: 8,
            grow: 24,
            max: 0.7,
            r: 0.82,
            g: 0.84,
            b: 0.87,
            a: 0.5,
          });
      }
      if (u === this.p && u.boost > 0.75 && Math.random() < dt * 26)
        this.pend.push([
          u.x - Math.cos(u.aim) * 20,
          u.y - Math.sin(u.aim) * 20,
          15,
          12,
          0,
          0.055,
          0,
        ]);
    }
    const v = Math.hypot(u.vx, u.vy);
    u.lag = turn(
      u.lag,
      v > 12 ? Math.atan2(u.vy, u.vx) + Math.PI : u.aim + Math.PI,
      dt * (v > 12 ? 7 : 3),
    );
    if (v > 12) {
      const d = Math.atan2(u.vy, u.vx),
        back = Math.abs(adiff(u.aim, d)) > 1.75 ? Math.PI : 0;
      u.leg = turn(u.leg, d + back, dt * 9);
      u.phase += v * dt * 0.052 * (back ? -1 : 1);
      u.walk += v * dt;
    } else {
      u.leg = turn(u.leg, u.aim, dt * 2);
      if (s.legs.vis !== "tank")
        u.phase += (Math.round(u.phase / Math.PI) * Math.PI - u.phase) * dt * 8;
    }
    if (u.walk > (s.legs.vis === "tank" ? 6 : 17)) {
      u.walk = 0;
      u.stepN++;
      const q = u.leg,
        sx = -Math.sin(q),
        sy = Math.cos(q);
      if (s.legs.vis === "tank")
        for (const k of [-12, 12]) this.pend.push([u.x + sx * k, u.y + sy * k, 4, 4.5, q, 0, 0.45]);
      else {
        const k = u.stepN % 2 ? 8 : -8;
        this.pend.push([u.x + sx * k, u.y + sy * k, 6, 3.4, q, 0, 0.6]);
        if (u === this.p && u.boost < 0.8) this.snd.play("step", 0.8);
      }
    }
    if (u.boost > 0.7 && Math.random() < dt * 40)
      this.part(
        0,
        u.x - Math.cos(u.leg) * 12 + (Math.random() - 0.5) * 16,
        u.y + (Math.random() - 0.5) * 16,
        3,
        {
          vx: -u.vx * 0.25,
          vy: -u.vy * 0.25,
          vz: 10,
          len: 7,
          wid: 7,
          grow: 20,
          max: 0.6,
          r: 0.8,
          g: 0.82,
          b: 0.85,
          a: 0.42,
          drag: 2,
        },
      );
  }
  /** 竪炉: 熱を吐く */
  vent() {
    if (this.lo.gen !== "ro4") return;
    const p = this.p;
    this.ring(p.x, p.y, 150, 1, 0.5, 0.25);
    this.boom(p.x, p.y, 10, 44);
    this.splash(p.x, p.y, 150, 520, 320, 0, p);
  }
  /** 自機だけの細かな癖を進める */
  habits(dt: number) {
    const p = this.p,
      L = this.lo;
    this.edge2 = Math.max(0, this.edge2 - dt);
    this.still = Math.hypot(p.vx, p.vy) < 24 ? this.still + dt : 0;
    if (this.cond.includes("nokit")) p.kits = 0;
    if (
      L.body === "hari" &&
      p.dashT > 0 &&
      this.edge2 <= 0 &&
      this.shots.some((s) => s.team === 1 && s.age > 0 && Math.hypot(s.x - p.x, s.y - p.y) < 54)
    ) {
      this.edge2 = 1.6;
      this.ring(p.x, p.y, 54, 0.8, 0.95, 1);
      this.snd.play("charge", 0.6);
    }
    const d = p.dashT > 0;
    if (this.wasDash && !d && L.legs === "saka" && !p.dead) {
      this.ring(p.x, p.y, 78, 1, 0.9, 0.8);
      this.dust(p.x, p.y, 8, 16, 0.5);
      for (const u of this.u.slice())
        if (
          !u.dead &&
          u.team === 1 &&
          u.kind !== "drone" &&
          Math.hypot(u.x - p.x, u.y - p.y) < 78 + u.r
        ) {
          this.hurt(u, 130, 110, p.x, p.y, p);
          if (u.poise < 1e4 && u.kind !== "turret") {
            const a = Math.atan2(u.y - p.y, u.x - p.x);
            u.vx += Math.cos(a) * 300;
            u.vy += Math.sin(a) * 300;
          }
        }
    }
    this.wasDash = d;
    if (L.legs === "kuta" && Math.hypot(p.vx, p.vy) > 95)
      for (const u of this.u.slice())
        if (
          !u.dead &&
          u.team === 1 &&
          u.drop < 5 &&
          ["walker", "shield", "sniper", "survey", "link"].includes(u.kind) &&
          Math.hypot(u.x - p.x, u.y - p.y) < u.r + 24 &&
          u.dashCd <= this.t
        ) {
          u.dashCd = this.t + 0.8;
          this.hurt(u, 240, 150, p.x, p.y, p);
          this.snd.play("crush", 0.8);
          const a = Math.atan2(u.y - p.y, u.x - p.x);
          u.vx += Math.cos(a) * 380;
          u.vy += Math.sin(a) * 380;
        }
  }
  slash(u: Unit, m: NonNullable<Unit["mel"]>, pile: boolean) {
    this.src = u === this.p ? m.w.id : "";
    this.slash2(u, m, pile);
    this.src = "";
  }
  slash2(u: Unit, m: NonNullable<Unit["mel"]>, pile: boolean) {
    const c = Math.cos(m.a),
      s = Math.sin(m.a),
      rg = pile ? 58 : 66;
    if (!pile) {
      const k = cl((m.t - 0.09) / 0.21, 0, 1),
        q = m.a + (k - 0.5) * 2.4;
      for (const l of [34, 50, 62])
        this.part(2, u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, 23, {
          len: 15,
          wid: 2.6,
          rot: q + 1.57,
          max: 0.13,
          r: 1,
          g: 0.78,
          b: 0.6,
          drag: 0,
        });
      this.flash(u.x + c * 40, u.y + s * 40, 20, 140, 1, 0.6, 0.4, 0.08);
    }
    for (const q of this.u.slice()) {
      if (q === u || q.dead || q.team === u.team || m.hit.has(q)) continue;
      const near =
        Math.hypot(q.x - u.x, q.y - u.y) < rg + q.r &&
        Math.abs(adiff(m.a, Math.atan2(q.y - u.y, q.x - u.x))) < (pile ? 0.7 : 1.25);
      if (near && !q.perch && q.drop < 40 && !(q.st < 0)) {
        m.hit.add(q);
        m.far = false;
        if (q.kind === "sit" && q.st === 2 && q.wd > 0.15 && q.stun <= 0) {
          q.stun = 2.4;
          q.st = 0;
          q.wd = 0;
          q.t = 1.2;
          this.stop = 0.16;
          this.shake += 9;
          this.snd.play("clash");
          this.sparks((q.x + u.x) / 2, (q.y + u.y) / 2, 34, 34, 0, TAU, false);
          this.ring((q.x + u.x) / 2, (q.y + u.y) / 2, 110, 1, 0.95, 0.9);
          continue;
        }
        const hx = u.x + c * 40,
          hy = u.y + s * 40;
        if (pile) {
          this.snd.play("pile", this.vol(u.x, u.y));
          this.ring(hx, hy, 80, 1, 0.8, 0.6);
          this.dust(hx, hy, 8, 14, 0.5);
          this.shake = Math.min(16, this.shake + 9);
        }
        this.stop = Math.max(this.stop, pile ? 0.1 : 0.05);
        this.sparks(hx, hy, 22, pile ? 22 : 12, m.a, 1.8, false);
        this.hurt(q, m.w.dmg, m.w.imp, u.x, u.y, u);
        if (q.poise < 1e4 && q.kind !== "whale" && q.kind !== "sit" && q.kind !== "turret") {
          q.vx += c * 420;
          q.vy += s * 420;
        }
        this.ring(hx, hy, 46, 1, 0.9, 0.8);
      }
    }
    if (pile) {
      if (!m.hit.has(u)) {
        m.hit.add(u);
        this.dig(u.x + c * 46, u.y + s * 46, 34, 255);
        this.w.scar.line(u.x + c * 20, u.y + s * 20, c, s, 60, 5, 120, 1);
      }
    } else {
      const q = m.a + (cl((m.t - 0.09) / 0.21, 0, 1) - 0.5) * 2.4,
        wide = m.w.vis === "nata" ? 21 : 14;
      for (const l of [34, 56]) {
        this.dig(u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, wide, 120);
        this.w.scar.stamp(u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, 3, 30, 1);
      }
    }
    this.tanksAt(u.x + c * 44, u.y + s * 44, 22, 99);
    for (const q of this.shots)
      if (
        q.team !== u.team &&
        !q.splash &&
        !q.loft &&
        q.life > 0 &&
        Math.hypot(q.x - u.x - c * 34, q.y - u.y - s * 34) < 44
      ) {
        q.life = 0;
        this.sparks(q.x, q.y, 22, 4, m.a, 2, false);
      }
    for (const q of this.u)
      if (q.kind === "link" && q.mate && q.sd > 0 && !q.dead && q.team !== u.team && q.drop < 5) {
        const e = q.mate,
          dx = e.x - q.x,
          dy = e.y - q.y,
          hx = u.x + c * 36,
          hy = u.y + s * 36,
          v = cl(((hx - q.x) * dx + (hy - q.y) * dy) / (dx * dx + dy * dy), 0.08, 0.92),
          X = q.x + dx * v,
          Yy = q.y + dy * v;
        if (Math.hypot(X - hx, Yy - hy) < 44) this.sever(q, X, Yy);
      }
    const b = this.w.at(u.x + c * 44, u.y + s * 44);
    if (b && m.t < 0.2) this.hv = [c, s];
    if (b && m.t < 0.2) this.hitB(b, m.w.dmg * 0.25);
  }
  sever(q: Unit, x: number, y: number) {
    const e = q.mate;
    if (!e) return;
    q.mate = e.mate = null;
    q.stun = e.stun = 5;
    this.snd.play("cutwire");
    this.stop = 0.08;
    const a = Math.atan2(e.y - q.y, e.x - q.x);
    this.sparks(x, y, 34, 22, a, 0.5, true);
    this.sparks(x, y, 34, 22, a + Math.PI, 0.5, true);
    this.flash(x, y, 30, 220, 1, 0.4, 0.2, 0.3);
  }
  move(u: Unit, dt: number) {
    const ox = u.x,
      oy = u.y,
      held = u.kind !== "truck" && u.kind !== "drone" && this.w.onDeck(ox, oy, 5);
    this.shift(u, dt);
    if (held && !this.w.onDeck(u.x, u.y, 5)) {
      if (this.w.onDeck(u.x, oy, 5) && !this.w.at(u.x, oy)) u.y = oy;
      else if (this.w.onDeck(ox, u.y, 5) && !this.w.at(ox, u.y)) u.x = ox;
      else {
        u.x = ox;
        u.y = oy;
      }
    }
  }
  shift(u: Unit, dt: number) {
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    if (u.sp)
      for (const o of this.u)
        if (
          !o.dead &&
          (o.kind === "truck" ||
            o.kind === "gen" ||
            o.kind === "core" ||
            o.kind === "tank" ||
            o.kind === "turret" ||
            o.kind === "siren" ||
            (o.kind === "plow" && o.st !== 2)) &&
          o !== u
        ) {
          const dx = u.x - o.x,
            dy = u.y - o.y,
            l = Math.hypot(dx, dy) || 1,
            m = o.r + u.r - 2;
          if (l < m) {
            u.x = o.x + (dx / l) * m;
            u.y = o.y + (dy / l) * m;
          }
        }
    if (u.kind === "drone") {
      u.x = cl(u.x, 20, this.w.W - 20);
      u.y = cl(u.y, 20, this.w.H - 20);
      return;
    }
    if (u.kind !== "truck") this.w.push(u, this.crush);
    else
      for (const b of this.w.b)
        if (!b.dead && b.prop && b.prop !== 9 && Math.hypot(b.x - u.x, b.y - u.y) < 34)
          this.crush(b);
  }

  // ================= 自機の操作 =================
  pick(): Unit | null {
    let best: Unit | null = null,
      bs = 1e9;
    const p = this.p;
    for (const u of this.u) {
      if (u.team !== 1 || u.dead || u.drop > 60 || u.st < 0 || u === this.mercy) continue;
      const d = Math.hypot(u.x - p.x, u.y - p.y);
      if (d > 600 || this.alt?.frozen.has(u)) continue;
      let s = d;
      if (!this.los2(p, u)) s += 380;
      if (u === this.target) s -= 70;
      if (u.kind === "truck") s -= 60;
      if (u.obj && d < 420) s -= 40;
      if (s < bs) {
        bs = s;
        best = u;
      }
    }
    return best;
  }
  los2(a: Unit, b: Unit) {
    return (
      b.kind === "drone" ||
      b.kind === "wturret" ||
      b.kind === "gill" ||
      b.kind === "whale" ||
      b.kind === "survey" ||
      thru(b.perch, () => this.w.los(a.x, a.y, b.x, b.y))
    );
  }
  control(r: Renderer, dt: number): Ctl {
    const i = this.inp,
      p = this.p,
      B = i.buf;
    i.read();
    for (const [n, k] of weaponSlots) {
      B[k] = Math.max(0, B[k] - dt);
      if (this.used.w[n] !== this.seenW[n]) {
        this.seenW[n] = this.used.w[n];
        B[k] = 0;
      }
    }
    let aim = p.aim,
      tgt: Unit | null = null;
    const rs = Math.hypot(i.rx || 0, i.ry || 0),
      auto = i.touch || (i.pad && rs < 0.3);
    if (auto) {
      this.target = tgt = this.pick();
      if (tgt) {
        aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
        this.mouseAim = [tgt.x, tgt.y];
      } else if (Math.hypot(i.mx, i.my) > 0.2) aim = Math.atan2(i.my, i.mx);
    } else if (i.pad) {
      aim = Math.atan2(i.ry, i.rx);
      let bs = 0.42;
      for (const u of this.u)
        if (u.team === 1 && !u.dead && u.drop < 60 && !(u.st < 0)) {
          const d = Math.hypot(u.x - p.x, u.y - p.y);
          if (d > 640) continue;
          const k =
            Math.abs(adiff(aim, Math.atan2(u.y - p.y, u.x - p.x))) * (1 - (1 / (1 + d / 90)) * 0.5);
          if (k < bs) {
            bs = k;
            tgt = u;
          }
        }
      this.target = tgt;
      if (tgt) aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      this.mouseAim = tgt ? [tgt.x, tgt.y] : [p.x + i.rx * 260, p.y + i.ry * 260];
    } else {
      const [x, y] = r.toWorld(i.mouse[0], i.mouse[1], 18);
      this.mouseAim = [x, y];
      aim = Math.atan2(y - p.y, x - p.x);
      let bs = 95;
      for (const u of this.u)
        if (u.team === 1 && !u.dead && u.drop < 60 && !(u.st < 0)) {
          const d = Math.hypot(u.x - x, u.y - (u.z - 0) * TILT - y) - u.r;
          if (d < bs) {
            bs = d;
            tgt = u;
          }
        }
      this.target = tgt;
    }
    const far =
      tgt &&
      !auto &&
      !i.pad &&
      Math.hypot(tgt.x - this.mouseAim[0], tgt.y - tgt.z * TILT - this.mouseAim[1]) - tgt.r > 26;
    const il =
        (i.l || B.l > 0) &&
        !(
          i.r &&
          !i.touch &&
          this.spec.wp[1].kind === "melee" &&
          !this.u.some(
            (u) => u.team === 1 && !u.dead && u.drop < 40 && Math.hypot(u.x - p.x, u.y - p.y) < 200,
          )
        ),
      ib = i.b || B.b > 0;
    let fr = i.r || B.r > 0;
    if (
      i.touch &&
      this.autoFire &&
      !(this.alt?.kind === "sneak" && this.alt.hot <= 0) &&
      tgt &&
      !fr
    ) {
      const w = this.spec.wp[0];
      fr = Math.hypot(tgt.x - p.x, tgt.y - p.y) < w.range * 0.92 && this.los2(p, tgt) && !p.burn;
    }
    const c: Ctl = {
      mx: i.mx,
      my: i.my,
      aim,
      fire: [fr, il, ib],
      dash: i.pressDash,
      hold: i.dash && p.dashT <= 0,
      tgt,
    };
    if (far) {
      const w = this.spec.wp[2];
      if (!(w.kind === "missile" && ib)) c.tgt = null;
      else if (i.r || i.l) {
        c.fire[0] = c.fire[1] = false;
      }
    }
    if (i.pressRepair) this.repair(p);
    i.pressDash = i.pressRepair = false;
    return c;
  }
  repair(u: Unit) {
    if (u.kits <= 0 || u.hp >= u.max || u.dead) return;
    u.kits--;
    u.hp = Math.min(u.max, u.hp + u.max * (u === this.p && this.lo.body === "kagami" ? 0.5 : 0.4));
    this.ring(u.x, u.y, 60, 0.8, 0.95, 1);
    this.flash(u.x, u.y, 20, 160, 0.6, 0.8, 1, 0.4);
    if (u === this.p) this.snd.play("repair");
  }

  // ================= 敵の思考 =================
  aceCtl(u: Unit, dt: number): Ctl {
    if (!u.sp) throw new Error("エース機の装備が未設定です");
    let t = this.p;
    if (u.team === 0) {
      let bd = 1e9;
      for (const q of this.u)
        if (q.team === 1 && !q.dead && q.drop < 5) {
          const l = Math.hypot(q.x - u.x, q.y - u.y);
          if (l < bd) {
            bd = l;
            t = q;
          }
        }
    }
    const dx = t.x - u.x,
      dy = t.y - u.y,
      d = Math.hypot(dx, dy),
      see = this.w.los(u.x, u.y, t.x, t.y),
      a = Math.atan2(dy, dx),
      w = u.sp.wp;
    u.t -= dt;
    u.t2 -= dt;
    if (u.t2 <= 0) {
      u.t2 = 0.8 + Math.random() * 1.3;
      if (Math.random() < 0.55) u.sd *= -1;
    }
    let best = Math.min(w[0].range * 0.62, 330);
    if (u.st) best = 40;
    let ma = a + u.sd * 1.45;
    if (!see) ma = this.w.dir(this.fP, u.x, u.y, t.x, t.y);
    else if (d > best + 50) ma = a + u.sd * 0.55;
    else if (d < best - 60) ma = a + u.sd * 2.35;
    if (u.st) ma = a;
    let dash = false;
    if (u.dashCd < -0.35 && !u.burn && u.en > 320)
      for (const s of this.shots) {
        if (s.team === u.team) continue;
        const ex = u.x - s.x,
          ey = u.y - s.y,
          l = Math.hypot(ex, ey);
        if (
          l < 150 &&
          (ex * s.vx + ey * s.vy) / (l * Math.hypot(s.vx, s.vy) + 1) > 0.94 &&
          Math.random() < (s.dmg > 200 || s.tgt ? 0.5 : 0.05)
        ) {
          dash = true;
          ma = Math.atan2(s.vy, s.vx) + u.sd * 1.57;
          break;
        }
      }
    if (!dash && u.dashCd < -1.6 && Math.random() < dt * 0.6 && u.en > 500) dash = true;
    u.st = 0;
    if (t.stun > 0.3 && d < 340 && w[1].kind === "melee" && u.cd[1] <= 0) {
      u.st = 1;
      if (d > 130 && u.dashCd < 0) {
        dash = true;
        ma = a;
      }
    }
    if (u.team === 0 && t === this.p)
      return {
        mx: d > 120 ? Math.cos(a) : 0,
        my: d > 120 ? Math.sin(a) : 0,
        aim: a,
        fire: [false, false, false],
        dash: false,
        hold: false,
        tgt: null,
      };
    if (u.hp < u.max * 0.38 && u.kits > 0 && !(u.stun > 0)) {
      this.repair(u);
      if (u.team === 1) {
        this.tip = "foefix";
        this.snd.play("repair", 0.7);
      }
    }
    const live = see && u.t <= 0 && !this.p.dead,
      burst = (this.t * 0.55 + (u.sd > 0 ? 0.3 : 0)) % 1 < 0.62;
    return {
      mx: Math.cos(ma),
      my: Math.sin(ma),
      aim: a,
      fire: [
        live && burst && d < w[0].range * 0.95,
        live &&
          (w[1].kind === "melee"
            ? d < 150 && (u.st > 0 || Math.random() < dt * 1.6)
            : d < w[1].range * 0.85),
        u.t <= 0 && d < w[2].range && Math.random() < dt * 1.1,
      ],
      dash,
      hold: !see || d > 460,
      tgt: t,
    };
  }
  stepFoe(u: Unit, dt: number) {
    if (u.kind === "player" || u.kind === "ace") return;
    const f = FOE[u.kind],
      core = this.core && !this.core.dead ? this.core : null;
    let t: Unit = this.p;
    if (u.obj && core && Math.hypot(this.p.x - u.x, this.p.y - u.y) > 170) t = core;
    if (this.p.dead && core) t = core;
    const dx = t.x - u.x,
      dy = t.y - u.y,
      d = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx);
    if (!u.awake && !this.alt?.still(u) && Math.hypot(this.p.x - u.x, this.p.y - u.y) < 520)
      u.awake = true;
    u.rec[0] = Math.max(0, u.rec[0] - dt * 7);
    u.t -= dt * (this.cond.includes("elite") && u.kind !== "siren" ? 1.4 : 1);
    u.t2 -= dt;
    if (u.kind === "truck") {
      if (u.team === 0) return;
      const w = itemAt(this.route, u.way);
      const q = Math.atan2(w[1] - u.y, w[0] - u.x);
      u.leg = u.aim = turn(u.leg, q, dt * 2.4);
      const v = f.spd * (u.hp < u.max * 0.5 ? 0.8 : 1);
      u.vx = Math.cos(q) * v;
      u.vy = Math.sin(q) * v;
      this.move(u, dt);
      u.phase += dt * 4;
      u.walk += v * dt;
      if (u.walk > 7) {
        u.walk = 0;
        for (const k of [-9, 9])
          this.pend.push([u.x - Math.sin(q) * k, u.y + Math.cos(q) * k, 4.5, 3, q, 0, 0.4]);
      }
      if (Math.hypot(w[0] - u.x, w[1] - u.y) < 8 && ++u.way >= this.route.length) {
        u.dead = true;
        this.lost++;
      }
      return;
    }
    if (u.kind === "siren") {
      if (u.t <= 0) {
        u.t = 5.5;
        this.snd.play("alert", Math.max(0.35, this.vol(u.x, u.y)));
        this.ring(u.x, u.y, 150, 1, 0.2, 0.1);
        if (this.u.filter((q) => q.kind === "drone" && !q.dead).length < 5)
          for (let i = 0; i < 2; i++) {
            const angle = Math.random() * TAU;
            this.spawn(
              "drone",
              cl(u.x + Math.cos(angle) * 240, 40, 2360),
              cl(u.y + Math.sin(angle) * 240, 40, 2360),
              { awake: true },
            );
          }
      }
      return;
    }
    if (u.kind === "plow") {
      this.grind(u, dt, d, a);
      return;
    }
    if (u.kind === "dummy") {
      u.stun = Math.max(0, u.stun);
      return;
    }
    if (u.kind === "crowd" || u.kind === "core" || u.kind === "gen") return;
    if (u.drop > 0 && u.kind !== "wturret" && u.kind !== "whale" && u.kind !== "gill") {
      u.vy2 = (u.vy2 || 0) + 900 * dt;
      u.drop -= u.vy2 * dt;
      if (u.drop <= 0) {
        u.drop = 0;
        this.snd.play("slab", this.vol(u.x, u.y) * 0.5);
        this.dust(u.x, u.y, 6, 16);
        this.shake += 2;
      }
      return;
    }
    if (u.kind === "survey" || u.kind === "link" || u.kind === "sit") {
      this.odd(u, dt);
      return;
    }
    if (u.kind === "whale" || u.kind === "gill") return;
    if (u.kind === "wturret") {
      if (
        u.drop > 0 ||
        this.u.filter(
          (o) =>
            o.kind === "wturret" &&
            !o.dead &&
            o !== u &&
            Math.hypot(o.x - this.p.x, o.y - this.p.y) < d,
        ).length > 1
      )
        return;
      u.aim = turn(u.aim, a, dt * 1.7);
      if (u.t <= 0 && d < f.rng && Math.abs(adiff(u.aim, a)) < 0.16 && !this.p.dead) {
        this.shoot(u, u.aim, 400, 96, 34, { big: 1, side: u.wd ? 8 : -8, off: 44, z: 20 });
        u.wd = u.wd ? 0 : 1;
        this.snd.play("rifle", this.vol(u.x, u.y) * 0.8);
        u.t = ++u.way % 5 ? 0.22 : 2.5 + Math.random();
      }
      return;
    }
    if (this.nu && role(this, u, dt)) return;
    if (u.stun > 0) {
      u.vx *= 0.9;
      u.vy *= 0.9;
      this.move(u, dt);
      return;
    }
    const esc = u.parent && !u.parent.dead ? u.parent : null;
    const fight = u.awake && (d < 640 || u.obj || !esc) && !(t === this.p && this.p.dead);
    const fly = u.kind === "drone",
      see = fly || (fight && this.w.los(u.x, u.y, t.x, t.y));
    let ma = 0,
      mv = 0;
    const R = f.rng + (t === core ? 40 : 0);
    if (!fight) {
      if (esc && Math.hypot(esc.x - u.x, esc.y - u.y) > 80) {
        ma = Math.atan2(esc.y + u.sd * 40 - u.y, esc.x - u.x);
        mv = 0.9;
      } else {
        u.aim += dt * 0.3 * u.sd;
      }
    } else if (!see) {
      ma = this.w.dir(t === core ? this.fC : this.fP, u.x, u.y, t.x, t.y);
      mv = 1;
    } else {
      if (u.t2 <= 0) {
        u.t2 = 1.2 + Math.random() * 1.6;
        if (Math.random() < 0.5) u.sd *= -1;
      }
      ma = d > R + 30 ? a + u.sd * 0.4 : d < R * 0.55 ? a + Math.PI - u.sd * 0.5 : a + u.sd * 1.57;
      mv = d > R + 30 ? 1 : 0.55;
      if (u.kind === "sniper" && u.st === 1) mv = 0;
      if (u.kind === "shield") {
        ma = a;
        mv = d > 70 ? 1.15 : 0;
      }
    }
    if (!f.spd) mv = 0;
    const k = 1 - Math.exp(-dt * 5);
    u.vx += (Math.cos(ma) * f.spd * mv - u.vx) * k;
    u.vy += (Math.sin(ma) * f.spd * mv - u.vy) * k;
    for (const o of this.u)
      if (o !== u && !o.dead && (o.kind === "drone") === fly && o.kind !== "wturret") {
        const ex = u.x - o.x,
          ey = u.y - o.y,
          l = Math.hypot(ex, ey),
          m = u.r + o.r;
        if (l < m && l > 0.01) {
          u.x += (ex / l) * (m - l) * 0.4;
          u.y += (ey / l) * (m - l) * 0.4;
        }
      }
    this.move(u, dt);
    const v = Math.hypot(u.vx, u.vy);
    if (v > 8) {
      u.leg = turn(u.leg, Math.atan2(u.vy, u.vx), dt * 5);
      u.phase += v * dt * 0.06;
      u.walk += v * dt;
      if (!fly && u.walk > 16) {
        u.walk = 0;
        u.stepN++;
        const q = u.leg,
          s = u.kind === "tank" ? 0 : u.stepN % 2 ? 7 : -7;
        if (s) this.pend.push([u.x - Math.sin(q) * s, u.y + Math.cos(q) * s, 5, 3, q, 0, 0.5]);
        else
          for (const g of [-14, 14])
            this.pend.push([u.x - Math.sin(q) * g, u.y + Math.cos(q) * g, 9, 4.5, q, 0, 0.4]);
      }
    }
    if (!fight || this.t < (this.m.id === "m1" ? 9 : 4)) return;
    const T =
      u.kind === "tank"
        ? 1.7
        : u.kind === "sniper" && u.t < 0.38 && u.st === 1
          ? 0.15
          : u.kind === "shield"
            ? 2.2
            : 5;
    const lead = u.kind === "sniper" ? 0 : (0.35 * d) / 400;
    const la = Math.atan2(dy + t.vy * lead, dx + t.vx * lead);
    u.aim = turn(u.aim, la, dt * T);
    const on = Math.abs(adiff(u.aim, la)) < 0.2,
      vol = this.vol(u.x, u.y);
    if (u.kind === "sniper" && u.st === 1) {
      if (!see) {
        u.st = 0;
        u.t = 1.5;
        return;
      }
      if (u.t <= 0) {
        this.beam(u, u.x + Math.cos(u.aim) * 46, u.y + Math.sin(u.aim) * 46, u.aim, {
          range: 800,
          dmg: 560,
          imp: 170,
          vis: "laser",
        });
        this.snd.play("snipe", Math.max(0.3, vol));
        u.rec[0] = 1;
        u.st = 0;
        u.t = 3 + Math.random();
      }
      return;
    }
    if (!see || u.t > 0 || d > R + 120 || !on) return;
    const spr = (Math.random() - 0.5) * 0.11;
    switch (u.kind) {
      case "drone":
        this.shoot(u, u.aim + spr, 330, 62, 16);
        this.snd.play("mg", vol * 0.7);
        u.t = ++u.way % 3 ? 0.15 : 1.8 + Math.random();
        break;
      case "walker":
        this.shoot(u, u.aim + spr, 400, 82, 26, { side: 11, off: 28 });
        this.snd.play("rifle", vol * 0.6);
        u.t = ++u.way % 4 ? 0.19 : 1.9 + Math.random();
        break;
      case "turret":
        this.shoot(u, u.aim + spr * 0.6, 430, 78, 24, { side: u.way % 2 ? 3.4 : -3.4, off: 30 });
        this.snd.play("rifle", vol * 0.6);
        u.t = ++u.way % 6 ? 0.15 : 2;
        break;
      case "shield":
        if (d > 210) return;
        for (let i = 0; i < 6; i++)
          this.shoot(u, u.aim + (Math.random() - 0.5) * 0.5, 380 + Math.random() * 90, 62, 26, {
            side: 11,
            range: 260,
          });
        this.snd.play("sg", vol * 0.8);
        u.t = 2.1;
        break;
      case "tank":
        this.shoot(u, u.aim, 350, 400, 190, {
          splash: 62,
          off: 44,
          big: 3,
          range: Math.max(120, d - 20),
        });
        this.snd.play("bz", vol);
        u.t = 3.6 + Math.random();
        break;
      case "sniper":
        if (d > 700) return;
        u.st = 1;
        u.t = 1.45;
        this.snd.play("alert", Math.max(0.4, vol));
        break;
    }
  }
  /** 砕氷車: 向きを決め、まっすぐ突っ込む。建物に当たると、自分も崩れる */
  grind(u: Unit, dt: number, d: number, a: number) {
    u.phase += Math.hypot(u.vx, u.vy) * dt * 0.02 + dt * 0.4;
    if (u.stun > 0) {
      u.st = 0;
      u.vx *= 0.9;
      u.vy *= 0.9;
      this.move(u, dt);
      u.t = Math.max(u.t, 1);
      return;
    }
    const f = FOE.plow;
    if (u.st === 2) {
      const c = Math.cos(u.leg),
        s = Math.sin(u.leg);
      u.vx = c * 560;
      u.vy = s * 560;
      this.shake = Math.max(this.shake, 3 * this.vol(u.x, u.y));
      if (Math.random() < dt * 50) this.dust(u.x - c * 34, u.y - s * 34, 2, 18, 0.5);
      const fx = u.x + c * 50,
        fy = u.y + s * 50,
        b =
          this.w.at(fx, fy, 14) ||
          this.w.at(fx - s * 34, fy + c * 34, 14) ||
          this.w.at(fx + s * 34, fy - c * 34, 14);
      if (b && b.prop === 0) {
        this.hv = [c, s];
        this.hitB(b, 4000);
        u.st = 0;
        u.t = 2.6;
        u.vx = u.vy = 0;
        u.stag = 0;
        u.stun = 3.6;
        this.shake += 8;
        this.snd.play("stun", 0.9);
        this.ring(u.x, u.y, 90, 1, 1, 1);
        this.tip = "break";
        return;
      }
      if (b) this.hitB(b, 999);
      const K = this.core;
      if (K && !K.dead && Math.hypot(K.x - fx, K.y - fy) < K.r + 26) {
        this.hurt(K, 3000, 0, fx, fy, u);
        this.boom(fx, fy, 20, 70);
        u.st = 0;
        u.t = 2.2;
        u.vx = -c * 200;
        u.vy = -s * 200;
        u.stun = 4.2;
        this.say("ツグミ", "熱源に当たった! 動けないうちに!");
        return;
      }
      const p = this.p;
      if (!p.dead && u.look <= 0) {
        const dx = p.x - u.x,
          dy = p.y - u.y,
          fw = dx * c + dy * s,
          q = -dx * s + dy * c;
        if (fw > -20 && fw < 66 && Math.abs(q) < 56 && p.dashT <= 0) {
          u.look = 1;
          this.hurt(p, 780, 340, u.x, u.y, u);
          p.vx = -s * Math.sign(q || 1) * 420 + c * 200;
          p.vy = c * Math.sign(q || 1) * 420 + s * 200;
          p.dashT = 0.14;
        }
      }
      const ox = u.x,
        oy = u.y;
      this.move(u, dt);
      if (
        u.t <= 0 ||
        Math.hypot(u.x - ox, u.y - oy) < 1.5 ||
        u.x < 60 ||
        u.y < 60 ||
        u.x > 2340 ||
        u.y > 2340
      ) {
        u.st = 0;
        u.t = 1.9;
        u.vx = u.vy = 0;
      }
      u.walk += 560 * dt;
      if (u.walk > 20) {
        u.walk = 0;
        for (const k of [-25, 25]) this.pend.push([u.x - s * k, u.y + c * k, 12, 7, u.leg, 0, 0.6]);
      }
      return;
    }
    if (u.st === 1) {
      u.vx *= 0.8;
      u.vy *= 0.8;
      if (u.obj && this.core) a = Math.atan2(this.core.y - u.y, this.core.x - u.x);
      if (u.t > 0.45) u.leg = turn(u.leg, a, dt * 2.2);
      u.aim = u.leg;
      if (u.t <= 0) {
        u.st = 2;
        u.t = 1.7;
        u.look = 0;
        this.snd.play("dash", 1.2);
      }
      return;
    }
    const G = u.obj && this.core && !this.core.dead ? this.core : this.p;
    a = Math.atan2(G.y - u.y, G.x - u.x);
    d = Math.hypot(G.x - u.x, G.y - u.y);
    const see = G !== this.p || this.w.los(u.x, u.y, G.x, G.y),
      ma = this.w.los(u.x, u.y, G.x, G.y)
        ? a
        : this.w.dir(G === this.p ? this.fP : this.fC, u.x, u.y, G.x, G.y);
    u.leg = turn(u.leg, ma, dt * 1.5);
    u.aim = u.leg;
    const v = d > 210 || !see ? f.spd * 1.5 : 20;
    u.vx = Math.cos(u.leg) * v;
    u.vy = Math.sin(u.leg) * v;
    this.move(u, dt);
    if (u.t <= 0 && see && d < 640 && Math.abs(adiff(u.leg, a)) < 0.5) {
      u.st = 1;
      u.t = 1.15;
      this.snd.play("alert", 0.8);
    }
  }
  /** 癖のある者たち */
  odd(f: Unit, dt: number) {
    const p = this.p,
      dx = p.x - f.x,
      dy = p.y - f.y,
      d = Math.hypot(dx, dy) || 1,
      a = Math.atan2(dy, dx),
      live = !p.dead && !this.fall && !this.result;
    if (f.stun > 0) {
      f.look = 0;
      f.vx *= 0.9;
      f.vy *= 0.9;
      this.move(f, dt);
      if (f.kind === "sit") f.bl += (0.9 - f.bl) * dt * 5;
      return;
    }
    f.vx *= Math.exp(-dt * 5);
    f.vy *= Math.exp(-dt * 5);
    if (f.kind === "survey") {
      if (!f.awake) return;
      const see = this.w.los(f.x, f.y, p.x, p.y);
      f.aim = turn(f.aim, a, dt * 2.4);
      const good = d < 470 && live && see;
      let ma = d < 210 ? a + Math.PI + f.sd * 0.5 : d > 330 ? a : a + f.sd * 1.57;
      if (!see) ma = this.w.dir(this.fP, f.x, f.y, p.x, p.y);
      const v = d < 210 ? 150 : 66;
      f.vx += Math.cos(ma) * v * dt * 5;
      f.vy += Math.sin(ma) * v * dt * 5;
      if (f.t < -3) {
        f.t = 0;
        f.sd *= -1;
      }
      if (good && Math.abs(adiff(f.aim, a)) < 0.3) {
        const o = f.look;
        f.look += dt / 1.9;
        if (((o * 9) | 0) !== ((f.look * 9) | 0)) this.snd.play("measure", 0.5 + f.look * 0.5);
        if (f.look >= 1) {
          f.look = -0.4;
          this.marks.push({
            x: p.x + cl(p.vx * 0.3, -110, 110),
            y: p.y + cl(p.vy * 0.3, -110, 110),
            t: 0.74,
            s: 25,
          });
          this.snd.play("alert", 0.5);
        }
      } else f.look = Math.max(Math.min(f.look, 0), f.look - dt * 1.4);
      f.phase += Math.hypot(f.vx, f.vy) * dt * 0.05;
    } else if (f.kind === "link") {
      if (!f.mate) {
        f.stun = 1;
        return;
      }
      if (!f.awake) return;
      const m = f.mate;
      m.awake = true;
      f.aim = turn(f.aim, a, dt * 3);
      if (f.sd > 0) {
        if (f.st === 0 && f.t <= 0 && d < 420) {
          f.st = m.st = 1;
          f.t = m.t = 0.75;
          this.snd.play("alert", 0.4);
        } else if (f.st === 1 && f.t <= 0) {
          f.st = m.st = 2;
          f.t = m.t = 1.2;
          f.way = m.way = 0;
          this.snd.play("laser", 0.6);
        } else if (f.st === 2 && f.t <= 0) {
          f.st = m.st = 0;
          f.t = m.t = 1.6 + Math.random() * 0.8;
        }
      }
      const s = f.sd,
        base = Math.atan2(m.y - f.y, m.x - f.x),
        cx = (f.x + m.x) / 2,
        cy = (f.y + m.y) / 2,
        to = Math.atan2(p.y - cy, p.x - cx),
        cd = Math.hypot(p.x - cx, p.y - cy),
        adv = f.st === 2 ? 300 : cd - (f.st === 0 ? 170 : 0),
        spd = f.st === 2 ? 300 : f.st === 1 ? 20 : 105,
        pa = f.st === 2 ? (s > 0 ? base : base + Math.PI) : to + 1.57,
        gx = cx + Math.cos(to) * adv - Math.cos(pa) * 125 * s,
        gy = cy + Math.sin(to) * adv - Math.sin(pa) * 125 * s,
        gd = Math.hypot(gx - f.x, gy - f.y);
      let ga = Math.atan2(gy - f.y, gx - f.x);
      if (f.st === 0 && d > 300) ga = this.w.dir(this.fP, f.x, f.y, p.x, p.y);
      if (gd > 8 && live) {
        f.vx += Math.cos(ga) * spd * dt * 5;
        f.vy += Math.sin(ga) * spd * dt * 5;
      }
      f.phase += Math.hypot(f.vx, f.vy) * dt * 0.06;
      f.look = f.st === 2 ? 1 : f.st === 1 ? 0.5 : 0;
      if (f.st === 2 && s > 0 && live && !f.way) {
        const ex = m.x - f.x,
          ey = m.y - f.y,
          u = cl((dx * ex + dy * ey) / (ex * ex + ey * ey), 0, 1);
        if (p.dashT <= 0 && Math.hypot(f.x + ex * u - p.x, f.y + ey * u - p.y) < 13) {
          f.way = 1;
          this.cause = "継ぎ手の索";
          this.hurt(p, 620, 200, f.x + ex * u - p.vx * 0.01, f.y + ey * u - p.vy * 0.01, null);
        }
      }
    } else {
      f.wd = 0;
      f.guard = 1;
      if (f.st < 0) {
        f.aim = turn(f.aim, a, dt * 0.8);
        return;
      }
      const [hx, hy] = f.home,
        near = Math.hypot(p.x - hx, p.y - hy) < 290 && live,
        rage = f.hp < f.max * 0.5;
      if (f.st === 0) {
        const hd = Math.hypot(hx - f.x, hy - f.y);
        if (near) {
          f.up = Math.min(1, f.up + dt * 1.5);
          f.aim = turn(f.aim, a, dt * 4);
          if (f.up >= 1) {
            const v = d > 120 ? (rage ? 150 : 100) : 0;
            f.vx += Math.cos(a + f.sd * 0.3) * v * dt * 5;
            f.vy += Math.sin(a + f.sd * 0.3) * v * dt * 5;
            f.bl += (0.9 - f.bl) * dt * 6;
            if (f.t <= 0 && d < 190) {
              f.st = 1;
              f.t = rage ? 0.46 : 0.6;
              this.snd.play("alert", 0.3);
            }
          }
        } else if (hd > 6) {
          f.vx += ((hx - f.x) / hd) * 90 * dt * 5;
          f.vy += ((hy - f.y) / hd) * 90 * dt * 5;
        } else f.up = Math.max(0, f.up - dt * 1.2);
      } else if (f.st === 1) {
        f.aim = turn(f.aim, a, dt * 2.6);
        f.wd = cl(1 - f.t * 1.4, 0.1, 1);
        f.bl += (-2.3 * f.sd - f.bl) * dt * 10;
        f.guard = 0;
        if (f.t <= 0) {
          f.st = 2;
          f.t = 0.3;
          f.vx = Math.cos(f.aim) * 640;
          f.vy = Math.sin(f.aim) * 640;
          this.snd.play("blade");
          f.look = 0;
        }
      } else if (f.st === 2) {
        f.wd = 1;
        f.bl += (2.2 * f.sd - f.bl) * dt * 17;
        const c = f.aim + f.bl;
        for (const l of [40, 74, 100]) {
          this.part(2, f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 30, {
            len: 16,
            wid: 2.4,
            rot: c + 1.57 * f.sd,
            max: 0.17,
            r: 1,
            g: 0.24,
            b: 0.12,
            drag: 0,
          });
          this.w.scar.stamp(f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 3, 30, 1);
          this.dig(f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 14, 120);
        }
        if (d < 118 && Math.abs(adiff(f.aim, a)) < 1.5 && !f.look && p.dashT <= 0 && !p.mel) {
          f.look = 1;
          this.cause = "座者";
          this.hurt(p, 1050, 320, f.x, f.y, null);
        }
        if (f.t <= 0) {
          if (rage && f.sd * f.bl > 0 && Math.random() < 0.55 && d < 200) {
            f.st = 1;
            f.t = 0.36;
            f.sd *= -1;
          } else {
            f.st = 3;
            f.t = rage ? 0.7 : 1.05;
          }
        }
      } else if (f.st === 3) {
        f.guard = 0;
        f.bl += (0.9 - f.bl) * dt * 3;
        if (f.t <= 0) {
          f.st = 0;
          f.t = 0.5 + Math.random() * 0.6;
          f.sd = Math.random() < 0.5 ? 1 : -1;
        }
      }
    }
    const V = Math.hypot(f.vx, f.vy),
      lim = f.kind === "sit" ? 700 : 400;
    if (V > lim) {
      f.vx *= lim / V;
      f.vy *= lim / V;
    }
    this.move(f, dt);
  }
  /** 測量士が建てる柱 */
  pillars(dt: number) {
    const p = this.p;
    for (const m of this.marks) {
      m.t -= dt;
      if (m.t > 0 || !this.w.onDeck(m.x, m.y, 4)) continue;
      const b: Building = {
        x: m.x,
        y: m.y,
        w: m.s * 2,
        d: m.s * 2,
        h: 1,
        hp: 170,
        max: 170,
        ruin: false,
        seed: Math.random() * 0.4,
        tone: 0.4,
        sink: 0,
        dead: false,
        prop: 0,
      };
      for (let y = -m.s; y <= m.s; y += 8)
        for (let x = -m.s; x <= m.s; x += 8) {
          const i = Math.floor((m.x + x) / 8),
            j = Math.floor((m.y + y) / 8),
            k = (j * this.w.scar.nx + i) * 2;
          if (k > 0 && k < this.w.scar.a.length) this.w.scar.a[k] = 0;
        }
      this.w.scar.stamp(m.x, m.y, 2, 0, 0);
      this.w.scar.lo = Math.min(this.w.scar.lo, Math.max(0, Math.floor((m.y - m.s) / 8)));
      this.w.scar.hi = Math.max(
        this.w.scar.hi,
        Math.min(this.w.scar.ny - 1, Math.floor((m.y + m.s) / 8)),
      );
      this.w.b.push(b);
      this.cols.push({ b, t: 0 });
      this.snd.play("slab", 0.8);
      this.shake += 5;
      this.dust(m.x, m.y, 7, 18);
      if (Math.abs(p.x - m.x) < m.s + 9 && Math.abs(p.y - m.y) < m.s + 9 && p.dashT <= 0) {
        this.cause = "測量士の柱";
        this.hurt(p, 520, 240, m.x, m.y, null);
      }
    }
    this.marks = this.marks.filter((m) => m.t > 0);
    for (const c of this.cols) {
      c.t += dt;
      if (!c.b.dead) {
        c.b.h = Math.min(110, c.b.h + dt * 900);
        if (c.t > 9) this.hitB(c.b, 999);
      }
    }
    this.cols = this.cols.filter((c) => !c.b.dead);
  }
  /** 最終任務の進行 */ wh: Hunt | null = null;
  jets: number[] = [];
  refar = false;
  burnt = 0;
  ren!: Renderer;
  hop: { t: number; x0: number; y0: number; x: number; y: number } | null = null;
  /** 別の場所へ移る。床も遠景も入れ替える */
  enter(w: World) {
    this.w = w;
    this.fP = w.field();
    this.fC = w.field();
    this.shots = [];
    this.parts = [];
    this.smol = [];
    this.husks = [];
    this.fires = [];
    this.folk = [];
    this.late = [];
    this.marks = [];
    this.target = null;
    const r = this.ren;
    r.setGround(w.ground, w.W, w.H, w.scar);
    r.far.n = 0;
    w.far(r);
    r.camX = w.start[0];
    r.camY = w.start[1];
    w.flow(this.p.x, this.p.y, this.fP);
  }

  // ================= 毎フレーム =================
  step(dt: number, r: Renderer) {
    this.ren = r;
    for (const h of this.hits) h.t += dt;
    if (this.hits.length) this.hits = this.hits.filter((h) => h.t < 1.9);
    this.shake *= Math.exp(-dt * 7);
    this.hurtV *= Math.exp(-dt * 3.5);
    if (this.stop > 0) {
      this.stop -= dt;
      return;
    }
    this.t += dt;
    this.ft -= dt;
    if (this.ft <= 0) {
      this.ft = 0.45;
      this.w.flow(this.p.x, this.p.y, this.fP);
      if (this.core) this.w.flow(this.core.x, this.core.y, this.fC);
    }
    this.supT = Math.max(0, this.supT - dt);
    if ((this.mateT -= dt) <= 0) {
      this.mateT = 0.8;
      mate(this);
    }
    if (
      this.t > 5 &&
      this.w.tanks.some((q) => q.hp > 0 && Math.hypot(q.x - this.p.x, q.y - this.p.y) < 170)
    )
      this.tip ||= "tank";
    this.heat = Math.max(0, this.heat - dt);
    if (
      this.u.some(
        (u) =>
          u.team === 1 &&
          !u.dead &&
          u.awake &&
          u.kind !== "dummy" &&
          Math.hypot(u.x - this.p.x, u.y - this.p.y) < 640,
      )
    )
      this.heat = 5;
    this.w.quiet = [this.p.x, this.p.y, this.heat];
    this.stepFall(dt);
    this.stepFolk(dt);
    for (const q of this.smol) {
      q.t -= dt;
      if (Math.random() < dt * 5) {
        const c = 0.1 + Math.random() * 0.06;
        this.part(
          7,
          q.x + (Math.random() - 0.5) * q.s * 0.5,
          q.y + (Math.random() - 0.5) * q.s * 0.5,
          4,
          {
            vx: 14,
            vy: -5,
            vz: 26,
            drag: 0.4,
            len: q.s * 0.1 + 2,
            wid: q.s * 0.1 + 2,
            grow: q.s * 0.16,
            max: 1.5 + Math.random(),
            rot: Math.random() * 6,
            r: c,
            g: c,
            b: c,
            a: 0.4 * Math.min(1, q.t * 0.4),
          },
        );
      }
      if (Math.random() < dt * 4)
        this.part(
          1,
          q.x + (Math.random() - 0.5) * q.s * 0.8,
          q.y + (Math.random() - 0.5) * q.s * 0.8,
          3,
          {
            vz: 20 + Math.random() * 26,
            vx: 10,
            len: 1.8,
            wid: 1.8,
            max: 0.9 + Math.random() * 0.8,
            r: 1,
            g: 0.42,
            b: 0.12,
            a: 0.9,
          },
        );
    }
    this.smol = this.smol.filter((q) => q.t > 0);
    for (const f of this.fires)
      if (Math.random() < dt * 14)
        this.part(Math.random() < 0.3 ? 0 : 1, f[0] + (Math.random() - 0.5) * 5, f[1], 7, {
          vz: 26 + Math.random() * 20,
          vx: 5,
          len: 4,
          wid: 4,
          grow: 3,
          max: 0.5 + Math.random() * 0.4,
          r: 1,
          g: 0.46,
          b: 0.16,
          a: 0.5,
        });
    const p = this.p;
    if (this.entry) {
      this.entry += dt;
      if (this.descend(dt)) {
        this.snd.boost(1);
        this.voice(dt, 0.5);
        for (const q of this.parts) {
          q.t += dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          q.vx *= 0.95;
          q.vy *= 0.95;
          q.len += q.grow * dt;
          q.wid += q.grow * dt;
        }
        this.parts = this.parts.filter((q) => q.t < q.max);
        return;
      }
    }
    if (this.hop) {
      const h = this.hop,
        k = cl((h.t += dt) / 1.15, 0, 1),
        e = k * k * (3 - 2 * k);
      p.x = h.x0 + (h.x - h.x0) * e;
      p.y = h.y0 + (h.y - h.y0) * e;
      p.z = Math.sin(k * Math.PI) * 90;
      p.vx = p.vy = 0;
      p.boost = 1 - k;
      this.snd.boost(1 - k);
      if (k >= 1) {
        this.hop = null;
        p.z = 0;
        this.safe = [p.x, p.y];
        this.dust(p.x, p.y, 10, 24);
        this.snd.play("step", 3);
      }
    } else if (!p.dead && this.fall) {
      this.snd.boost(0);
    } else if (!p.dead) {
      const c = this.control(r, dt);
      this.used.move += Math.hypot(p.vx, p.vy) * dt * (Math.hypot(c.mx, c.my) > 0.2 ? 1 : 0);
      if (c.dash) this.used.dash++;
      if (c.hold && p.boost > 0.7) this.used.hold += dt;
      if (this.result || this.wh?.st === "still") {
        c.fire = [false, false, false];
        if (this.wh?.inRing()) c.dash = c.hold = false;
      }
      if (this.alt?.kind === "quiet") {
        c.fire = [false, false, false];
        c.tgt = null;
      }
      this.stepMech(p, c, dt);
      this.snd.boost(cl(p.boost * 0.6, 0, 1));
    } else this.snd.boost(0);
    for (const u of this.u.slice()) {
      if (u.dead) continue;
      u.flash = Math.max(0, u.flash - dt * 9);
      u.stagT -= dt;
      if (u.stagT <= 0) u.stag = Math.max(0, u.stag - dt * u.poise * 0.28);
      if (u.stun > 0) {
        u.stun -= dt;
        if (Math.random() < dt * 24)
          this.sparks(
            u.x + (Math.random() - 0.5) * u.r,
            u.y + (Math.random() - 0.5) * u.r,
            26,
            2,
            Math.random() * TAU,
            2,
            false,
          );
      }
      if (u.kind === "ace") {
        if (!u.dead) this.stepMech(u, this.aceCtl(u, dt), dt);
      } else if (u.kind !== "player") this.stepFoe(u, dt);
      if (u.hp < u.max * 0.35 && u.kind !== "drone" && Math.random() < dt * 9)
        this.part(0, u.x, u.y, 28, {
          vx: 14,
          vz: 26,
          len: 6,
          wid: 6,
          grow: 16,
          max: 1.1,
          r: 0.13,
          g: 0.13,
          b: 0.14,
          a: 0.6,
        });
    }
    if (this.w.kind === "mill") this.indoor(dt);
    else if (this.w.kind === "belly") {
      const [bx, by] = this.w.drift(this.p.x, this.p.y);
      this.p.x += bx * dt;
      this.p.y += by * dt;
    }
    this.habits(dt);
    if (this.nu) rules(this, dt);
    this.pillars(dt);
    for (const q of this.w.tanks)
      if (q.t > 0 && (q.t -= dt) <= 0) {
        q.t = -2;
        this.boom(q.x, q.y, 16, 78, "tank");
        this.cause = "熱槽の爆発";
        this.splash(q.x, q.y, 104, 430, 200, -1, this.p);
      }
    for (const c of this.cuts) c.t += dt;
    for (const q of this.later) q.t -= dt;
    const due = this.later.filter((q) => q.t <= 0);
    this.later = this.later.filter((q) => q.t > 0);
    for (const q of due) q.f();
    this.placeT -= dt;
    if (
      !p.dead &&
      !this.hop &&
      !p.mel &&
      this.w.kind !== "shaft" &&
      !this.fall &&
      !this.w.onDeck(p.x, p.y, 3)
    ) {
      let k = 0;
      for (const [a, b] of [
        [8, 0],
        [-8, 0],
        [0, 8],
        [0, -8],
      ] as const)
        if (this.w.onDeck(p.x + a, p.y + b, 3)) k++;
      if (!k) {
        this.fall = 0.001;
        this.snd.play("dash", 0.6);
      }
    }
    if (
      !p.dead &&
      !this.hop &&
      (this.w.kind === "shaft" || this.fall || this.w.holes || this.t % 1 < dt)
    ) {
      if (this.fall) {
        this.fall += dt;
        p.z -= dt * this.fall * 900;
        if (this.fall > 0.9) {
          this.fall = 0;
          p.z = 0;
          p.vx = p.vy = 0;
          const g = this.slabs.filter((q) => q.s === 3).toSorted((a, b) => a.y - b.y),
            k = this.ph === 4 ? g[1] || g[0] : null;
          if (k) {
            p.x = k.x;
            p.y = k.y;
            this.chase = Math.max(this.chase, p.y - OY + 620);
          } else if (this.wh) {
            [p.x, p.y] = this.wh.nearSafe(p.x, p.y);
          } else {
            let [x, y] = this.safe;
            if (!this.w.free(x, y, 20) && this.w.kind !== "shaft")
              search: for (let q = 20; q < 900; q += 24)
                for (let i = 0; i < 20; i++) {
                  const a = (i / 20) * TAU,
                    X = x + Math.cos(a) * q,
                    Y = y + Math.sin(a) * q;
                  if (
                    X > 40 &&
                    Y > 40 &&
                    X < this.w.W - 40 &&
                    Y < this.w.H - 40 &&
                    this.w.free(X, Y, 26)
                  ) {
                    [x, y] = [X, Y];
                    break search;
                  }
                }
            p.x = x;
            p.y = y;
            this.safe = [x, y];
          }
          this.cause = "落下";
          if (!this.result && this.wh?.st !== "end") this.hurt(p, 320, 0, p.x, p.y, null);
        }
      } else if (!this.w.onDeck(p.x, p.y)) {
        this.fall = 0.001;
        this.snd.play("dash", 0.6);
      } else if (this.ph !== 4 && !(this.wh && this.wh.unsafe(p)) && this.w.onDeck(p.x, p.y, 30))
        this.safe = [p.x, p.y];
    }
    this.stepShots(dt);
    this.u = this.u.filter(
      (u) => !u.dead || u === p || u === this.core || u === this.boss || u.kind === "sit",
    );
    for (const l of this.late) l[0] -= dt;
    for (const l of this.late.filter((blast) => blast[0] <= 0)) this.boom(l[1], l[2], 24, l[3]);
    this.late = this.late.filter((l) => l[0] > 0);
    for (const q of this.parts) {
      q.t += dt;
      const k = Math.exp(-q.drag * dt);
      q.vx *= k;
      q.vy *= k;
      q.vz -= q.grav * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.z < 1) {
        q.z = 1;
        q.vz *= -0.3;
        q.vx *= 0.6;
        q.vy *= 0.6;
      }
      q.len += q.grow * dt;
      q.wid += q.grow * dt;
    }
    this.parts = this.parts.filter((q) => q.t < q.max);
    for (const l of this.fl) l.t += dt;
    this.fl = this.fl.filter((l) => l.t < l.max);
    this.voice(dt);
    if (!this.result) this.script(dt);
    else this.ended -= dt;
  }
  /** 出撃直後。上から降りて着地するまで操作を預かる */
  descend(dt: number) {
    const p = this.p,
      t = this.entry,
      D = 1.55;
    const k = cl(t / D, 0, 1);
    if (t < D) {
      p.z = 560 * (1 - k) ** 2;
      p.boost = 0.5 + k;
      if (p.z < 120 && Math.random() < dt * 70) {
        const a = Math.random() * TAU;
        this.part(0, p.x, p.y, 3, {
          vx: Math.cos(a) * 240,
          vy: Math.sin(a) * 240,
          vz: 8,
          drag: 3,
          len: 12,
          wid: 12,
          grow: 40,
          max: 0.8,
          r: 0.82,
          g: 0.84,
          b: 0.87,
          a: 0.5,
        });
      }
      return true;
    }
    p.z = 0;
    p.dv = 150;
    p.boost = 0;
    this.entry = 0;
    this.shake = 9;
    this.snd.play("slab", 0.8);
    this.snd.play("step", 3);
    this.dust(p.x, p.y, 16, 26, 0.6);
    this.ring(p.x, p.y, 90, 0.8, 0.82, 0.85);
    this.pend.push(
      [p.x, p.y, 46, 42, 0, 0.16, 0],
      [p.x - 8, p.y, 8, 6, 1.57, 0, 1],
      [p.x + 8, p.y, 8, 6, 1.57, 0, 1],
    );
    return false;
  }
  stepShots(dt: number) {
    for (const s of this.shots) {
      this.src = s.own === this.p ? s.w || "" : "";
      s.age += dt;
      if (s.age < 0) continue;
      if (s.up && !s.up.dead) {
        const D = Math.hypot(s.up.x - this.p.x, s.up.y - this.p.y) || 1,
          q = Math.hypot(s.x - this.p.x, s.y - this.p.y) / D;
        s.z = 20 + (s.up.z + 6 - 20) * Math.min(1, q * 1.75);
      }
      s.life -= dt;
      if (s.life <= 0) {
        if (s.splash) this.pop(s);
        continue;
      }
      if (s.turn) {
        const T = s.tgt && !s.tgt.dead ? s.tgt : null;
        let v = Math.hypot(s.vx, s.vy);
        v = Math.min(v + 520 * dt, 470);
        let a = Math.atan2(s.vy, s.vx);
        if (T) {
          const d = Math.hypot(T.x - s.x, T.y - s.y);
          if (s.age > 0.12)
            a = turn(a, Math.atan2(T.y - s.y, T.x - s.x), s.turn * dt * (s.age > 1.4 ? 1.4 : 1));
          const tz = s.loft && d > 120 ? 210 : d > 150 ? Math.max(74, T.z + 24) : T.z + 16;
          s.z += cl(tz - s.z, -430 * dt, 360 * dt);
        } else s.z += cl(16 - s.z, -200 * dt, 0);
        s.vx = Math.cos(a) * v;
        s.vy = Math.sin(a) * v;
        if (Math.random() < 0.75)
          this.part(0, s.x, s.y, s.z, {
            len: 3.4,
            wid: 3.4,
            grow: 9,
            max: 0.55,
            r: 0.72,
            g: 0.73,
            b: 0.75,
            a: 0.42,
          });
      }
      const n = Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 11);
      let hit = false;
      for (let i = 0; i < n && !hit; i++) {
        s.x += (s.vx * dt) / n;
        s.y += (s.vy * dt) / n;
        const b = this.w.at(s.x, s.y, s.z);
        if (b && !(b.prop && s.own.kind !== "player")) {
          this.hv = [s.vx, s.vy];
          this.hitB(b, s.dmg * (s.splash ? 1 : 0.5));
          if (!s.splash) this.dig(s.x, s.y, 6 + Math.sqrt(s.dmg) * 0.5, 40 + s.dmg * 1.3);
          hit = true;
          if (!s.splash) {
            const a = Math.atan2(-s.vy, -s.vx);
            this.sparks(s.x, s.y, s.z, 2, a, 1.6, s.team === 1);
            this.part(0, s.x, s.y, s.z, {
              len: 4,
              wid: 4,
              grow: 16,
              max: 0.5,
              r: 0.55,
              g: 0.56,
              b: 0.58,
              a: 0.5,
            });
          }
          break;
        }
        if (s.z < 60 && this.tanksAt(s.x, s.y, 2, s.own.kind === "player" ? s.dmg : s.dmg * 0.4)) {
          hit = true;
          this.sparks(s.x, s.y, 18, 3, 0, TAU, true);
          break;
        }
        for (const u of this.u) {
          if (u.dead || u.drop > 60 || u.st < 0 || u.team === s.team) continue;
          if (this.inside(u, s.x, s.y, s.z, u.kind === "drone" ? 7 : 3) && (!s.loft || s.z < 70)) {
            hit = true;
            if (!s.splash) {
              if (this.nu && u.kind === "shield") {
                const v = Math.hypot(s.vx, s.vy) || 1;
                this.hurt(u, s.dmg, s.imp, u.x - (s.vx / v) * 24, u.y - (s.vy / v) * 24, s.own);
              } else this.hurt(u, s.dmg, s.imp, s.x, s.y, s.own);
            }
            {
              const a = Math.atan2(-s.vy, -s.vx),
                z = u.z + 18;
              if (s.team === 1 || s.splash) this.sparks(s.x, s.y, z, 3, a, 1.8, s.team === 1);
              else {
                const k = Math.sqrt(s.dmg) / 8;
                this.sparks(s.x, s.y, z, (2 + k * 3) | 0, a, 1.1, false);
                this.part(1, s.x, s.y, z, {
                  len: 7 + k * 9,
                  wid: 7 + k * 9,
                  max: 0.06,
                  r: 1,
                  g: 0.86,
                  b: 0.66,
                  a: 0.9,
                });
                if (s.dmg > 150) {
                  this.ring(s.x, s.y, 26, 1, 0.85, 0.7);
                  this.sparks(s.x, s.y, z, 6, a + Math.PI, 0.4, false);
                  this.stop = Math.max(this.stop, 0.022);
                  u.vx += s.vx * 0.06;
                  u.vy += s.vy * 0.06;
                }
              }
            }
            break;
          }
        }
      }
      if (s.x < -60 || s.y < -60 || s.x > this.w.W + 60 || s.y > this.w.H + 60) s.life = 0;
      if (hit) {
        if (s.splash) this.pop(s);
        s.life = 0;
      }
    }
    this.src = "";
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  pop(s: Shot) {
    s.life = 0;
    this.boom(s.x, s.y, 16, Math.max(20, s.splash * 0.72), "shot");
    this.splash(s.x, s.y, s.splash, s.dmg, s.imp, s.team, s.own);
  }

  vz = 1;
  uv: AtlasUV | null = null;
  camera(r: Renderer, dt: number) {
    const p = this.p;
    let ax = this.mouseAim[0] - p.x,
      ay = this.mouseAim[1] - p.y;
    const l = Math.hypot(ax, ay) || 1,
      m = Math.min(l, 320) * (this.target || !(this.inp.touch || this.inp.pad) ? 0.24 : 0);
    ax = (ax / l) * m;
    ay = (ay / l) * m;
    const k = 1 - Math.exp(-dt * 6);
    const W = this.wh ? this.wh.cam() : null;
    if (!W?.at) r.camX += (p.x + ax + p.vx * 0.12 - r.camX) * k;
    if (!W?.at)
      r.camY +=
        (p.y +
          ay +
          p.vy * 0.12 -
          8 +
          (this.inp.touch && r.h > r.w ? (r.h * 0.075) / r.zoom : 0) -
          r.camY) *
        k;
    const s = this.calm ? 0 : this.shake;
    r.offX = (Math.random() - 0.5) * s;
    r.offY = (Math.random() - 0.5) * s;
    r.hurt = this.calm ? this.hurtV * 0.5 : this.hurtV;
    r.speed = this.calm ? 0 : p.dashT > 0 ? 0.8 : Math.max(0, p.boost - 0.6) * 0.5;
    if (W?.at) {
      const q = 1 - Math.exp(-dt * 1.6);
      r.camX += (W.at[0] - r.camX) * q;
      r.camY += (W.at[1] - r.camY) * q;
    }
    let z = 1,
      tl = 0.5,
      ly = 0;
    if (W) {
      z = W.z;
      tl = W.tl;
      ly = W.ly;
    }
    if (this.w.kind === "shaft") {
      const c = this.cine,
        e0 = cl(c / 1.6, 0, 1),
        e1 = cl((4.8 - c) / 1.4, 0, 1) * cl(1 - (OY + SY.edge - 150 - p.y) / 280, 0, 1),
        u = this.ph === 1 ? e0 * e0 * (3 - 2 * e0) * e1 * e1 * (3 - 2 * e1) : 0,
        v = this.ph === 3 ? cl(this.mach / 2.5, 0, 1) : 0;
      z = 1 - 0.55 * u - 0.4 * v - (this.ph === 4 ? 0.2 : 0);
      tl = 0.5 + 0.5 * u + 0.28 * v + (this.ph === 4 ? 0.14 : 0);
      ly = -520 * u - 240 * v - (this.ph === 4 ? 90 : 0);
    }
    if (this.entry) {
      const e = cl(this.entry / 1.55, 0, 1),
        h = 1 - (1 - e) ** 2;
      this.vz = 0.42 + 0.5 * h;
      r.tilt = 0.92 - 0.4 * h;
      r.camX = p.x;
      r.camY = p.y - 60 * (1 - h);
      r.zoom *= this.vz;
      return;
    }
    const q = 1 - Math.exp(-dt * 2.4);
    this.vz += (z - this.vz) * q;
    r.tilt += (tl - r.tilt) * q;
    r.camY += ly * k;
    r.zoom *= this.vz;
  }
  render(r: Renderer, dt: number) {
    for (const s of this.pend) r.stamp(s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
    this.pend.length = 0;
    r.cuts = this.cuts;
    r.beams = this.w.beams;
    this.w.render(r, this.t, dt);
    if (this.w.kind === "shaft") {
      const o = shifted(r);
      if (this.uv) paintShaft(o, this.uv);
      for (const s of this.slabs)
        if (s.s !== 3 && r.vis(s.x, s.y, 220))
          r.box(
            r.deck,
            s.x,
            s.y,
            -34 + s.z,
            s.w,
            238,
            34,
            s.s === 2 ? s.z * 0.0003 : 0,
            0,
            0.43,
            0.44,
            0.46,
            2,
            0,
            0.9,
          );
      builder(
        o,
        -1750 + Math.min(this.machT, 90) * 150,
        -1720 - this.machT * 6,
        -900,
        -0.06,
        this.t,
        1,
      );
      if (this.ph >= 4) builder(o, 420, -6900, -1500, 1.35, this.t + 40, 1.5);
      if (this.ph === 3) {
        const u = cl((this.mach - 1.2) / 5.2, 0, 1),
          e = 1 - (1 - u) ** 3;
        gantry(o, SY.a1 - 3300 + 3170 * e, this.t, null);
      } else if (this.ph === 4) gantry(o, this.gy, this.t, SLABS[this.lead] || null);
      else if (this.ph === 5 && this.gy > -13000) {
        this.gy -= dt * 300;
        gantry(o, this.gy - 700, this.t, null);
      }
      if (this.gate < 1) {
        const h = 330 * (1 - this.gate);
        o.box(
          r.mid,
          0,
          SY.b1 - 34,
          -330 * this.gate,
          250,
          56,
          330,
          0,
          0,
          0.36,
          0.36,
          0.37,
          1,
          0,
          0.22,
        );
        if (h > 40) {
          o.box(
            r.mid,
            0,
            SY.b1 - 4,
            h - 60,
            170,
            6,
            14,
            0,
            0,
            1,
            0.2,
            0.1,
            3,
            this.ph >= 6 ? 0.5 + 0.5 * Math.sin(this.t * 9) : 0.7,
          );
          o.l(0, SY.b1 + 20, 40, 150, 0.4, 0.07, 0.04);
        }
      }
      o.box(r.mid, 0, SY.wall - 170, 330, 864, 342, 82, 0, 0, 0.29, 0.29, 0.31, 1, 0, 0.5);
    }
    for (const o of this.still2)
      if (r.vis(o.x, o.y, 20)) {
        person(r, o.x, o.y, 0, o.a, 0, {
          coat: [0.66, 0.68, 0.71],
          hood: [0.72, 0.74, 0.77],
          h: o.h,
          sit: o.sit,
        });
        r.addBox(o.x, o.y, 0, 9, 8, 1.6, o.a, 0.4, 0.76, 0.78, 0.8, 3);
        r.addBox(o.x, o.y, (o.sit ? 6.2 : 8.4) * o.h, 2.4, 2.4, 1, o.a, 0.3, 0.86, 0.88, 0.9, 3);
      }
    for (const o of this.posts)
      if (r.vis(o.x, o.y, 90, 40)) {
        r.addBox(o.x, o.y, 0, 3, 3, 44, 0, 0.2, 0.16, 0.16, 0.17, 3);
        r.addBox(o.x + 5, o.y, 42, 14, 3, 2.4, 0, 0, 0.16, 0.16, 0.17, 3);
        r.addBox(
          o.x + 10,
          o.y,
          39,
          7,
          6,
          3,
          0,
          0,
          o.on ? 1 : 0.2,
          o.on ? 0.76 : 0.2,
          o.on ? 0.46 : 0.2,
          3,
          o.on * 1.1,
        );
        if (o.on) {
          r.addLight(o.x + 10, o.y + 6, 6, 150, 0.8 * o.on, 0.54 * o.on, 0.28 * o.on);
          r.addSpr(1, o.x + 10, o.y, 40, 26, 26, 0, 1, 0.74, 0.44, 0.5 * o.on);
        }
      }
    for (const v of this.valves) {
      r.addBox(v.x, v.y, 0, 30, 14, 12, 0, 0.1, 0.3, 0.3, 0.31, 0);
      r.addBox(
        v.x,
        v.y + 9,
        6,
        16,
        3,
        16,
        0,
        0,
        v.done ? 0.3 : 1,
        v.done ? 0.3 : 0.25,
        v.done ? 0.3 : 0.12,
        3,
        v.done ? 0 : 0.8,
      );
      if (!v.done) {
        r.addLight(v.x, v.y, 14, 110, 0.8, 0.3, 0.13);
        r.addSpr(3, v.x, v.y, 2, 58, 58, 0, 1, 0.7, 0.5, 0.4 + v.p * 0.5);
      }
    }
    for (const f of this.fires)
      if (r.vis(f[0], f[1], 60)) {
        r.addBox(f[0], f[1], 0, 8, 8, 7, 0.3, -0.1, 0.22, 0.16, 0.13, 3);
        r.addBox(f[0], f[1], 7, 6, 6, 0.8, 0.3, 0, 1, 0.5, 0.2, 3, 1.1);
        r.addLight(f[0], f[1], 10, 78 + 6 * Math.sin(this.t * 9 + f[0]), 0.62, 0.32, 0.13);
      }
    for (const f of this.folk)
      if (!f.gone && r.vis(f.x, f.y, 20))
        person(r, f.x, f.y, 0, f.a, f.st ? f.ph : 0, {
          coat: itemAt(COAT, f.c),
          h: f.h,
          sit: f.sit && !f.st,
          pack: f.c === 1,
          arm: f.st
            ? 0
            : f.wave && Math.hypot(this.p.x - f.x, this.p.y - f.y) < 210
              ? 1.6 + Math.sin(this.t * 9 + f.ph) * 0.7
              : 0.3,
        });
    setHusk(true);
    for (const q of this.husks) {
      q.t += dt;
      const k = cl(q.t / 0.55, 0, 1),
        e = k * k;
      if (r.vis(q.u.x, q.u.y, 40))
        foe(
          r,
          (this.nu ? "n_" : "") + q.u.kind,
          q.u.x,
          q.u.y,
          -9 * e,
          q.u.leg,
          q.u.aim + q.a * e,
          1.2,
          0,
          0,
          this.t,
          0,
        );
      if (q.t < 6 && Math.random() < dt * 5)
        this.part(7, q.u.x, q.u.y, 14, {
          vx: 12,
          vy: -4,
          vz: 22,
          len: 3,
          wid: 3,
          grow: 7,
          max: 1.3,
          rot: q.t,
          r: 0.16,
          g: 0.16,
          b: 0.17,
          a: 0.4,
        });
    }
    setHusk(false);
    for (const d of this.down)
      foe(
        r,
        (this.nu ? "n_" : "") + d.u.kind,
        d.u.x,
        d.u.y,
        d.z,
        d.u.leg + d.z * 0.001,
        d.u.aim,
        0,
        0,
        0,
        this.t,
        0,
      );
    for (const q of this.pit) {
      if (q.t <= 0) continue;
      const e = q.r,
        cx = (e.x0 + e.x1) / 2,
        cy = (e.y0 + e.y1) / 2,
        w = (e.x1 - e.x0) / 2,
        h = (e.y1 - e.y0) / 2,
        k = 0.55 + 0.4 * Math.sin(this.t * (q.t < 1.2 ? 22 : 11));
      for (const s of [-1, 1]) {
        r.addSpr(5, cx + s * w, cy, 1.5, h, 2.2, 1.571, 1, 0.16, 0.08, k);
        r.addSpr(5, cx, cy + s * h, 1.5, w, 2.2, 0, 1, 0.16, 0.08, k);
      }
      r.addLight(cx, cy, 8, w * 1.5, 0.5 * k, 0.08 * k, 0.04 * k);
    }
    if (this.mercy && !this.result)
      for (let i = 0; i < 48; i++) {
        const b = this.mercy,
          a = (i / 48) * TAU;
        r.addSpr(
          5,
          b.x + Math.cos(a) * 430,
          b.y + Math.sin(a) * 430,
          1.5,
          13,
          2.2,
          a + 1.571,
          0.9,
          0.92,
          0.95,
          0.75,
        );
      }
    if (this.flare && this.boss) {
      const b = this.boss,
        k = 1 - this.flare.t / 0.75;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        r.addSpr(
          5,
          b.x + Math.cos(a) * 128,
          b.y + Math.sin(a) * 128,
          1.5,
          11,
          1.8,
          a + 1.571,
          1,
          0.3,
          0.1,
          0.95,
        );
        r.addSpr(
          5,
          b.x + Math.cos(a) * 128 * k,
          b.y + Math.sin(a) * 128 * k,
          1.5,
          15 * k,
          3.5,
          a + 1.571,
          1,
          0.45,
          0.16,
          0.8,
        );
      }
      r.addLight(b.x, b.y, 14, 190, 1.2 * k, 0.4 * k, 0.12 * k);
    }
    for (const m of this.marks) {
      const k = 1 - m.t / 0.75,
        b = m.s;
      for (const s of [-1, 1]) {
        r.addSpr(5, m.x + s * b, m.y, 1.5, b, 1.6, 1.571, 1, 0.16, 0.08, 0.9);
        r.addSpr(5, m.x, m.y + s * b, 1.5, b, 1.6, 0, 1, 0.16, 0.08, 0.9);
      }
      r.addSpr(5, m.x, m.y + b * (1 - k * 2), 1.5, b, 5, 0, 1, 0.16, 0.08, 0.8);
      r.addLight(m.x, m.y, 6, 110, 0.7, 0.1, 0.05);
    }
    if (this.wh) {
      this.wh.draw(r);
      if (this.refar) {
        this.refar = false;
        this.w.far(r);
      }
    }
    for (const u of this.u) {
      if (u.kind === "whale" || u.kind === "wturret" || u.kind === "gill" || u.kind === "crowd")
        continue;
      if (u.dead) {
        if (u.kind === "sit") sitter(r, u.x, u.y, u.aim, 0, 0, 0.9, 0, 1, false, -4);
        else if (u.kind === "core")
          r.addBox(u.x, u.y, 0, 120, 80, 18, u.leg, 0.3, 0.09, 0.09, 0.1, 3, 0, 0.4);
        else if (u.sp) {
          r.addBox(u.x, u.y, 0, 26, 20, 9, u.leg, 0.3, 0.1, 0.1, 0.11, 3, 0, 0.2);
          r.addBox(u.x + 9, u.y - 8, 0, 14, 7, 7, u.aim, 0.2, 0.12, 0.12, 0.13, 3, 0, 0.7);
        }
        continue;
      }
      if (!r.vis(u.x, u.y, 160, 60)) continue;
      const fl = u.flash * (u === this.p ? 0.35 : 0.7);
      if (u.kind === "survey") {
        surveyor(
          r,
          u.x,
          u.y,
          u.aim,
          u.phase,
          fl,
          Math.max(0, u.look),
          u.drop - (u.stun > 0 ? 20 : 0),
        );
        if (u.look > 0.02) {
          const c = Math.cos(u.aim),
            s = Math.sin(u.aim),
            L = Math.hypot(this.p.x - u.x, this.p.y - u.y) - 13;
          for (let i = 0; i < 6; i++) {
            const k = (i + 0.5) / 6;
            r.addSpr(
              5,
              u.x + c * (13 + L * k),
              u.y + s * (13 + L * k),
              100 - 86 * k,
              L / 12,
              0.8 + u.look * 1.4,
              u.aim,
              1,
              0.16,
              0.08,
              0.35 + u.look * 0.6,
            );
          }
          r.addSpr(
            3,
            this.p.x,
            this.p.y,
            2,
            62 - u.look * 34,
            62 - u.look * 34,
            0,
            1,
            0.16,
            0.08,
            0.4 + u.look * 0.5,
          );
        }
        continue;
      }
      if (u.kind === "link") {
        linked(r, u.x, u.y, u.aim, u.phase, fl, u.look, u.stun > 0 || !u.mate, u.drop);
        if (u.mate && u.sd > 0) {
          const m = u.mate,
            L = Math.hypot(m.x - u.x, m.y - u.y),
            a = Math.atan2(m.y - u.y, m.x - u.x),
            h = u.look;
          for (let i = 0; i < 9; i++) {
            const k = (i + 0.5) / 9,
              sag = (1 - h) * Math.sin(k * Math.PI) * 24,
              wob = h > 0.8 ? (Math.random() - 0.5) * 6 : 0,
              X = u.x + (m.x - u.x) * k,
              Q = u.y + (m.y - u.y) * k + wob,
              Z = 42 - sag + u.drop;
            r.addBox(X, Q, Z, L / 9 + 1, 2, 2, a, 0, 0.2, 0.14, 0.13, 3);
            r.addSpr(
              5,
              X,
              Q,
              Z + 1,
              L / 18 + 1,
              1.2 + h * 4.5,
              a,
              1,
              0.16,
              0.08,
              0.16 + h * h * 0.95,
            );
            if (h > 0.3 && i % 2) r.addLight(X, Q, 30, 90, 0.7 * h, 0.1 * h, 0.05 * h);
          }
        }
        continue;
      }
      if (u.kind === "sit") {
        sitter(r, u.x, u.y, u.aim, fl, u.up, u.bl, u.wd, u.stun > 0 ? 1 : 0, false, 0);
        if (u.st === 1)
          for (let i = -6; i <= 6; i++) {
            const a = u.aim + i * 0.2;
            r.addSpr(
              5,
              u.x + Math.cos(a) * 112,
              u.y + Math.sin(a) * 112,
              2,
              12,
              1.4,
              a + 1.57,
              1,
              0.16,
              0.08,
              u.wd * 0.9,
            );
          }
        r.addLight(u.x, u.y, 40, 110, 0.35 * (1 + u.wd), 0.05, 0.03);
        continue;
      }
      if (u.sp) {
        const pl = u === this.p;
        r.mark = pl ? 1 : 0;
        if (this.fall > 0.9) continue;
        const crest = crestOf(u.name);
        mech(
          r,
          {
            ...(crest && { crest }),
            x: u.x,
            y: u.y,
            z: u.z,
            lag: u.lag,
            dip: u.dip,
            sx: u.lx,
            sy: u.ly,
            wear: pl ? cl(1 - u.hp / u.max, 0, 1) * 0.6 : cl(1 - u.hp / u.max, 0, 1) * 0.8,
            leg: u.leg,
            aim: u.aim,
            phase: u.phase,
            flash: fl,
            wing: pl,
            rec: u.rec,
            slash: u.mel ? cl(u.mel.t / 0.3, 0.01, 1) : 0,
            boost: cl(u.boost, 0, 1),
            tone: u.tone,
            trim: pl ? this.paint[1] : u.team === 0 ? [0.4, 0.38, 0.34] : [0.55, 0.1, 0.08],
            eye: pl || u.team === 0 ? [0.75, 0.92, 1] : [1, 0.16, 0.1],
            t: this.t,
          },
          u.sp,
        );
        r.mark = 0;
        if (u.boost > 0.2)
          for (const q of [-4.5, 4.5]) {
            const c = Math.cos(u.aim),
              s = Math.sin(u.aim),
              L = 9 + u.boost * 13 + Math.random() * 5;
            r.addSpr(
              2,
              u.x - c * (15 + L * 0.6) - s * q,
              u.y - s * (15 + L * 0.6) + c * q,
              23,
              L,
              3,
              u.aim + Math.PI,
              1,
              0.55,
              0.38,
              Math.min(1, u.boost),
            );
          }
        r.addLight(
          u.x - Math.cos(u.aim) * 14,
          u.y - Math.sin(u.aim) * 14,
          16,
          60 + u.boost * 60,
          0.5 * u.boost,
          0.28 * u.boost,
          0.2 * u.boost,
        );
        if (pl) {
          r.addLight(
            u.x + Math.cos(u.aim) * 90,
            u.y + Math.sin(u.aim) * 90,
            10,
            130,
            0.22,
            0.24,
            0.27,
          );
          r.addLight(u.x, u.y - 8, 20, 62, 0.34, 0.36, 0.4);
        }
      } else {
        setWear(cl(1 - u.hp / u.max, 0, 1));
        foe(
          r,
          (this.nu ? "n_" : "") + u.kind,
          u.x,
          u.y,
          u.z + (u.kind === "drone" ? Math.sin(this.t * 3 + u.sd) * 3 : u.drop),
          u.leg,
          u.aim,
          u.phase,
          fl,
          u.rec[0],
          this.t,
          u.st,
        );
        setWear(0);
      }
      if (u.kind === "gen") {
        r.addLight(u.x, u.y, 26, 150, 0.7, 0.2, 0.09);
        r.addSpr(1, u.x, u.y, 50, 24, 24, 0, 1, 0.4, 0.18, 0.6);
      }
      if (u.kind === "core") {
        r.addLight(u.x, u.y, 30, 190, 0.6, 0.2, 0.1);
        r.addSpr(1, u.x, u.y, 72, 30, 30, 0, 1, 0.4, 0.2, 0.8);
      } else if (u.kind === "truck") r.addLight(u.x, u.y, 20, 90, 0.7, 0.22, 0.1);
      else if (u.team === 1 && !this.alt?.frozen.has(u))
        r.addLight(
          u.x + Math.cos(u.aim) * 14,
          u.y + Math.sin(u.aim) * 14,
          u.z + 10,
          58,
          0.72,
          0.12,
          0.07,
        );
      if (u.kind === "plow") {
        r.addLight(u.x, u.y, 30, 120, 0.7, 0.3, 0.12);
        if (u.st === 1) {
          const c = Math.cos(u.leg),
            s = Math.sin(u.leg);
          for (const q of [-46, 46])
            r.addSpr(
              5,
              u.x + c * 420 - s * q,
              u.y + s * 420 + c * q,
              3,
              370,
              3,
              u.leg,
              1,
              0.14,
              0.07,
              (this.t * 12) % 1 > 0.4 ? 1 : 0.4,
            );
          for (let i = 0; i < 4; i++) {
            const k = 70 + ((this.t * 3 + i / 4) % 1) * 640;
            r.addSpr(2, u.x + c * k, u.y + s * k, 3, 34, 8, u.leg, 1, 0.2, 0.1, 0.7);
          }
        }
      }
      if (u.kind === "siren") {
        const g = 0.5 + 0.5 * Math.sin(this.t * 6);
        r.addSpr(1, u.x, u.y, 94, 40, 40, 0, 1, 0.16, 0.08, 0.4 + g * 0.6);
        r.addLight(u.x, u.y, 40, 190, 0.8 * g, 0.1 * g, 0.05 * g);
      }
      if (!this.nu && u.kind === "sniper" && u.st === 1) {
        const c = Math.cos(u.aim),
          s = Math.sin(u.aim),
          L = 800 * this.w.ray(u.x, u.y, u.x + c * 800, u.y + s * 800)[0];
        const k = u.t < 0.38 ? ((this.t * 24) % 1 > 0.5 ? 1 : 0.3) : 0.5;
        r.addSpr(2, u.x + (c * L) / 2, u.y + (s * L) / 2, 19, L / 2, 2.4, u.aim, 1, 0.14, 0.08, k);
      }
    }
    if (this.nu) omens(this, r);
    this.alt?.draw(r);
    if (this.hatsu === 1) {
      const s = itemAt(this.spots, 2);
      person(r, s.x, s.y + 4, 0, 1.57, 0, { coat: [0.42, 0.5, 0.46], h: 1.35, sit: true });
      r.addLight(s.x, s.y, 10, 60, 0.4, 0.3, 0.18);
    }
    if (this.cell && !this.cell.dead && r.vis(this.cell.x, this.cell.y, 90)) {
      const b = this.cell,
        k = 0.5 + 0.5 * Math.sin(this.t * 3);
      r.addBox(b.x, b.y + b.d / 2 + 0.5, 14, 7, 1.2, 1.4, 0, 0, 1, 0.74, 0.44, 3, k);
      r.addLight(b.x, b.y + b.d / 2 + 10, 12, 60, 0.4 * k, 0.28 * k, 0.13 * k);
    }
    for (const s of this.spots) {
      if (this.cell && s === this.spots[2]) {
        if (this.hatsu === 1) r.addSpr(3, s.x, s.y, 2, 58, 58, 0, 0.8, 0.92, 1, 0.35 + s.p * 0.5);
        continue;
      }
      if (!this.alt) foe(r, "recorder", s.x, s.y, 0, 0.4, 0, 0, 0, 0, this.t, s.done ? 1 : 0);
      if (!s.done) {
        r.addLight(s.x, s.y, 14, 100, 0.6, 0.7, 0.8);
        r.addSpr(3, s.x, s.y, 2, 58, 58, 0, 0.8, 0.92, 1, 0.35 + s.p * 0.5);
      }
    }
    if (this.exit) {
      r.addSpr(
        3,
        this.exit.x,
        this.exit.y,
        2,
        80,
        80,
        0,
        0.8,
        0.92,
        1,
        0.5 + 0.3 * Math.sin(this.t * 4),
      );
      r.addLight(this.exit.x, this.exit.y, 8, 130, 0.5, 0.6, 0.7);
    }
    const P = this.parts;
    const thin = (x: number, y: number, l: number) => {
      const d = Math.hypot(x - this.p.x, y - this.p.y - 6) - l * 0.4;
      return d > 90 ? 1 : 0.3 + (0.7 * Math.max(0, d)) / 90;
    };
    for (const q of P)
      if (q.k === 7) {
        const k = q.t / q.max;
        if (r.vis(q.x, q.y, q.len, q.z))
          r.addSpr(
            7,
            q.x,
            q.y,
            q.z,
            q.len,
            q.wid,
            q.rot + q.t * (q.sd - 0.5) * 0.5,
            q.r,
            q.g,
            q.b,
            q.a * (1 - k) * Math.min(1, k * 14) * thin(q.x, q.y, q.len),
            q.sd,
          );
      }
    for (const q of P)
      if (q.k === 0 || q.k === 4) {
        const k = q.t / q.max;
        r.addSpr(
          q.k,
          q.x,
          q.y,
          q.z,
          q.len,
          q.wid,
          q.rot + q.sd * 6 + (q.k === 0 ? q.t * 0.3 : q.t * 6),
          q.r,
          q.g,
          q.b,
          q.a * (q.k === 0 ? (1 - k) * Math.min(1, k * 9) * thin(q.x, q.y, q.len) : 1 - k * k),
          q.sd,
        );
      }
    for (const q of P)
      if (q.k === 6) {
        const k = q.t / q.max;
        r.addSpr(
          6,
          q.x,
          q.y,
          q.z,
          q.len,
          q.wid,
          q.rot + q.t * (q.sd - 0.5),
          k,
          q.g,
          q.b,
          q.a * Math.min(1, (1 - k) * 2.4),
          q.sd,
        );
        if (k < 0.45 && q.g > 0.5)
          r.addLight(q.x, q.y, q.z, q.len * 1.9, 0.55 * (1 - k * 2), 0.2 * (1 - k * 2), 0.05);
      }
    for (const q of P)
      if (q.k > 0 && q.k < 4)
        r.addSpr(
          q.k,
          q.x,
          q.y,
          q.z,
          q.len,
          q.wid,
          q.rot,
          q.r,
          q.g,
          q.b,
          q.a * (1 - q.t / q.max),
          q.sd,
        );
    for (const s of this.shots) {
      if (s.age < 0) continue;
      const a = Math.atan2(s.vy, s.vx),
        e = s.team === 1,
        L = s.turn ? 7 : e ? 7 + s.big * 2.5 : 13 + s.big * 5,
        W = s.turn ? 2.4 : e ? 3.2 + s.big * 1.1 : 1.7 + s.big * 0.9;
      r.addSpr(2, s.x, s.y, s.z, L, W, a, 1, e ? 0.17 : 0.84, e ? 0.09 : 0.66, 1);
      if (e) r.addSpr(1, s.x, s.y, s.z, W * 3.6, W * 3.6, 0, 1, 0.1, 0.05, 0.55);
      r.addLight(s.x, s.y, s.z, e ? 44 : 52, e ? 0.6 : 0.4, e ? 0.1 : 0.3, e ? 0.05 : 0.22);
    }
    for (const q of this.smol) {
      const k = Math.min(1, q.t * 0.25) * (0.7 + 0.3 * Math.sin(this.t * 7 + q.x));
      r.addLight(q.x, q.y, 6, q.s * 1.1, 0.3 * k, 0.1 * k, 0.03 * k);
    }
    for (const l of this.fl) {
      const k = 1 - l.t / l.max;
      r.addLight(l.x, l.y, l.z, l.rad, l.r * k, l.g * k, l.b * k);
    }
  }
}
