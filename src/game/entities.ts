import type { Spec, Weapon } from "../content/equipment";
import type { Building } from "../world/world";

export type GroundMark = readonly [
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
  rotation: number,
  scorch: number,
  track: number,
];

export type FoeKind = keyof typeof FOE;

export type Kind = FoeKind | "ace" | "player";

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

export interface MechControl {
  mx: number;
  my: number;
  aim: number;
  fire: [boolean, boolean, boolean];
  dash: boolean;
  hold: boolean;
  tgt: Unit | null;
}

export interface Shot {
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

export interface Part {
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

export interface Flash {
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
export interface Folk {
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

export const FOE = {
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
