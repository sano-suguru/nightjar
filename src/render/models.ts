// 機体の造形。すべて箱の組み合わせで描く(前方 = +fx, 右 = +fy)
import type { Renderer } from "./gl";
import type { Spec } from "../content/data";
export interface Pose {
  crest?: string;
  /** 自機の肩の翼 */ wing?: boolean;
  x: number;
  y: number;
  z: number;
  leg: number;
  aim: number;
  phase: number;
  flash: number;
  rec: [number, number, number];
  slash: number;
  boost: number;
  tone: [number, number, number];
  trim: [number, number, number];
  eye: [number, number, number];
  t: number;
  lag?: number;
  dip?: number;
  sx?: number;
  sy?: number;
  wear?: number;
}
type C = [number, number, number];
/** 描く相手の傷み具合(0〜1)。板ごとに煤け、大きく傷むと外板が落ちる */
let husk = false;
/** 灯の消えた残骸として描く */ export const setHusk = (v: boolean) => {
  husk = v;
};
let wear = 0;
export const setWear = (v: number) => {
  wear = v;
};
const DARK: C = [0.13, 0.135, 0.15],
  STEEL: C = [0.3, 0.31, 0.33];
class Kit {
  c = 1;
  s = 0;
  constructor(
    public r: Renderer,
    public x: number,
    public y: number,
    public z: number,
    public yaw: number,
    public flash: number,
    public k = 1,
  ) {
    this.turn(yaw);
  }
  turn(a: number) {
    this.yaw = a;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
    return this;
  }
  b(
    fx: number,
    fy: number,
    fz: number,
    sx: number,
    sy: number,
    sz: number,
    c: C,
    tp = 0,
    emi = 0,
    rot = 0,
    lean = 0,
  ) {
    const k = this.k;
    fx *= k;
    fy *= k;
    if (husk) {
      if (emi) c = [0.12, 0.12, 0.13];
      emi = 0;
      c = [c[0] * 0.5, c[1] * 0.48, c[2] * 0.47];
    }
    if (wear > 0.02 && !emi) {
      const h = Math.abs(Math.sin(fx * 12.9 + fy * 78.2 + fz * 37.7) * 4375.5) % 1;
      if (h < wear * 0.75) {
        const q = h < wear * 0.3 ? 0.34 : 0.62;
        c = [c[0] * q + 0.02, c[1] * q * 0.97 + 0.015, c[2] * q * 0.94 + 0.01];
      }
    }
    this.r.addBox(
      this.x + fx * this.c - fy * this.s,
      this.y + fx * this.s + fy * this.c,
      this.z + fz * k,
      sx * k,
      sy * k,
      sz * k,
      this.yaw + rot,
      tp,
      c[0],
      c[1],
      c[2],
      0,
      emi || -this.flash,
      (fx * 7 + fy * 3 + 50) * 0.013,
      lean * k,
    );
  }
}
function arm(k: Kit, vis: string, sd: number, rec: number, slash: number, t: number, z = 22) {
  const o = -rec * 5,
    y = 13.5 * sd;
  switch (vis) {
    case "rifle":
      k.b(14 + o, y, z, 15, 3.6, 4.4, DARK);
      k.b(25 + o, y, z + 1.3, 12, 1.7, 1.8, STEEL);
      k.b(12 + o, y, z + 4, 5, 2, 2, STEEL);
      break;
    case "dmr":
      k.b(12 + o, y, z, 17, 3.4, 4.6, DARK);
      k.b(33 + o, y, z + 1.4, 30, 1.6, 1.7, STEEL);
      k.b(48 + o, y, z + 0.9, 5, 3, 2.8, DARK);
      k.b(10 + o, y, z + 4.4, 9, 1.8, 2.2, STEEL);
      break;
    case "nata": {
      const a = slash > 0 ? (slash - 0.5) * 2.7 * -sd : 0.2 * sd,
        yy = k.yaw;
      k.b(9, y, z, 9, 5, 5, DARK);
      if (slash > 0) {
        k.turn(yy + a);
        k.b(36, y * 0.3, z, 46, 8, 2.6, [0.62, 0.62, 0.64], 0.06);
        k.b(36, y * 0.3 + 4.2, z + 0.4, 46, 1, 1.6, [1, 0.55, 0.32], 0, 0.9);
        k.turn(yy);
      } else {
        k.b(10, y + sd * 4, z - 1, 34, 2.4, 9, STEEL, 0.05);
      }
      break;
    }
    case "mg":
      k.b(13 + o, y, z - 1, 14, 6.5, 6.5, DARK, 0.1);
      for (const q of [-1.5, 1.5]) k.b(25 + o, y + q, z + 1, 12, 1.6, 2, STEEL);
      k.b(8 + o, y + sd * 4.5, z, 7, 5, 6, STEEL);
      break;
    case "sg":
      k.b(13 + o, y, z, 13, 5.5, 5, DARK);
      k.b(23 + o, y, z + 0.5, 10, 6.5, 3.6, STEEL);
      break;
    case "bz":
      k.b(14 + o, y, z + 1, 32, 6.5, 6.5, DARK);
      k.b(30 + o, y, z + 0.3, 5, 8, 8, STEEL);
      k.b(-2 + o, y, z + 0.3, 4, 8, 8, STEEL);
      break;
    case "laser":
      k.b(14 + o, y, z, 15, 5.5, 5.5, STEEL, 0.15);
      k.b(27 + o, y - 1.8, z + 1.5, 15, 1.3, 2, DARK);
      k.b(27 + o, y + 1.8, z + 1.5, 15, 1.3, 2, DARK);
      k.b(23 + o, y, z + 2, 9, 1.2, 1.4, [0.8, 0.92, 1], 0, 0.75 + 0.2 * Math.sin(t * 9));
      break;
    case "blade": {
      const a = slash > 0 ? (slash - 0.5) * 2.5 * -sd : 0.25 * sd,
        yy = k.yaw;
      k.b(10, y, z, 9, 5, 5, DARK);
      if (slash > 0) {
        k.turn(yy + a);
        k.b(34, y * 0.3, z + 1, 50, 2.6, 1.8, [1, 0.93, 0.86], 0, 1);
        k.turn(yy);
      } else {
        k.b(15, y + sd * 3, z + 1, 22, 1.6, 4, STEEL);
        k.b(15, y + sd * 4.1, z + 1.5, 20, 0.6, 2, [1, 0.5, 0.3], 0, 0.55);
      }
      break;
    }
    case "pile": {
      const p = slash > 0 ? 26 * Math.sin(slash * 3.14) : 0;
      k.b(9, y, z - 1, 22, 8, 8, DARK);
      k.b(3, y, z + 6, 10, 5, 4, STEEL);
      k.b(22 + p, y, z + 1.2, 16, 3, 3.4, [0.62, 0.63, 0.66], 0.2);
      break;
    }
  }
}
export function mech(r: Renderer, p: Pose, sp: Spec) {
  const A = p.tone,
    T = p.trim,
    bulk = 1 + (sp.body.vis - 1) * 0.16,
    dip = (p.dip || 0) * (sp.legs.vis === "tank" ? 0.3 : 1),
    legz = (sp.legs.vis === "tank" ? 12 : sp.legs.vis === "hopper" ? 20 : 17) - dip;
  wear = p.wear || 0;
  const bob = sp.legs.vis === "tank" ? 0 : Math.abs(Math.sin(p.phase)) * 1.1;
  let k = new Kit(r, p.x, p.y, p.z, p.leg, p.flash);
  const sw = Math.sin(p.phase) * 7;
  if (sp.legs.vis === "tank") {
    for (const s of [-1, 1]) {
      k.b(0, s * 12, 0, 36, 9, 9, DARK, 0.14);
      k.b(0, s * 12, 8.5, 30, 10, 3, A);
      for (let i = 0; i < 6; i++)
        k.b(-15 + ((((i * 6 + p.phase * 3) % 36) + 36) % 36), s * 12, 0, 1.6, 10, 9.6, STEEL);
    }
    k.b(0, 0, 4, 26, 18, 9, A, 0.1);
    k.b(15, 0, 5, 6, 12, 5, T, 0.2);
  } else if (sp.legs.vis === "quad") {
    let i = 0;
    for (const fx of [1, -1])
      for (const s of [-1, 1]) {
        const q = Math.sin(p.phase + (i++ % 3 ? 3.14 : 0)) * 3,
          a = fx * s * 0.65;
        k.b(fx * 9 + q * 0.5, s * 8, 9, 14, 6, 6, A, 0.1, 0, a);
        k.b(fx * 16 + q, s * 14, 0, 7, 5, 13, DARK, 0.25);
        k.b(fx * 17 + q, s * 15, 0, 9, 7, 3, T);
      }
    k.b(0, 0, 11, 16, 15, 7, A);
  } else {
    const hop = sp.legs.vis === "hopper";
    for (const s of [-1, 1]) {
      const f = sw * s;
      k.b(f + 2 + dip * 0.5 * s, s * (7.5 + dip * 0.28), 0, hop ? 16 : 13, 6.5, 3.6, A, 0.1);
      if (hop) {
        k.b(f - 5, s * 7.5, 3, 5, 4.5, 11, DARK, 0, 0, 0, -3);
        k.b(f * 0.5 - 3, s * 7.5, 11, 13, 6, 7, A, 0.15);
      } else {
        k.b(f + dip * 0.35, s * (7.5 + dip * 0.2), 3, 6.5, 6, 8 - dip * 0.5, DARK);
        k.b(f + 3.2 + dip * 0.7, s * (7.5 + dip * 0.2), 5 - dip * 0.2, 2.6, 6.4, 6, T);
        k.b(f * 0.45 + dip * 0.5, s * (7.3 + dip * 0.15), 10 - dip * 0.75, 8, 7, 7, A, 0.1);
      }
    }
    k.b(0, 0, legz - 2, 9, 13, 5, DARK);
    k.b(4, 0, legz - 5, 4, 6, 6, A);
  }
  if (p.lag !== undefined && sp.legs.vis !== "tank") {
    k.turn(p.lag);
    for (const q of [-1, 0, 1]) {
      k.turn(p.lag + q * 0.36);
      k.b(
        -13 - p.boost * 4,
        q * 1.5,
        legz - 8 + p.boost * 2,
        14 + p.boost * 6,
        5.4,
        1.6,
        q ? A : T,
        0.3,
      );
    }
  }
  k = new Kit(r, p.x + (p.sx || 0), p.y + (p.sy || 0), p.z + legz - 17 + bob, p.aim, p.flash);
  const w = bulk;
  k.b(0, 0, 19, 13 * w, 14 * w, 12, A, 0.16);
  k.b(6.5 * w, 0, 22, 8, 7, 6, T, 0.3);
  k.b(5, 0, 19, 8, 11 * w, 3, DARK);
  if (sp.body.vis === 2) {
    k.b(3, 0, 30, 12, 17, 3, A, 0.2);
    k.b(9, 7, 20, 6, 5, 8, A, 0.2);
    k.b(9, -7, 20, 6, 5, 8, A, 0.2);
  }
  k.b(-9 * w, 0, 20, 7, 12 * w, 11, DARK, 0.15);
  for (const s of [-1, 1]) {
    k.b(-13 * w, s * 4.5, 20, 4, 4, 7, STEEL, 0.2);
    if (p.boost > 0.05) k.b(-15.5 * w, s * 4.5, 21.5, 2, 3.4, 4, [1, 0.85, 0.75], 0, p.boost);
  }
  k.b(1.5, 0, 31, 6.5, 5.5, 5, A, 0.25);
  k.b(4.6, 0, 32.4, 1.6, 4.6, 1.6, p.eye, 0, 1);
  k.b(-1.5, 2.6, 35, 1, 0.7, 7, STEEL);
  if (sp.body.vis === 0) k.b(-1.5, -2.6, 35, 1, 0.7, 10, STEEL);
  for (const s of [-1, 1]) {
    const y = s * 12.2 * w;
    if (wear < (s < 0 ? 0.62 : 0.86)) k.b(0, y, 24, 11 * w, 8 * w, 9 * w, A, 0.18);
    else k.b(0, y, 25, 7 * w, 6 * w, 5 * w, DARK);
    if (wear < (s < 0 ? 0.62 : 0.86)) k.b(0, y + s * 1.2, 24 + 9 * w, 7 * w, 5 * w, 1, T);
    k.b(4, s * 13.5, 20, 11, 5, 5.5, DARK);
  }
  // 名のある乗り手の機体。影だけで見分けられるよう、左右の釣り合いや背の形を変える
  if (p.crest === "owl") {
    const D: C = [0.17, 0.165, 0.18];
    k.b(-1, -19, 19, 21, 13, 20, A, 0.12);
    k.b(-1, -26.4, 14, 23, 3, 26, D, 0.05);
    k.b(-1, -28.1, 24, 15, 0.7, 3, [1, 0.2, 0.12], 0, 0.55);
    k.b(-1, -19, 39, 15, 8, 2, T, 0.1);
    for (const s of [-1, 1]) k.b(-0.5, s * 3.6, 35, 4, 2.2, 10, D, 0.55, 0, 0, -4);
    k.b(4.9, 0, 32.6, 1.8, 3.2, 3, p.eye, 0, 1.2);
    for (let i = 0; i < 3; i++)
      k.b(-13 - i * 0.8, 10 - i * 5, 10, 2.4, 5.6, 20, [0.24, 0.075, 0.06], 0.12, 0, -0.12 * i, -5);
  }
  if (p.crest === "heron") {
    const L: C = [0.8, 0.8, 0.79];
    k.b(-7, 0, 36, 30, 1.8, 13, L, 0.55, 0, 0, -9);
    for (const s of [-1, 1]) {
      k.b(-17, s * 13, 14, 34, 2.4, 20, L, 0.3, 0, -s * 0.42);
      k.b(-19, s * 15, 14, 27, 0.8, 5, [1, 0.22, 0.12], 0, 0.4, -s * 0.42);
    }
  }
  if (p.crest === "king") {
    for (const s of [-1, 1]) {
      k.b(2, s * 21, 12, 25, 6, 23, A, 0.08);
      for (let i = 0; i < 4; i++)
        k.b(-6 + i * 5.4, s * 24.2, 15, 2.5, 0.5, 17, i % 2 ? [0.1, 0.1, 0.1] : [0.72, 0.55, 0.2]);
    }
    for (let i = 0; i < 5; i++)
      k.b(-3, (i - 2) * 3.6, 35, 5, 1.7, 9 - Math.abs(i - 2) * 2, [0.72, 0.55, 0.2], 0.5, 0, 0, -4);
  }
  // 夜鷹の翼。真上から見て、ほかのどの機体とも違う形になる。胴体の重さで形が変わる
  if (p.wing) {
    const v = sp.body.vis,
      sp2 = Math.min(1, p.boost);
    for (const s of [-1, 1]) {
      const a = -s * (0.62 + sp2 * 0.42);
      if (v === 2) {
        k.b(-7, s * 20, 22, 26, 7, 15, A, 0.12, 0, a * 0.4);
        k.b(-7, s * 24, 25, 20, 1.2, 8, T, 0.1, 0, a * 0.4);
      } else {
        k.b(-10, s * 19, 26, v ? 34 : 38, v ? 5 : 3.2, 6, A, 0.34, 0, a);
        k.b(-17, s * 20.5, 24.5, v ? 30 : 30, 3, 3, T, 0.34, 0, a * 0.8);
        if (v) k.b(-9, s * 14, 31, 20, 3, 5, A, 0.3, 0, a * 0.7);
      }
    }
  }
  arm(k, sp.wp[0].vis, 1, p.rec[0], 0, p.t);
  arm(k, sp.wp[1].vis, -1, p.rec[1], p.slash, p.t);
  const o = -p.rec[2] * 5;
  switch (sp.wp[2].vis) {
    case "ms":
      k.b(-4, 8, 33, 11, 8, 7, A, 0.05);
      for (const q of [6, 10]) for (const z of [34.4, 37.4]) k.b(2, q, z, 1.2, 2.6, 2.2, DARK);
      break;
    case "vt":
      for (const s of [-1, 1]) {
        k.b(-7, s * 8, 31, 10, 9, 9, A, 0.06);
        for (const a of [-9, -5]) for (const q of [6, 10]) k.b(a, s * q, 40, 2.6, 2.6, 0.8, DARK);
      }
      break;
    case "fan":
      k.b(-4 + o, 9, 32, 12, 13, 6, A, 0.1);
      for (let i = -2; i <= 2; i++) k.b(5 + o, 9 + i * 2.6, 34, 9, 1.8, 2.4, DARK, 0, 0, i * 0.12);
      break;
    case "hg":
      k.b(-5 + o, 9, 32, 14, 9, 8, A, 0.1);
      k.b(13 + o, 9, 34, 26, 4.5, 4.5, DARK);
      k.b(26 + o, 9, 33.4, 5, 6, 6, STEEL);
      break;
    case "ray":
      k.b(-5 + o, 9, 32, 15, 8, 9, DARK, 0.1);
      k.b(12 + o, 6.6, 34, 24, 1.8, 5, STEEL);
      k.b(12 + o, 11.4, 34, 24, 1.8, 5, STEEL);
      k.b(9 + o, 9, 35.4, 18, 1.8, 2, [1, 0.92, 0.85], 0, 0.6 + 0.3 * Math.sin(p.t * 6));
      break;
  }
  wear = 0;
}
const RED: C = [1, 0.16, 0.09],
  HULL: C = [0.36, 0.35, 0.355],
  HULL2: C = [0.56, 0.53, 0.5];
