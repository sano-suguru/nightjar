import { itemAt } from "../core/collections";
import type { UV } from "../render/gl";
// 大竪坑の地形。橋・街・壁の位置はすべて手で決め、乱数は肌の凹凸だけに使う
import type { Renderer } from "../render/gl";
type ShaftRenderer = Pick<Renderer, "box" | "glyph" | "l" | "s" | "far" | "mid">;
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  own?: boolean;
}
export interface Solid extends Rect {
  h: number;
  brk: boolean;
  down: boolean;
}
const rng = (s: number) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const Y = {
  edge: -900,
  a0: -2700,
  a1: -3500,
  b0: -8760,
  b1: -9520,
  wall: -10020,
  room: -10360,
};
export const R = (cx: number, cy: number, w: number, h: number): Rect => ({
  x0: cx - w / 2,
  y0: cy - h / 2,
  x1: cx + w / 2,
  y1: cy + h / 2,
});
export const DECKS: Rect[] = [
  { x0: -636, y0: -930, x1: 636, y1: 160 },
  { x0: -78, y0: -2720, x1: 78, y1: -900 },
  { x0: -190, y0: -1960, x1: 190, y1: -1660 }, // 橋の途中の踊り場
  { x0: -430, y0: Y.a1, x1: 430, y1: Y.a0 },
  { x0: -110, y0: Y.a1 - 60, x1: 110, y1: Y.a1 + 10 },
  { x0: -400, y0: Y.b1 - 20, x1: 400, y1: Y.b0 + 44 },
  { x0: -1500, y0: Y.room, x1: 1500, y1: Y.b1 },
];
// 走る区間: 建設機が置いていく床板 [x, 幅]
export const SLABS = (
  [
    [0, 230],
    [-70, 230],
    [-170, 210],
    [-210, 240],
    [-120, 230],
    [40, 250],
    [190, 210],
    [240, 230],
    [150, 220],
    [-10, 240],
    [-180, 210],
    [-330, 230],
    [-380, 260],
    [-270, 220],
    [-100, 240],
    [90, 220],
    [260, 230],
    [300, 250],
    [190, 220],
    [60, 230],
    [0, 260],
  ] as const
).map(([x, w], i) => ({ x, w, y: Y.a1 - 60 - 122 - i * 246 }));
export const SOLIDS: Solid[] = [];
const S = (x0: number, y0: number, x1: number, y1: number, h: number, brk = false) => {
  SOLIDS.push({ x0, y0, x1, y1, h, brk, down: false });
};
S(-2600, -900, -92, 700, 150);
S(92, -900, 2600, 700, 150);
S(-92, 160, 92, 700, 150);
S(-1500, Y.wall, -125, Y.b1, 420);
S(125, Y.wall, 1500, Y.b1, 420);
S(-125, Y.b1 - 62, 125, Y.b1 - 6, 330);
export const GATE = SOLIDS[SOLIDS.length - 1];
S(-1500, Y.room, -430, Y.wall, 420);
S(430, Y.room, 1500, Y.wall, 420);
S(-1500, Y.room - 400, 1500, Y.room, 420);
const SHOPS: { y: number; w: number; d: number; h: number }[] = [
  { y: -2790, w: 120, d: 118, h: 62 },
  { y: -2925, w: 146, d: 122, h: 84 },
  { y: -3062, w: 112, d: 120, h: 56 },
  { y: -3202, w: 152, d: 130, h: 98 },
  { y: -3350, w: 126, d: 134, h: 70 },
];
for (const s of SHOPS) S(-430, s.y - s.d / 2, -430 + s.w, s.y + s.d / 2, s.h, true);
S(300, -3190, 430, -2990, 74, true);

const COVER: [number, number, number, number, number][] = [
  [-250, -8960, 96, 44, 52],
  [262, -9040, 44, 104, 60],
  [-286, -9290, 52, 92, 66],
  [214, -9370, 104, 40, 48],
  [-150, -1700, 40, 40, 44],
  [148, -1905, 44, 40, 38],
  [120, -2860, 88, 34, 46],
  [-60, -3400, 34, 84, 52],
  [250, -3330, 60, 60, 58],
];
for (const [x, y, w, d, h] of COVER) S(x - w / 2, y - d / 2, x + w / 2, y + d / 2, h, true);
// 熱槽。撃てば周りごと吹き飛ぶ
export const OX = 640,
  OY = 10560; // 本編の座標へのずれ
