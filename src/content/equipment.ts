import type { NonEmpty } from "../core/collections";
export type Slot = "body" | "legs" | "right" | "left" | "back" | "gen";
interface Body {
  id: string;
  name: string;
  desc: string;
  price: number;
  w: number;
  ap: number;
  poise: number;
  vis: number;
}
interface Legs {
  id: string;
  name: string;
  desc: string;
  price: number;
  w: number;
  ap: number;
  load: number;
  speed: number;
  dash: number;
  vis: "biped" | "hopper" | "quad" | "tank";
}
interface Gen {
  id: string;
  name: string;
  desc: string;
  price: number;
  w: number;
  en: number;
  regen: number;
}
export const fireSounds = {
  rifle: "rifle",
  mg: "mg",
  sg: "sg",
  bz: "bz",
  laser: "laser",
  dmr: "dmr",
  blade: "blade",
  pile: "dash",
  nata: "blade",
  ms: "ms",
  vt: "ms",
  hg: "bz",
  ray: "ray",
  fan: "sg",
} as const;
export interface Weapon {
  id: string;
  name: string;
  short: string;
  desc: string;
  price: number;
  w: number;
  kind: "gun" | "missile" | "beam" | "melee";
  dmg: number;
  imp: number;
  cd: number;
  n: number;
  spread: number;
  speed: number;
  range: number;
  ammo: number;
  cost: number;
  en: number;
  splash: number;
  vis: keyof typeof fireSounds;
}
export interface Loadout {
  body: string;
  legs: string;
  right: string;
  left: string;
  back: string;
  gen: string;
}