export function foe(
  r: Renderer,
  kind: string,
  x: number,
  y: number,
  z: number,
  leg: number,
  aim: number,
  ph: number,
  flash: number,
  rec: number,
  t: number,
  ex: number,
) {
  let k = new Kit(r, x, y, z, leg, flash);
  if (kind.startsWith("n_")) {
    if (foe2(r, kind.slice(2), x, y, z, leg, aim, ph, flash, rec, ex)) return;
    kind = kind.slice(2);
  }
  switch (kind) {
    case "drone":
      k.k = 1.15;
      k.turn(aim);
      k.b(0, 0, 0, 13, 8, 5, HULL, 0.3);
      k.b(6, 0, 1, 2, 4, 2, RED, 0, 1);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          k.b(a * 6, b * 7, 2, 9, 2, 1.6, HULL2, 0, 0, a * b * 0.8);
          k.b(a * 9, b * 10, 3, 9, 1, 0.6, [0.5, 0.5, 0.52], 0, 0, t * 40 + a);
          k.b(a * 9, b * 10, 3, 9, 1, 0.6, [0.5, 0.5, 0.52], 0, 0, t * 40 + a + 1.57);
        }
      k.b(5, 0, -2, 8, 1.6, 1.6, DARK);
      break;
    case "walker":
    case "shield": {
      const s = Math.sin(ph) * 6;
      for (const q of [-1, 1]) {
        k.b(s * q + 1, q * 7, 0, 12, 6, 3, HULL);
        k.b(s * q, q * 7, 3, 5, 5, 10, DARK);
      }
      k = new Kit(r, x, y, z, aim, flash);
      k.b(0, 0, 13, 15, 18, 9, HULL, 0.15);
      k.b(-2, 0, 22, 9, 10, 4, HULL2, 0.3);
      k.b(7.4, 0, 17, 1.6, 8, 1.8, RED, 0, 1);
      k.b(10 - rec * 4, 11, 14, 20, 3.4, 4, DARK);
      if (wear < 0.5) k.b(-6, -7, 20, 5, 4, 5, HULL2);
      if (kind === "shield") {
        k.b(13, -3, 5, 4, 30, 24, HULL2, 0.05);
        k.b(15.4, -3, 15, 0.8, 18, 2.5, RED, 0, 0.5);
      } else if (wear < 0.5) k.b(3, -11, 13, 9, 4, 7, HULL2);
      break;
    }
    case "turret":
      k.b(0, 0, 0, 24, 24, 8, HULL2, 0.2);
      k.turn(aim);
      k.b(0, 0, 8, 16, 14, 9, HULL, 0.2);
      for (const q of wear < 0.55 ? [-3.4, 3.4] : [3.4])
        k.b(14 - rec * 4, q, 11, 18, 2.4, 2.6, DARK);
      k.b(7, 0, 16, 2, 5, 1.6, RED, 0, 1);
      break;
    case "tank":
      for (const q of [-1, 1]) k.b(0, q * 14, 0, 42, 9, 10, DARK, 0.12);
      k.b(0, 0, 4, 38, 20, 9, HULL, 0.1);
      k.turn(aim);
      k.b(-2, 0, 13, 20, 18, 9, HULL2, 0.2);
      k.b(22 - rec * 7, 0, 16, 32, 4.4, 4.4, DARK);
      k.b(37 - rec * 7, 0, 15.4, 5, 6, 5.6, HULL);
      k.b(7, 6, 18, 2, 4, 2, RED, 0, 1);
      break;
    case "sniper": {
      let i = 0;
      for (const a of [1, -1])
        for (const q of [-1, 1]) {
          const s = Math.sin(ph + i++ * 1.6) * 2;
          k.b(a * 11 + s, q * 11, 0, 4, 4, 14, DARK, 0.3);
          k.b(a * 7, q * 7, 12, 12, 4, 4, HULL, 0, 0, a * q * 0.78);
        }
      k.turn(aim);
      k.b(0, 0, 14, 14, 11, 8, HULL, 0.2);
      k.b(24 - rec * 8, 0, 18, 44, 2.4, 2.6, DARK);
      k.b(5, 0, 22, 8, 2.6, 2.6, HULL2);
      k.b(9.6, 0, 22.6, 1.4, 1.8, 1.8, RED, 0, 1);
      break;
    }
    case "truck":
      k.b(17, 0, 3, 13, 18, 15, HULL2, 0.1);
      k.b(23, 0, 12, 1.6, 14, 4, DARK);
      k.b(-7, 0, 3, 36, 20, 5, DARK);
      k.b(-7, 0, 8, 32, 17, 13, [0.34, 0.33, 0.32], 0.16);
      for (const a of [-17, -7, 3])
        k.b(a, 0, 20.6, 3, 12, 1, [1, 0.3, 0.14], 0, 0.85 + 0.15 * Math.sin(t * 5 + a));
      for (const a of [-18, -6, 17]) for (const q of [-9, 9]) k.b(a, q, 0, 8, 4, 7, DARK);
      break;
    case "core": {
      k.b(0, 0, 0, 86, 86, 10, HULL2, 0.1);
      k.b(0, 0, 10, 60, 60, 26, HULL, 0.2, 0, 0.785);
      k.b(0, 0, 36, 30, 30, 30, HULL2, 0.3);
      const g = 0.6 + 0.3 * Math.sin(t * 3);
      for (let i = 0; i < 4; i++) {
        k.turn(leg + i * 1.571);
        k.b(25, 0, 14, 3, 18, 14, [1, 0.34, 0.16], 0, g);
        k.b(36, 24, 0, 12, 12, 44, HULL, 0.35);
      }
      k.b(0, 0, 66, 14, 14, 5, [1, 0.5, 0.3], 0, g);
      break;
    }
    case "gen": {
      k.b(0, 0, 0, 54, 54, 8, HULL2, 0.1);
      k.b(0, 0, 8, 38, 38, 30, HULL, 0.18, 0, 0.785);
      k.b(0, 0, 38, 20, 20, 16, HULL2, 0.3);
      const g = 0.65 + 0.3 * Math.sin(t * 4 + x);
      for (let i = 0; i < 4; i++) {
        k.turn(leg + i * 1.571);
        k.b(17, 0, 12, 3, 13, 17, [1, 0.32, 0.14], 0, g);
        k.b(24, 17, 0, 8, 8, 34, HULL, 0.3);
      }
      break;
    }
    case "siren": {
      const g = 0.5 + 0.5 * Math.sin(t * 6);
      k.b(0, 0, 0, 34, 34, 7, HULL2, 0.1);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785;
        k.b(Math.cos(a) * 10, Math.sin(a) * 10, 6, 3, 3, 74, HULL, 0, 0, 0, 0);
      }
      for (const z of [24, 46, 66]) k.b(0, 0, z, 18, 18, 2, HULL2);
      k.b(0, 0, 80, 22, 22, 8, HULL, 0.2);
      k.turn(t * 2.4);
      k.b(0, 0, 88, 9, 9, 10, RED, 0, 0.4 + g);
      k.b(12, 0, 82, 12, 11, 6, HULL2, 0.3);
      k.b(-12, 0, 82, 12, 11, 6, HULL2, 0.3);
      break;
    }
    case "plow": {
      for (const q of [-1, 1]) {
        k.b(-6, q * 25, 0, 74, 15, 17, DARK, 0.1);
        for (let i = 0; i < 6; i++)
          k.b(-40 + ((((i * 13 + ph * 6) % 74) + 74) % 74), q * 25, 0, 3, 17, 18, STEEL);
      }
      k.b(-6, 0, 8, 70, 40, 20, HULL, 0.08);
      k.b(-18, 0, 28, 36, 32, 16, HULL2, 0.16);
      k.b(-2, 0, 32, 3, 24, 7, RED, 0, 0.9);
      k.b(-30, 0, 44, 8, 8, 14, DARK, 0.2);
      k.b(40, 0, 2, 13, 88, 27, HULL2, 0.08, 0, 0, 5);
      for (let i = 0; i < 7; i++)
        k.b(49, -39 + i * 13, 2 + 5 * (1 + Math.sin(ph * 9 + i * 2)), 9, 7, 9, STEEL, 0.5);
      for (const q of [-1, 1])
        k.b(34, q * 32, 30, 4, 8, 5, ex ? RED : [1, 0.66, 0.3], 0, ex ? 1.3 : 0.7);
      break;
    }
    case "dummy":
      k.b(0, 0, 0, 20, 20, 3, HULL2, 0.1);
      k.b(0, 0, 3, 4, 4, 14, DARK);
      k.b(3, 0, 12, 3, 20, 20, [0.46, 0.44, 0.4]);
      k.b(4.8, 0, 17, 0.6, 11, 11, RED, 0, 0.25);
      k.b(5.2, 0, 20, 0.6, 5, 5, [0.46, 0.44, 0.4]);
      k.b(0, 0, 32, 7, 7, 6, HULL2, 0.2);
      break;
    case "recorder":
      k.b(0, 0, 0, 16, 16, 5, HULL2, 0.1);
      k.b(0, 0, 5, 9, 9, 13, HULL, 0.2);
      k.b(
        0,
        0,
        18,
        6,
        6,
        2,
        ex ? [0.3, 0.3, 0.3] : [0.9, 0.96, 1],
        0,
        ex ? 0 : 0.6 + 0.4 * Math.sin(t * 4),
      );
      break;
  }
}
/** 影の形で役割が分かる敵。細い十字・縦長・壁・低く長い・三脚・円い台 */
function foe2(
  r: Renderer,
  kind: string,
  x: number,
  y: number,
  z: number,
  leg: number,
  aim: number,
  ph: number,
  flash: number,
  rec: number,
  ex: number,
): boolean {
  const H: C = [0.25, 0.245, 0.25],
    M: C = [0.4, 0.385, 0.37],
    k = new Kit(r, x, y, z, leg, flash, 1.12),
    sw = Math.sin(ph) * 7;
  switch (kind) {
    case "drone":
      k.turn(aim);
      k.b(-3, 0, 0, 38, 4.4, 4, H, 0.3);
      for (const s of [-1, 1]) {
        k.b(-1, s * 13, 1.4, 5, 24, 1.8, M, 0, 0, s * 0.12);
        k.b(-3, s * 25, 0, 9, 2.4, 4, H, 0.3);
      }
      k.b(-21, 0, 3, 5, 13, 1.4, M);
      k.b(9, 0, -4, 8, 7, 5, DARK, 0.2);
      k.b(13.4, 0, -3.4, 1.4, 5, 3.6, [1, 0.5, 0.36], 0, 1.1);
      return true;
    case "walker":
      for (const s of [-1, 1]) {
        k.b(sw * s + 2, s * 5.4, 0, 12, 4.6, 2.6, H);
        k.b(sw * s * 0.8, s * 5.4, 2, 3.8, 3.8, 11, DARK);
        k.b(sw * s * 0.4 - 1.5, s * 5.2, 11, 5, 4.6, 11, M, 0.2);
      }
      k.turn(aim);
      k.b(0, 0, 21, 9, 11, 6, DARK);
      k.b(0, 0, 26, 11, 15, 13, H, 0.22);
      k.b(5.6, 0, 30, 2, 7, 6, M, 0.2);
      k.b(0, 0, 39, 7, 6, 6.5, M, 0.2);
      k.b(3.8, 0, 41, 1.2, 4.6, 1.8, RED, 0, 1);
      k.b(-7, 0, 27, 4, 9, 12, DARK, 0.1);
      k.b(-6.5, 3.4, 39, 0.9, 0.9, 15, M);
      for (const s of [-1, 1]) k.b(1, s * 9.6, ex ? 26 : 24, 7, 4, 10, H, 0.1);
      k.b(15 - rec * 5, 8.6, ex ? 30 : 25, 32, 2.8, 3.8, DARK);
      k.b(9 - rec * 5, 8.6, ex ? 26 : 21, 4, 2.4, 5, M);
      return true;
    case "shield": {
      const d = Math.abs(Math.sin(ph)) * 1.6;
      for (const s of [-1, 1]) {
        k.b(sw * s * 0.6, s * 9, 0, 16, 9, 4, H);
        k.b(sw * s * 0.5, s * 9, 3, 8, 7, 9, DARK);
      }
      k.turn(aim);
      k.b(-3, 0, 10 + d, 18, 24, 12, H, 0.16);
      k.b(-9, 0, 20 + d, 13, 18, 6, M, 0.25);
      k.b(2, 0, 22 + d, 6, 7, 4, DARK);
      k.b(5, 0, 23 + d, 1, 5, 1.6, RED, 0, 1);
      k.b(17, 0, 2 + d, 5, 25, 32, M, 0.04);
      for (const s of [-1, 1]) {
        k.b(14.2, s * 18.6, 2 + d, 5, 16, 30, M, 0.04, 0, -s * 0.36);
        k.b(9, s * 10, 13 + d, 12, 3, 4, DARK);
      }
      for (const h of [8, 25]) k.b(19.9, 0, h + d, 0.9, 23, 2.2, H);
      k.b(20, 0, 16 + d, 0.8, 13, 2.6, RED, 0, ex ? 1.2 : 0.45);
      k.b(18 - rec * 5, 4, 32 + d, 20, 4, 4, DARK);
      return true;
    }
    case "tank": {
      for (const s of [-1, 1]) {
        k.b(0, s * 16, 0, 60, 9, 9, DARK, 0.12);
        for (let i = 0; i < 6; i++)
          k.b(-27 + ((((i * 10 + ph * 6) % 56) + 56) % 56), s * 16, 0, 2, 10, 9.6, M);
        k.b(-32, s * 24, 0, 13, 4, 3, H, 0, 0, s * 0.7);
      }
      k.b(0, 0, 4, 54, 24, 7, H, 0.08);
      k.b(-20, 0, 11, 12, 20, 3, M, 0.1);
      k.turn(aim);
      k.b(-4, 0, 11, 28, 20, 7, M, 0.2);
      k.b(-15, 0, 13, 9, 14, 8, DARK, 0.1);
      const up = ex === 1 ? 1 : 0;
      for (let i = 0; i < 6; i++)
        k.b(
          13 + i * (up ? 5.4 : 9.4) - rec * 8,
          0,
          13.5 + i * (up ? 7 : 0.7),
          up ? 9 : 10,
          5.8 - i * 0.2,
          up ? 8 : 5.6,
          i > 4 ? M : DARK,
        );
      k.b(7, 6, 17, 2, 4, 2, RED, 0, 1);
      return true;
    }
    case "sniper": {
      for (let i = 0; i < 3; i++) {
        k.turn(aim + Math.PI + (i - 1) * 2.05);
        k.b(13, 0, 0, 3, 3, 22, M, 0.2, 0, 0, -11);
        k.b(14, 0, 0, 7, 6, 1.8, H, 0.2);
      }
      k.turn(aim);
      k.b(-1, 0, 20, 13, 7, 8, H, 0.22);
      k.b(-9, 0, 21, 8, 4, 5, DARK);
      k.b(-12, 0, 16, 2, 15, 13, M, 0.3);
      k.b(29 - rec * 9, 0, 24, 62, 1.9, 2.2, DARK);
      k.b(59 - rec * 9, 0, 23.4, 6, 3.4, 3.4, M);
      k.b(4, 0, 28, 13, 2.6, 2.8, M);
      k.b(11, 0, 28.4, 1.2, 2, 2, RED, 0, 1.1);
      return true;
    }
    case "turret": {
      for (let i = 0; i < 3; i++) k.b(0, 0, 0, 34, 14.5, 7, H, 0.1, 0, i * 1.047);
      k.b(0, 0, 7, 16, 16, 5, DARK, 0.1, 0, 0.5);
      k.turn(aim);
      k.b(0, 0, 11, 19, 18, 10, M, 0.18);
      for (const s of [-1, 1]) {
        k.b(17 - rec * 5, s * 4, 14, 26, 3, 3.4, DARK);
        k.b(4, s * 10.6, 11, 13, 3, 9, H, 0.1);
      }
      k.b(10, 0, 19, 2, 6, 2, RED, 0, 1);
      k.b(-12, 0, 11, 7, 13, 9, DARK);
      for (const h of [13, 17]) k.b(-15.8, 0, h, 0.8, 10, 1.6, [1, 0.5, 0.2], 0, 0.8);
      return true;
    }
  }
  return false;
}
const BONE: C = [0.8, 0.81, 0.8],
  DK: C = [0.12, 0.125, 0.14],
  ST: C = [0.33, 0.34, 0.36],
  MG: C = [1, 0.16, 0.09];