export { SHOPS };
export const TANKS: [number, number][] = [
  [118, -1720],
  [-120, -1890],
  [60, -2380],
  [-216, -2860],
  [-240, -3130],
  [180, -3090],
  [40, -3440],
  [-190, -9010],
  [230, -9190],
  [-240, -9410],
  [120, -9450],
];
export const CRATES: [number, number, number, number, number, number][] = [
  [-120, -2760, 20, 16, 14, 0.3],
  [-96, -2772, 14, 14, 11, 0.9],
  [250, -3240, 34, 20, 18, 0.1],
  [282, -3262, 18, 22, 12, 0.6],
  [-330, -3452, 40, 26, 22, 0.2],
  [196, -2740, 16, 16, 20, 0.5],
  [-40, -300, 22, 18, 16, 0.4],
  [52, -520, 18, 26, 20, 0.2],
  [-58, -640, 26, 18, 14, 0.7],
  [330, -8860, 26, 20, 18, 0.2],
  [-330, -9120, 24, 24, 20, 0.6],
  [312, -9300, 20, 30, 16, 0.4],
];
export type AtlasUV = ReturnType<typeof atlas>["uv"];
export function atlas() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1024;
  const g = cv.getContext("2d");
  if (!g) throw new Error("標識の描画を開始できません");
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let x = 0,
    y = 0;
  const put = (s: string, font: string, px = 112) => {
    const n = s.length,
      w = 128 * n,
      h = 128;
    if (x + w > 1024) {
      x = 0;
      y += 128;
    }
    g.font = `900 ${px}px ${font}`;
    for (let i = 0; i < n; i++) g.fillText(s.charAt(i), x + 64 + i * 128, y + 68);
    const rect: UV = [(x + 2) / 1024, (y + 2) / 1024, (x + w - 2) / 1024, (y + h - 2) / 1024];
    x += w;
    return rect;
  };
  const SN = '"Noto Serif TC","Songti TC","Noto Serif CJK TC","Yu Mincho",serif',
    GO = '"Noto Sans TC","PingFang TC","Noto Sans CJK TC","Hiragino Sans",sans-serif';
  const number821 = put("八二一", SN, 122);
  const stop = put("止步", GO);
  const fix = put("修理", GO);
  x = 0;
  y += 128;
  const ban = put("禁止通行", GO);
  const inn = put("旅社", SN);
  x = 0;
  y += 128;
  const tea = put("茶", SN, 120);
  const med = put("藥", SN, 120);
  const noodle = put("麵", SN, 120);
  const down = put("下", GO);
  const water = put("水", GO);
  const north = put("北", SN);
  x = 0;
  y += 128;
  const layer = put("第八二一層", GO);
  const guild = put("組合", SN, 118);
  x = 0;
  y += 128;
  g.fillRect(x + 8, y + 8, 112, 112);
  const fill: UV = [(x + 20) / 1024, (y + 20) / 1024, (x + 100) / 1024, (y + 100) / 1024];
  x += 128;
  g.lineWidth = 9;
  g.strokeStyle = "#fff";
  g.beginPath();
  g.arc(x + 64, y + 64, 55, 0, 7);
  g.stroke();
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x + 64, y + 64, 43, 0, 7);
  g.stroke();
  const ring: UV = [x / 1024, y / 1024, (x + 128) / 1024, (y + 128) / 1024];
  x += 128;
  const ctrl = put("管制", GO);
  const rec = put("記録", SN);
  const meal = put("食", SN, 120);
  x = 0;
  y += 128;
  const dock = put("第三塢", GO);
  const out = put("出撃", GO);
  const seven = put("七", SN, 122);
  return {
    cv,
    uv: {
      fill,
      ring,
      number821,
      stop,
      fix,
      ban,
      inn,
      tea,
      med,
      noodle,
      down,
      water,
      north,
      layer,
      guild,
      ctrl,
      rec,
      meal,
      dock,
      out,
      seven,
    },
  };
}