const BODIES: NonEmpty<Body> = [
  {
    id: "kagami",
    name: "カガミ",
    desc: "防衛隊の標準胴。直しやすく、癖がない。",
    price: 0,
    w: 34,
    ap: 4400,
    poise: 420,
    vis: 1,
  },
  {
    id: "hari",
    name: "ハリ",
    desc: "装甲を削った偵察用。軽いが、一発が重い。",
    price: 38000,
    w: 20,
    ap: 3100,
    poise: 300,
    vis: 0,
  },
  {
    id: "tsuchi",
    name: "ツチグラ",
    desc: "除雪機の外殻を重ねた重装胴。ブレイクしにくい。",
    price: 72000,
    w: 58,
    ap: 7000,
    poise: 680,
    vis: 2,
  },
  {
    id: "yoroi",
    name: "ヨロイ",
    desc: "門番の殻を譲り受けた胴。重いわりに動ける。",
    price: 98000,
    w: 44,
    ap: 5800,
    poise: 560,
    vis: 2,
  },
];
const LEGS: NonEmpty<Legs> = [
  {
    id: "futa",
    name: "フタアシ",
    desc: "二脚。速さと積載の釣り合いがよい。",
    price: 0,
    w: 24,
    ap: 1200,
    load: 112,
    speed: 172,
    dash: 560,
    vis: "biped",
  },
  {
    id: "saka",
    name: "サカヒザ",
    desc: "逆関節。踏み込みが鋭く、一歩で間合いを変える。",
    price: 42000,
    w: 20,
    ap: 900,
    load: 94,
    speed: 178,
    dash: 720,
    vis: "hopper",
  },
  {
    id: "yotsu",
    name: "ヨツアシ",
    desc: "四脚。平らな移動が速く、荷も積める。",
    price: 56000,
    w: 32,
    ap: 1700,
    load: 138,
    speed: 196,
    dash: 500,
    vis: "quad",
  },
  {
    id: "kuta",
    name: "クタビラ",
    desc: "履帯。遅いが、何でも載る。",
    price: 64000,
    w: 46,
    ap: 3400,
    load: 215,
    speed: 138,
    dash: 440,
    vis: "tank",
  },
  {
    id: "kake",
    name: "カケアシ",
    desc: "二脚の軽量型。積めないが、街をよく走る。",
    price: 48000,
    w: 16,
    ap: 800,
    load: 88,
    speed: 204,
    dash: 610,
    vis: "biped",
  },
];
const GENS: NonEmpty<Gen> = [
  {
    id: "ro1",
    name: "七号炉",
    desc: "アズマ製の小型炉。素直な特性。",
    price: 0,
    w: 10,
    en: 1000,
    regen: 340,
  },
  {
    id: "ro2",
    name: "深炉",
    desc: "容量が大きい。長く噴かせるが、戻りは遅い。",
    price: 34000,
    w: 17,
    en: 1550,
    regen: 290,
  },
  {
    id: "ro3",
    name: "速炉",
    desc: "容量は小さいが、回復が速い。",
    price: 46000,
    w: 12,
    en: 820,
    regen: 540,
  },
  {
    id: "ro4",
    name: "竪炉",
    desc: "大竪坑の底で拾われた炉。容量も戻りもよいが、重い。",
    price: 90000,
    w: 26,
    en: 1700,
    regen: 430,
  },
];
const W = (
  o: Partial<Weapon> & { id: string; name: string; short: string; desc: string },
): Weapon => ({
  price: 0,
  w: 12,
  kind: "gun",
  dmg: 50,
  imp: 20,
  cd: 0.2,
  n: 1,
  spread: 0.02,
  speed: 900,
  range: 560,
  ammo: 200,
  cost: 10,
  en: 0,
  splash: 0,
  vis: "rifle",
  ...o,
});
const RIGHT: NonEmpty<Weapon> = [
  W({
    id: "rifle",
    name: "五三式小銃",
    short: "小銃",
    desc: "よく当たり、よく保つ。迷ったらこれ。",
    dmg: 64,
    imp: 24,
    cd: 0.22,
    ammo: 260,
    cost: 20,
  }),
  W({
    id: "mg",
    name: "砕氷機関砲",
    short: "機関砲",
    desc: "近めで撃ち続けてブレイクを狙う。",
    price: 26000,
    w: 15,
    dmg: 21,
    imp: 12,
    cd: 0.07,
    spread: 0.075,
    speed: 860,
    range: 440,
    ammo: 720,
    cost: 7,
    vis: "mg",
  }),
  W({
    id: "sg",
    name: "解体散弾砲",
    short: "散弾砲",
    desc: "建物の解体に使われていた砲。密着で真価が出る。",
    price: 34000,
    w: 18,
    dmg: 34,
    imp: 21,
    cd: 0.85,
    n: 9,
    spread: 0.2,
    speed: 800,
    range: 270,
    ammo: 80,
    cost: 60,
    vis: "sg",
  }),
  W({
    id: "bz",
    name: "廃都榴弾筒",
    short: "榴弾筒",
    desc: "弾は遅いが、直撃すれば敵も壁も崩れる。",
    price: 48000,
    w: 28,
    dmg: 430,
    imp: 190,
    cd: 1.6,
    speed: 520,
    range: 640,
    ammo: 40,
    cost: 220,
    splash: 70,
    vis: "bz",
  }),
  W({
    id: "laser",
    name: "融雪光銃",
    short: "光銃",
    desc: "弾代がかからない代わりに炉を食う。敵を貫く。",
    price: 66000,
    w: 22,
    kind: "beam",
    dmg: 175,
    imp: 45,
    cd: 0.62,
    range: 620,
    ammo: 130,
    cost: 0,
    en: 105,
    vis: "laser",
  }),
  W({
    id: "dmr",
    name: "七九式長銃",
    short: "長銃",
    desc: "間を置いて重い弾を撃つ。遠くの一機を確実に。",
    price: 58000,
    w: 20,
    dmg: 215,
    imp: 82,
    cd: 0.82,
    spread: 0.004,
    speed: 1350,
    range: 760,
    ammo: 90,
    cost: 65,
    vis: "dmr",
  }),
  W({
    id: "burst",
    name: "三連短銃",
    short: "三連銃",
    desc: "引くたび三発。寄って離れる戦い方に。",
    price: 40000,
    w: 13,
    dmg: 52,
    imp: 24,
    cd: 0.46,
    n: 3,
    spread: 0.045,
    speed: 920,
    range: 420,
    ammo: 270,
    cost: 40,
    vis: "rifle",
  }),
];
const LEFT: NonEmpty<Weapon> = [
  W({
    id: "blade",
    name: "溶断刀",
    short: "溶断刀",
    desc: "踏み込んで斬る。弾が尽きても残る武器。",
    w: 9,
    kind: "melee",
    dmg: 480,
    imp: 190,
    cd: 1.5,
    range: 130,
    ammo: -1,
    cost: 0,
    vis: "blade",
  }),
  W({
    id: "pile",
    name: "杭打機",
    short: "杭打機",
    desc: "隙は大きいが、崩した相手に打ち込めば終わる。",
    price: 52000,
    w: 20,
    kind: "melee",
    dmg: 1350,
    imp: 420,
    cd: 3.4,
    range: 90,
    ammo: -1,
    cost: 0,
    vis: "pile",
  }),
  W({
    id: "mgL",
    name: "砕氷機関砲・左",
    short: "機関砲",
    desc: "両手で弾幕を張りたい人へ。",
    price: 26000,
    w: 15,
    dmg: 21,
    imp: 12,
    cd: 0.07,
    spread: 0.075,
    speed: 860,
    range: 440,
    ammo: 720,
    cost: 7,
    vis: "mg",
  }),
  W({
    id: "sgL",
    name: "解体散弾砲・左",
    short: "散弾砲",
    desc: "右の武器で崩し、左で仕留める。",
    price: 34000,
    w: 18,
    dmg: 34,
    imp: 21,
    cd: 0.85,
    n: 9,
    spread: 0.2,
    speed: 800,
    range: 270,
    ammo: 80,
    cost: 60,
    vis: "sg",
  }),
  W({
    id: "nata",
    name: "開山鉈",
    short: "開山鉈",
    desc: "溶断刀より遅く、重い。壁も敵もまとめて割る。",
    price: 46000,
    w: 16,
    kind: "melee",
    dmg: 820,
    imp: 330,
    cd: 2.3,
    range: 130,
    ammo: -1,
    cost: 0,
    vis: "nata",
  }),
  W({
    id: "bzL",
    name: "廃都榴弾筒・左",
    short: "榴弾筒",
    desc: "左にも一門。右の弾で足を止めてから。",
    price: 48000,
    w: 28,
    dmg: 430,
    imp: 190,
    cd: 1.6,
    speed: 520,
    range: 640,
    ammo: 40,
    cost: 220,
    splash: 70,
    vis: "bz",
  }),
];
const BACK: NonEmpty<Weapon> = [
  W({
    id: "ms4",
    name: "四連誘導弾",
    short: "誘導弾",
    desc: "捉えた敵を追う。逃げる無人機に。",
    w: 14,
    kind: "missile",
    dmg: 105,
    imp: 45,
    cd: 3.6,
    n: 4,
    speed: 380,
    range: 640,
    ammo: 96,
    cost: 45,
    splash: 24,
    vis: "ms",
  }),
  W({
    id: "vt8",
    name: "垂直誘導弾",
    short: "垂直弾",
    desc: "真上に撃ち上げ、建物の陰へ降らせる。",
    price: 44000,
    w: 22,
    kind: "missile",
    dmg: 88,
    imp: 42,
    cd: 5.6,
    n: 8,
    speed: 340,
    range: 720,
    ammo: 128,
    cost: 40,
    splash: 30,
    vis: "vt",
  }),
  W({
    id: "hg",
    name: "重榴弾砲",
    short: "重榴弾",
    desc: "広い範囲を吹き飛ばす一門。",
    price: 58000,
    w: 34,
    dmg: 820,
    imp: 380,
    cd: 5.2,
    speed: 640,
    range: 760,
    ammo: 18,
    cost: 520,
    splash: 120,
    vis: "hg",
  }),
  W({
    id: "ray",
    name: "炉心投射砲",
    short: "投射砲",
    desc: "炉の熱をそのまま撃つ。壁も柱も貫き、焼けた溝が残る。",
    price: 88000,
    w: 30,
    kind: "beam",
    dmg: 1250,
    imp: 380,
    cd: 7.5,
    range: 820,
    ammo: 16,
    cost: 0,
    en: 560,
    vis: "ray",
  }),
  W({
    id: "fan",
    name: "扇撃筒",
    short: "扇撃筒",
    desc: "肩から散弾を扇状に撒く。囲まれた時の一手。",
    price: 36000,
    w: 18,
    dmg: 58,
    imp: 34,
    cd: 3.2,
    n: 16,
    spread: 0.55,
    speed: 640,
    range: 330,
    ammo: 32,
    cost: 160,
    vis: "fan",
  }),
];
export const SLOTS: { id: Slot; name: string }[] = [
  { id: "right", name: "右腕" },
  { id: "left", name: "左腕" },
  { id: "back", name: "肩" },
  { id: "body", name: "胴体" },
  { id: "legs", name: "脚部" },
  { id: "gen", name: "炉" },
];
export const LISTS: Record<
  Slot,
  { id: string; name: string; desc: string; price: number; w: number }[]