/** 測量士: 三本の竿の上に小さな頭。撃ってはこない */
export function surveyor(
  r: Renderer,
  x: number,
  y: number,
  aim: number,
  ph: number,
  fl: number,
  look: number,
  drop: number,
) {
  const k = new Kit(r, x, y, drop, aim, fl);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5,
      st = Math.sin(ph + i * 2.1) * 7;
    k.turn(a);
    k.b(40 + st, 0, 0, 2.6, 2.6, 92, ST, 0, 0, 0, -36 - st);
    k.b(40 + st, 0, 0, 9, 9, 2, DK, 0.3);
  }
  k.turn(aim);
  k.b(0, 0, 88, 13, 11, 8, DK, 0.2);
  k.b(0, 0, 96, 20, 5, 13, BONE, 0.15);
  k.b(11, 0, 99, 3, 7, 7, DK);
  k.b(12.6, 0, 100.5, 1, 4, 4, MG, 0, 0.5 + look);
  k.b(-8, 0, 104, 1, 30, 1, ST);
  for (const s of [-1, 1]) k.b(-8, s * 15, 92, 2, 2, 13, ST, 0.3);
  k.b(0, 0, 58, 1.4, 1.4, 32, ST);
  k.b(0, 0, 55, 4, 4, 4, MG, 0.6, 0.5);
}
/** 巡回機: ごく普通の相手。低く構えて遅い弾を撃つ */
export function mite(
  r: Renderer,
  x: number,
  y: number,
  aim: number,
  ph: number,
  fl: number,
  hot: number,
  z: number,
) {
  const k = new Kit(r, x, y, z, aim, fl, 1.15);
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      const st = Math.sin(ph + (s * q > 0 ? 0 : 3.14)) * 4;
      k.b(q * 9 + st, s * 11, 0, 8, 3, 3, DK);
      k.b(q * 8 + st * 0.5, s * 10, 2, 3, 3, 9, ST, 0.2, 0, 0, -q * 2);
    }
  k.b(0, 0, 9, 19, 14, 7, DK, 0.25);
  k.b(-3, 0, 16, 11, 11, 5, BONE, 0.35);
  k.b(14, 0, 12, 14, 3.4, 3.4, ST);
  k.b(21.5, 0, 12.4, 1.4, 2.4, 2.4, MG, 0, 0.35 + hot);
  k.b(4, 4.5, 18, 2, 2.4, 1.6, MG, 0, 0.9);
}
/** 継ぎ手: 一本の索で結ばれた二体。片方だけでは立っていられない */
export function linked(
  r: Renderer,
  x: number,
  y: number,
  aim: number,
  ph: number,
  fl: number,
  hot: number,
  limp: boolean,
  drop: number,
) {
  const k = new Kit(r, x, y, drop, aim, fl, 1.1),
    h = limp ? -7 : Math.sin(ph) * 1.5;
  for (let i = 0; i < 6; i++) {
    const a = (i - 2.5) * 0.5 + (i % 2 ? 0.06 : -0.06) * Math.sin(ph * 2);
    for (const s of [1]) {
      k.turn(aim + Math.PI + a * 1.15);
      k.b(19 * s, 0, 0, 2.4, 2.4, 17 + h * 0.5, DK, 0.3, 0, 0, -7);
    }
  }
  k.turn(aim);
  k.b(-3, 0, 12 + h, 28, 17, 9, DK, 0.35);
  k.b(-6, 0, 20 + h, 16, 11, 5, BONE, 0.4);
  k.b(9, 0, 17 + h, 7, 5, 16, DK, 0.2);
  k.b(9, 0, 33 + h, 9, 9, 5, BONE, 0.3);
  k.b(9, 0, 38 + h, 4, 4, 3, MG, 0, limp ? 0.05 : 0.5 + hot);
  for (const s of [-1, 1]) k.b(12, s * 9, 15 + h, 16, 2.4, 3, ST, 0, 0, s * 0.3);
}
/** 座者: 広場の中心に座り、近づく者にだけ立つ */
export function sitter(
  r: Renderer,
  x: number,
  y: number,
  aim: number,
  fl: number,
  up: number,
  blade: number,
  wind: number,
  stun: number,
  rod: boolean,
  z = 0,
) {
  const k = new Kit(r, x, y, z - stun * 6, aim, fl, 1.55),
    H = 5 + up * 13;
  if (up < 0.5) {
    for (const s of [-1, 1]) {
      k.b(4, s * 8, 0, 22, 6, 5, DK, 0.2, 0, -s * 0.5);
      k.b(-2, s * 6, 4, 9, 7, 5, BONE, 0.3);
    }
  } else
    for (const s of [-1, 1]) {
      k.b(s * 4, s * 6.5, 0, 9, 4, 3, DK);
      k.b(s * 3, s * 6, 3, 5, 4, H - 3, DK, 0.2);
      k.b(s * 3, s * 6.4, H * 0.5, 7, 5, 7, BONE, 0.3);
    }
  for (let i = 0; i < 5; i++) {
    k.turn(aim + Math.PI + (i - 2) * 0.42);
    k.b(11, 0, 1 + up * 4, 17, 6, 1.5 + H * 0.7, DK, 0.1, 0, 0, -5);
  }
  k.turn(aim);
  k.b(0, 0, H, 11, 14, 15, DK, 0.3);
  k.b(3, 0, H + 4, 6, 9, 9, BONE, 0.3);
  for (const s of [-1, 1]) {
    k.b(-1, s * 10, H + 8, 13, 7, 5, BONE, 0.35);
    k.b(-3, s * 13, H + 12, 16, 3, 2, BONE, 0.4, 0, s * 0.4);
  }
  k.b(2, 0, H + 15, 7, 6, 8, BONE, 0.15);
  k.b(5.6, 0, H + 18, 0.8, 1, 5, MG, 0, 1.2);
  k.b(-2, 0, H + 21, 13, 0.8, 1, ST);
  for (const s of [-1, 1]) k.b(0, s * 3, H + 22, 2, 1, 9, ST, 0.5, 0, 0, -4);
  const g: C = [1, 0.45, 0.25];
  if (up < 0.5) k.b(9, 0, 8, 2.6, 74, 1.6, wind > 0.02 ? g : ST, 0, wind > 0.02 ? wind : 0);
  else {
    k.turn(aim + blade);
    k.b(40, 0, H + 6, 62, 2.6, 1.6, wind > 0.02 ? g : [0.6, 0.61, 0.63], 0.05, wind * 1.1);
    k.b(8, 0, H + 5, 10, 3, 3, DK);
  }
  if (rod) {
    k.turn(aim);
    k.b(-9, 0, H + 6, 3, 70, 3.4, DK, 0, 0, 0.3);
    k.b(-10, 0, H + 9.4, 0.8, 62, 0.8, [1, 0.8, 0.6], 0, 0.4, 0.3);
  }
}
/** 人。背丈は機体の六分の一。顔は描かない */
export interface Body2 {
  coat: C;
  hood?: C;
  h?: number;
  sit?: boolean;
  pack?: boolean;
  lamp?: boolean;
  scarf?: C;
  arm?: number;
  wind?: number;
  gear?: string;
}
const SKIN: C = [0.42, 0.36, 0.32],
  BOOT: C = [0.09, 0.09, 0.1];