const G = (t: number, c = 1): [number, number, number] => [t * c, t * 1.01 * c, t * 1.05 * c];
export function far(r: ShaftRenderer) {
  const b = r.far,
    q = rng(821);
  b.n = 0;
  b.dirty = true;
  const box = (
    x: number,
    y: number,
    z0: number,
    z1: number,
    w: number,
    d: number,
    t: number,
    yaw = 0,
    tp = 0,
  ) => r.box(b, x, y, z0, w, d, z1 - z0, yaw, tp, ...G(t), 1, 0, q());
  // 入口側の塊と、狭い通路
  for (const s of [-1, 1]) {
    box(s * 420, -100, -7000, 128, 656, 1600, 0.3);
    box(s * 1650, -250, -7000, 250, 1800, 1500, 0.27);
    box(s * 300, -780, 128, 176, 380, 180, 0.33);
    box(s * 170, -420, 128, 158, 120, 300, 0.24);
    box(s * 102, -860, 0, 210, 22, 90, 0.36);
    for (let i = 0; i < 9; i++)
      box(
        s * (110 + ((i * 60) % 300)),
        -930,
        -300 - i * 420,
        -120 - i * 380,
        60 + i * 30,
        70,
        0.34,
      );
  }
  // 両岸の壁。区画ごとに張り出しを変える
  const jut = [120, 340, 60, 420, 200, 90, 460, 240, 30, 300];
  for (const s of [-1, 1])
    for (let i = 0; i < 14; i++) {
      const j = itemAt(jut, (i * 3 + (s > 0 ? 4 : 0)) % jut.length),
        y = -1180 - i * 640,
        x = s * (1500 - j / 2);
      box(s * 1900, y, -7600, 420 + j * 0.4, 900, 650, 0.25 + q() * 0.07);
      box(x, y, -6800, -300 - j * 3, 300 + j, 560, 0.3 + q() * 0.06);
      for (let k = 0; k < 9; k++) {
        const z = -260 - k * 640 - q() * 260,
          dd = 80 + q() * 260;
        box(
          s * (1440 - j - dd * 0.4),
          y + (q() - 0.5) * 420,
          z - 60 - q() * 280,
          z,
          dd + 120,
          90 + q() * 330,
          0.26 + q() * 0.12,
        );
      }
      for (let k = 0; k < 5; k++)
        box(
          s * (1330 - j * 0.8 - q() * 60),
          y + (q() - 0.5) * 600,
          -5200,
          100 - q() * 900,
          14 + q() * 16,
          14 + q() * 16,
          0.2,
        );
    }
  // 橋のすぐ脇を落ちていく巨柱
  for (const [x, y, w, d, top] of [
    [-1230, -1500, 420, 520, 520],
    [1120, -2250, 380, 520, 420],
    [-900, -4260, 480, 560, 560],
    [860, -5000, 400, 400, 380],
    [-900, -5960, 340, 360, 520],
    [980, -3320, 460, 420, -160],
    [1020, -6560, 500, 460, 480],
    [-1080, -7060, 420, 600, 400],
    [900, -7900, 360, 420, 560],
    [-760, -8500, 300, 260, 200],
    [980, -9000, 460, 460, 480],
    [-500, -6700, 160, 160, -1300],
    [-420, -1950, 150, 150, -1500],
    [360, -1250, 210, 180, -2300],
  ] as const) {
    box(x, y, -7600, top, w, d, 0.31);
    box(x, y, -7600, -900, w * 1.18, d * 1.16, 0.28);
    for (let k = 0; k < 7; k++) {
      const z = top - 160 - k * 620 - q() * 200;
      box(
        x + (q() - 0.5) * 60,
        y + (q() - 0.5) * 60,
        z - 46,
        z,
        w * (1.1 + q() * 0.3),
        d * (1.1 + q() * 0.3),
        0.34,
      );
    }
    for (let k = 0; k < 4; k++)
      box(
        x + (k < 2 ? -1 : 1) * w * 0.53,
        y + ((k % 2) - 0.5) * d * 0.6,
        -4600,
        top - 60,
        22,
        22,
        0.22,
      );
  }
  // 下層を渡る橋。どこへ続くかは分からない
  for (const [y, z, w, h, a] of BRIDGES) {
    box(0, y, z - h, z, 3400, w, 0.3, a);
    box(0, y, z, z + h * 0.35, 3400, w * 0.12, 0.36, a);
    for (let k = -3; k <= 3; k++)
      box(
        k * 430 * Math.cos(a),
        y + k * 430 * Math.sin(a),
        z - h * 3.2,
        z - h,
        w * 0.5,
        w * 0.8,
        0.24,
        a,
        -0.6,
      );
  }
  // 足場の下
  box(0, -3100, -7600, -40, 520, 480, 0.29, 0, 0.35);
  box(0, -3100, -210, -40, 780, 720, 0.27, 0, -0.02);
  box(0, -9140, -7600, -40, 210, 210, 0.3, 0, 0.45);
  box(0, -9140, -150, -40, 640, 620, 0.27, 0, 0);
  for (const s of [-1, 1]) {
    box(s * 60, -1800, -88, -40, 20, 1800, 0.26);
    for (let i = 0; i < 9; i++) box(0, -1000 - i * 200, -110, -40, 150, 16, 0.24);
  }
  for (const [x, y] of [
    [-210, -1690],
    [210, -1930],
    [-110, -2500],
    [118, -1230],
    [-460, -2740],
    [450, -3460],
    [-430, -8790],
    [430, -9450],
    [420, -8860],
  ] as const)
    for (let k = 0; k < 3; k++) box(x + k * 7, y + k * 5, -6000, 900, 2.4, 2.4, 0.16);
  // 北の壁
  box(0, -10290, -7600, -40, 5200, 1540, 0.28);
  const wall = [
    [420, 0],
    [360, 26],
    [420, 0],
    [400, 40],
    [420, 10],
    [380, 0],
    [410, 18],
    [420, 0],
    [350, 34],
    [420, 8],
    [400, 0],
    [420, 30],
    [370, 0],
  ] as const;
  for (const [i, [h, d]] of wall.entries()) {
    if (i === 6) continue;
    const x = -1500 + i * 250;
    box(x, Y.b1 - 250 + d / 2, 0, h, 251, 500 + d, 0.3 + (i % 3) * 0.025);
    box(x + 60, Y.b1 + d + 5, 0, h * 0.8, 26, 14, 0.24);
    box(x - 40, Y.b1 + d + 3, 0, h * 0.55, 60, 9, 0.36);
  }
  for (const s of [-1, 1]) {
    box(s * 965, Y.wall - 170, 0, 420, 1070, 341, 0.29);
    box(s * 2200, Y.b1 - 300, -7600, 640, 1300, 1000, 0.27);
  }
  box(0, Y.room - 330, 0, 440, 3000, 660, 0.27);
}
export const BRIDGES: [number, number, number, number, number][] = [
  [-1440, -560, 46, 26, 0.1],
  [-2180, -1350, 150, 70, -0.16],
  [-2900, -2500, 260, 120, 0.22],
  [-1700, -4300, 620, 240, -0.08],
  [-4060, -760, 60, 30, -0.2],
  [-4700, -1900, 190, 90, 0.12],
  [-5560, -3300, 420, 180, -0.18],
  [-6060, -1080, 90, 44, 0.16],
  [-6700, -5200, 900, 300, 0.05],
  [-6500, -640, 70, 34, -0.12],
  [-7100, -1700, 210, 100, 0.2],
  [-7700, -2700, 340, 160, -0.1],
  [-8200, -900, 90, 44, 0.15],
  [-8600, -3900, 560, 240, 0.08],
];