> = { body: BODIES, legs: LEGS, right: RIGHT, left: LEFT, back: BACK, gen: GENS };
export const START: Loadout = {
  body: "kagami",
  legs: "futa",
  right: "rifle",
  left: "blade",
  back: "ms4",
  gen: "ro1",
};

export const weaponSlots = [
  [0, "r"],
  [1, "l"],
  [2, "b"],
] as const;
export type WeaponIndex = (typeof weaponSlots)[number][0];
export function fullAmmo(equipment: Spec): [number, number, number] {
  return [equipment.wp[0].ammo, equipment.wp[1].ammo, equipment.wp[2].ammo];
}

export interface Spec {
  body: Body;
  legs: Legs;
  gen: Gen;
  wp: [Weapon, Weapon, Weapon];
  ap: number;
  weight: number;
  load: number;
  speed: number;
  dash: number;
  poise: number;
  en: number;
  regen: number;
}
const get = <T extends { id: string }>(l: NonEmpty<T>, id: string): T =>
  l.find((x) => x.id === id) || l[0];
export function spec(lo: Loadout): Spec {
  const body = get(BODIES, lo.body),
    legs = get(LEGS, lo.legs),
    gen = get(GENS, lo.gen);
  const wp: [Weapon, Weapon, Weapon] = [
    get(RIGHT, lo.right),
    get(LEFT, lo.left),
    get(BACK, lo.back),
  ];
  const weight = body.w + gen.w + wp[0].w + wp[1].w + wp[2].w;
  const k = 1.16 - 0.3 * Math.min(1, weight / legs.load);
  return {
    body,
    legs,
    gen,
    wp,
    ap: body.ap + legs.ap,
    weight,
    load: legs.load,
    speed: legs.speed * k,
    dash: legs.dash * k,
    poise: body.poise,
    en: gen.en,
    regen: gen.regen,
  };
}
/** 装備の癖。数字に出ない違い */
export const TRAIT: Record<string, string> = {
  kagami: "リペアで戻る量が5割に増える",
  hari: "ブーストで弾をかわした直後、与える損傷が増える",
  tsuchi: "ブレイクしても半分の時間で立ち直る",
  yoroi: "正面から受ける損傷を2割減らす",
  futa: "動きながら撃っても、弾が散りにくい",
  saka: "ブーストの着地で、周りの敵を蹴り飛ばす",
  yotsu: "立ち止まると、武器の回転が上がる",
  kuta: "走って敵にぶつかると、轢いて押しのける",
  kake: "高速移動で減る炉が4割少ない",
  ro1: "オーバーヒートから早く戻る",
  ro2: "炉が満ちているほど、武器の威力が上がる",
  ro3: "ブースト回避で減る炉が3割少ない",
  ro4: "オーバーヒートの瞬間、熱を周りへ吐き出す",
  rifle: "同じ敵に当て続けるほど威力が上がる",
  mg: "ブレイクした敵によく効く",
  sg: "密着すると敵を吹き飛ばす",
  bz: "建物を一撃で崩す",
  laser: "敵を何機でも貫く。弾代もかからない",
  dmr: "遠い敵と、気づいていない敵によく効く",
  burst: "三発そろって当たると、大きく体勢を崩す",
  blade: "当てると炉が戻る。敵の弾も斬り落とす",
  pile: "ブレイクした敵には二倍近く効く",
  mgL: "ブレイクした敵によく効く",
  sgL: "密着すると敵を吹き飛ばす",
  nata: "盾ごと割る",
  bzL: "建物を一撃で崩す",
};
/** 塗装。出撃条件の最高記録を足した数で増える */
type RGB = [number, number, number];
export const PAINT: NonEmpty<{
  id: string;
  name: string;
  kanji: string;
  need: number;
  c: [RGB, RGB];
}> = [
  {
    id: "bone",
    name: "ボーンホワイト",
    kanji: "白磁",
    need: 0,
    c: [
      [0.96, 0.97, 1],
      [0.24, 0.27, 0.33],
    ],
  },
  {
    id: "soot",
    name: "スートブラック",
    kanji: "煤",
    need: 60,
    c: [
      [0.34, 0.34, 0.37],
      [0.78, 0.78, 0.8],
    ],
  },
  {
    id: "rust",
    name: "ラストレッド",
    kanji: "丹",
    need: 200,
    c: [
      [0.62, 0.22, 0.16],
      [0.86, 0.84, 0.8],
    ],
  },
  {
    id: "gold",
    name: "ペイルゴールド",
    kanji: "金継",
    need: 450,
    c: [
      [0.92, 0.92, 0.92],
      [0.8, 0.6, 0.26],
    ],
  },
];