export function person(
  r: Renderer,
  x: number,
  y: number,
  z: number,
  a: number,
  ph: number,
  o: Body2,
) {
  const H = o.h ?? 1,
    c = Math.cos(a),
    s = Math.sin(a),
    b = (
      f: number,
      q: number,
      zz: number,
      sx: number,
      sy: number,
      sz: number,
      C: C,
      tp = 0,
      em = 0,
      rot = 0,
    ) =>
      r.addBox(
        x + (f * c - q * s) * H,
        y + (f * s + q * c) * H,
        z + zz * H,
        sx * H,
        sy * H,
        sz * H,
        a + rot,
        tp,
        C[0],
        C[1],
        C[2],
        3,
        em,
        0.3,
      );
  const w = Math.sin(ph) * 0.95,
    co = o.coat,
    d: C = [co[0] * 0.7, co[1] * 0.7, co[2] * 0.7],
    base = o.sit ? 1.3 : 2.5,
    up = Math.abs(Math.cos(ph)) * 0.16;
  if (o.sit)
    for (const q of [-0.5, 0.5]) {
      b(0.9, q, 0.9, 1.9, 0.75, 0.8, BOOT);
      b(1.7, q, 0, 0.7, 0.7, 1.2, BOOT);
    }
  else
    for (const q of [-0.5, 0.5]) {
      b(w * (q > 0 ? 1 : -1), q, 0, 1.15, 0.72, 0.55, BOOT);
      b(w * (q > 0 ? 0.55 : -0.55), q, 0.4, 0.75, 0.72, 2.3, BOOT);
    }
  b(0, 0, base - 0.6 + up, 1.55, 2.0, 1.7, d, -0.12);
  b(0.05, 0, base + 0.8 + up, 1.4, 2.15, 1.75, co, 0.16);
  const A = o.arm || 0;
  for (const q of [-1, 1]) {
    const sw = o.sit ? 0.5 : -w * q * 0.5;
    if (A && q > 0) {
      b(0.8 + A * 0.5, q * 1.15, base + 1.4 + up + A * 0.5, 1.7, 0.55, 0.6, d);
    } else b(sw * 0.6, q * 1.25, base + 0.3 + up, 0.75, 0.58, 2.0, d, 0);
  }
  b(0.1, 0, base + 2.5 + up, 1.12, 1.12, 1.25, o.hood ?? [0.15, 0.14, 0.14], 0.18);
  b(0.55, 0, base + 2.72 + up, 0.3, 0.72, 0.6, SKIN);
  if (o.scarf) {
    b(0.05, 0, base + 2.3 + up, 1.5, 1.6, 0.5, o.scarf, 0.1);
    const f = o.wind ?? 0;
    for (let i = 0; i < 3; i++)
      b(
        -0.9 - i * (0.55 + f * 0.5),
        0.4 + Math.sin(ph * 0.5 + i * 1.1) * 0.25 * (1 + f),
        base + 2.1 - i * 0.5 * (1 - f * 0.7) + up,
        0.85,
        0.5,
        0.22,
        o.scarf,
        0,
        0,
        Math.sin(ph * 0.5 + i) * 0.2,
      );
  }
  if (o.pack) {
    b(-1.05, 0, base + 0.6 + up, 1.0, 1.7, 2.1, [0.23, 0.21, 0.19], 0.08);
    b(-1.05, 0, base + 2.7 + up, 0.8, 2.1, 0.5, [0.33, 0.31, 0.28]);
  }
  // 名のある人は、真上から見た輪郭で分かるように持ち物を変える
  const B = base + up;
  switch (o.gear) {
    case "pilot":
      for (const q of [-1, 1]) b(-0.1, q * 1.5, B + 1.7, 1.7, 0.9, 0.9, [0.92, 0.92, 0.9], 0.2);
      b(-1, 0, B + 0.7, 0.8, 1.5, 1.7, [0.3, 0.31, 0.33], 0.1);
      break;
    case "radio": {
      const p: C = [0.86, 0.82, 0.72];
      for (const q of [-1, 1]) {
        b(0.05, q * 0.85, B + 2.7, 0.95, 0.55, 0.95, [0.13, 0.13, 0.14]);
        for (let i = 0; i < 2; i++)
          b(
            -1.3 - i * 1.7,
            q * (0.8 + i * 0.3),
            Math.max(0.2, B + 1.9 - i * 1.7),
            2.1,
            0.75,
            0.3,
            p,
            0,
            0,
            -q * 0.12,
          );
      }
      b(0.05, 0, B + 3.8, 0.4, 1.7, 0.25, [0.13, 0.13, 0.14]);
      b(0.05, 0, B + 2.2, 1.7, 1.8, 0.6, p, 0.1);
      b(-0.2, -1.05, B + 3.2, 0.16, 0.16, 3.4, [0.6, 0.6, 0.6]);
      break;
    }
    case "bale":
      b(-2.1, 0, B + 0.2, 2.7, 4.3, 3.9, [0.34, 0.27, 0.2], 0.1);
      b(-2.1, 0, B + 4.1, 2.2, 5.2, 1.1, [0.52, 0.45, 0.34], 0.1);
      for (const q of [-1.2, 1.2]) b(-2.1, q, B + 0.1, 2.9, 0.3, 5.2, [0.14, 0.12, 0.11]);
      b(-2.2, 2.8, B + 1.2, 1.2, 0.9, 1.6, [0.5, 0.5, 0.52], 0.2);
      b(-2, -2.7, B + 0.8, 0.9, 0.9, 1.8, [1, 0.62, 0.3], 0.2, 0.7);
      b(0, 0, B + 0.2, 1.9, 2.7, 1.8, co, 0.1);
      break;
    case "wrench":
      b(0.7, 0, B + 1.7, 1.7, 2.1, 1.1, co, 0.1);
      b(0.9, 0, B + 3.5, 1.5, 1.6, 0.28, [0.78, 0.6, 0.25], 0.1);
      b(1.25, 0, B + 3.1, 0.4, 1.2, 0.8, [0.1, 0.1, 0.11]);
      b(-0.6, 0.2, B + 2.6, 0.55, 7.4, 0.5, [0.64, 0.65, 0.67], 0, 0, 0.35);
      for (const q of [-0.38, 0.38])
        b(-1.9 + q, 3.6, B + 2.5, 0.5, 1.5, 0.7, [0.64, 0.65, 0.67], 0, 0, 0.35);
      b(1.6, -1.2, B, 0.5, 0.5, 0.7, [1, 0.6, 0.25], 0, 0.9);
      break;
    case "books":
      b(0, 0, 0.1, 2.0, 2.3, base + 0.8, co, 0.22);
      for (let i = 0; i < 5; i++)
        b(
          1.75 + (i % 2) * 0.12,
          ((i % 3) - 1) * 0.1,
          B + 0.3 + i * 0.62,
          1.5,
          2.1 - (i % 2) * 0.3,
          0.56,
          i % 2 ? [0.62, 0.56, 0.44] : [0.36, 0.17, 0.13],
          0,
          0,
          ((i % 3) - 1) * 0.12,
        );
      b(-0.7, 0, B + 3.1, 0.8, 0.8, 0.8, o.hood ?? co, 0.2);
      break;
    case "cook":
      b(0.1, 0, B + 3.7, 1.7, 1.7, 1.3, [0.9, 0.88, 0.82], -0.15);
      b(0.8, 0, B - 1.6, 0.3, 2.1, 3.4, [0.88, 0.85, 0.78], 0.05);
      b(0, 0, B + 0.3, 1.9, 2.8, 1.7, co, 0.1);
      b(2.2, 1.6, B + 1.5, 2.6, 0.24, 0.24, [0.62, 0.62, 0.64]);
      b(3.5, 1.6, B + 1.1, 0.8, 0.8, 0.5, [0.62, 0.62, 0.64]);
      break;
    case "crutch":
      for (const q of [-1, 1]) {
        b(0.5, q * 1.9, 0, 0.28, 0.28, B + 1.5, [0.6, 0.5, 0.36], 0, 0, 0);
        b(0.5, q * 1.8, B + 1.4, 0.4, 0.9, 0.3, [0.6, 0.5, 0.36]);
      }
      b(-0.1, 0, B - 0.3, 2.1, 2.7, 2.6, [0.66, 0.6, 0.46], 0.3);
      for (const z of [0.3, 1.2])
        b(-0.1, 0, B - 0.3 + z, 2.15, 2.75, 0.28, [0.42, 0.18, 0.13], 0.05);
      break;
    case "umbrella":
      b(0, 0, 0.3, 1.7, 2.0, base + 1, co, -0.1);
      b(0.3, 0.5, B + 1, 0.2, 0.2, 5.4, [0.5, 0.5, 0.5]);
      for (let i = 0; i < 4; i++)
        b(0.3, 0.5, B + 5.2, 6.6, 2.75, 0.45, [0.1, 0.1, 0.115], 0.1, 0, i * 0.785);
      for (let i = 0; i < 4; i++)
        b(0.3, 0.5, B + 5.62, 6.3, 0.14, 0.12, [0.56, 0.56, 0.58], 0, 0, i * 0.785);
      b(0.3, 0.5, B + 5.6, 0.5, 0.5, 0.9, [0.75, 0.74, 0.72], 0.3);
      b(1.2, -1.5, B - 1, 0.7, 1.7, 1.4, [0.3, 0.2, 0.13]);
      break;
    case "cane":
      b(1.7, 1.2, 0, 0.24, 0.24, B + 1.4, [0.5, 0.4, 0.28]);
      b(0.4, 0, B - 0.9, 2.6, 2.6, 0.9, [0.45, 0.2, 0.15], 0.1);
      break;
    case "owl":
      b(-0.3, 0, 0.2, 2.2, 2.6, base + 0.9, co, 0.15);
      for (const q of [-1, 1]) {
        b(-0.2, q * 1.0, B + 2.2, 1.6, 0.5, 1.7, co, 0, 0, q * 0.3);
        b(0, q * 0.55, B + 3.6, 0.4, 0.35, 1.1, [0.5, 0.48, 0.45], 0.5);
      }
      b(0.4, -1.6, B + 0.2, 1.2, 1.1, 1.2, [0.34, 0.33, 0.36], 0.25);
      b(0.95, -1.6, B + 0.7, 0.15, 0.7, 0.3, [1, 0.25, 0.15], 0, 0.8);
      break;
  }
  if (o.lamp) {
    b(1.35, 1.2, base + 0.1, 0.5, 0.5, 0.8, [1, 0.74, 0.42], 0, 1);
    r.addLight(x + c * 1.4, y + s * 1.4, z + 3, 22, 0.42, 0.27, 0.13);
  }
}