/** 座標をずらして描く */
export function shifted(r: Renderer): ShaftRenderer {
  return {
    mid: r.mid,
    far: r.far,
    box: (b, x, y, ...a) => r.box(b, x + OX, y + OY, ...a),
    glyph: (u, x, y, ...a) => r.glyph(u, x + OX, y + OY, ...a),
    l: (x, y, ...a) => r.l(x + OX, y + OY, ...a),
    s: (k, x, y, ...a) => r.s(k, x + OX, y + OY, ...a),
  };
}
export function paint(r: ShaftRenderer, uv: AtlasUV) {
  const P: [number, number, number] = [0.74, 0.78, 0.79];
  r.glyph(false, 60, -3110, 0.3, 520, 173, uv.number821, ...P, 0, 0, 0.42);
  r.glyph(false, 0, -1812, 0.3, 120, 120, uv.north, ...P, 0, 0, 0.4);
  r.glyph(false, 0, -9140, 0.3, 560, 560, uv.ring, ...P, 0, 0, 0.34);
  for (const s of [-1, 1]) {
    r.glyph(false, s * 68, -1800, 0.3, 4, 1760, uv.fill, ...P, 0, 0, 0.36);
    r.glyph(false, s * 412, -3100, 0.3, 5, 780, uv.fill, ...P, 0, 0, 0.4);
  }
}
/** 建設機。こちらには関心を持たない */
export function builder(
  r: ShaftRenderer,
  x: number,
  y: number,
  z: number,
  yaw: number,
  t: number,
  sc = 1,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    b = (
      fx: number,
      fy: number,
      fz: number,
      sx: number,
      sy: number,
      sz: number,
      T: number,
      tp = 0,
      mat = 1,
      em = 0,
      rot = 0,
    ) => {
      const a: [number, number, number] = em ? [1, 0.5, 0.2] : G(T);
      r.box(
        r.mid,
        x + (fx * c - fy * s) * sc,
        y + (fx * s + fy * c) * sc,
        z + fz * sc,
        sx * sc,
        sy * sc,
        sz * sc,
        yaw + rot,
        tp,
        a[0],
        a[1],
        a[2],
        mat,
        em,
        ((fx * 13 + fy * 7 + 999) % 97) / 97,
      );
    };
  b(0, 0, -260, 1700, 520, 300, 0.34);
  b(-120, 0, 40, 1300, 400, 90, 0.38, 0.08);
  b(-420, 0, 130, 520, 300, 130, 0.3, 0.2);
  b(980, 0, -200, 420, 380, 210, 0.3, 0.25);
  b(1230, 0, -150, 160, 220, 110, 0.4, 0.3);
  b(-1000, 0, -210, 420, 420, 240, 0.28, 0.15);
  for (let i = 0; i < 11; i++) {
    b(-760 + i * 150, 0, -300, 34, 640, 380, 0.24);
    b(-760 + i * 150, 0, 82, 26, 420, 26, 0.42);
  }
  for (const q of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const p = t * 0.5 + i * 1.7 + q,
        e = 330 + Math.sin(p) * 90;
      b(
        -640 + i * 260,
        q * e,
        -60 + Math.cos(p) * 50,
        54,
        300,
        46,
        0.3,
        0,
        1,
        0,
        Math.sin(p) * 0.3,
      );
      b(-640 + i * 260 + Math.sin(p) * 60, q * (e + 170), -260, 34, 34, 250, 0.26);
    }
    b(0, q * 270, -40, 1640, 18, 18, 0.22);
    for (let i = 0; i < 14; i++) b(-800 + i * 122, q * 262, 6, 16, 6, 10, 1, 0, 3, 0.9);
  }
  b(1318, 0, -110, 10, 120, 26, 1, 0, 3, 1.1);
  r.s(
    1,
    x + 1360 * sc * c,
    y + 1360 * sc * s,
    z - 90 * sc,
    260 * sc,
    260 * sc,
    0,
    1,
    0.55,
    0.25,
    0.5,
  );
}
/** 床板を置いて進む門型の部分 */
export function gantry(
  r: ShaftRenderer,
  y: number,
  t: number,
  hold: { x: number; w: number } | null,
) {
  const b = (
    x: number,
    yy: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    T: number,
    yaw = 0,
    em = 0,
  ) => {
    const a: [number, number, number] = em ? [1, 0.5, 0.2] : G(T);
    r.box(
      r.mid,
      x,
      y + yy,
      z,
      sx,
      sy,
      sz,
      yaw,
      0,
      a[0],
      a[1],
      a[2],
      em ? 3 : 1,
      em,
      ((x * 3 + yy * 7 + 5000) % 89) / 89,
    );
  };
  for (const s of [-1, 1]) {
    b(s * 540, -60, -5200, 150, 260, 5480, 0.33);
    b(s * 540, -60, 60, 200, 340, 120, 0.38);
    b(s * 440, -60, 20, 60, 180, 190, 0.27);
    b(s * 640, 40, -2600, 60, 60, 2900, 0.24);
    for (let i = 0; i < 6; i++) {
      b(s * 540, -60, -400 - i * 620, 210, 320, 60, 0.4);
      b(s * 462, 74, -260 - i * 620, 10, 10, 30, 1, 0, 0.9);
    }
    b(s * 430, 118, 120, 14, 8, 14, 1, 0, 1);
  }
  b(0, -150, 268, 1100, 110, 70, 0.36);
  b(0, 30, 268, 1100, 46, 46, 0.3);
  for (let i = -4; i <= 4; i++) b(i * 118, -60, 276, 20, 170, 30, 0.42, 0.5 * (i % 2));
  const hx = hold ? hold.x : Math.sin(t) * 160;
  b(hx, -60, 238, 130, 150, 36, 0.4);
  for (const s of [-1, 1])
    for (const q of [-1, 1]) b(hx + s * 84, -60 + q * 84, 120, 5, 5, 130, 0.2);
  for (const s of [-1, 1]) r.l(s * 430, y + 118, 100, 260, 0.8, 0.36, 0.14);
}
