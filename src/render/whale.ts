import { itemAt } from "../core/collections";
// ハクゲイ。奈落を泳ぐ、街より長い設備。役割の違う区画の連なりが、離れて見ると鯨になる
import type { Renderer, Batch } from "./gl";
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  TAU = Math.PI * 2;
type C = [number, number, number];
type V3 = [number, number, number];
const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** 面を格子で張る。法線は隣との差から */
function skin(
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  uv: (u: number, v: number) => [number, number],
  part: number,
  flip = false,
): number[] {
  const o: number[] = [],
    P = (i: number, j: number) => at(i / nu, j / nv),
    N = (i: number, j: number): V3 => {
      const e = 0.35,
        a = at(Math.min(1, (i + e) / nu), j / nv),
        b = at(Math.max(0, (i - e) / nu), j / nv),
        c = at(i / nu, Math.min(1, (j + e) / nv)),
        d = at(i / nu, Math.max(0, (j - e) / nv)),
        x: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        y: V3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n: V3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      const l = Math.hypot(...n) || 1,
        k = flip ? -1 : 1;
      n = [(n[0] / l) * k, (n[1] / l) * k, (n[2] / l) * k];
      return n;
    };
  const pt: V3[] = [],
    nm: V3[] = [],
    tx: [number, number][] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      pt.push(P(i, j));
      nm.push(N(i, j));
      tx.push(uv(i / nu, j / nv));
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j,
        b = a + nv + 1;
      for (const k of [a, b, a + 1, a + 1, b, b + 1])
        o.push(...itemAt(pt, k), ...itemAt(nm, k), ...itemAt(tx, k), part);
    }
  return o;
}
/** 平たいひれ。根から先へ薄くなる */
const paddle = (
  span: number,
  root: number,
  line: (e: number) => [number, number, number],
  thick: number,
  q: number,
  part = 0,
): number[] =>
  skin(
    22,
    16,
    (s, t) => {
      const a = t * TAU,
        [mid, chord, lift] = line(s),
        c = Math.cos(a),
        T = thick * (1 - s * 0.86);
      return [
        mid + c * chord * 0.5,
        q * (root + s * span),
        lift + pw(Math.sin(a), 0.8) * T * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - c * c))),
      ];
    },
    (s, t) => [line(s)[0] + Math.cos(t * TAU) * line(s)[1] * 0.5, s * span + root],
    part,
    q > 0,
  );
export const MESH = {
  // 夜鷹。細く反った翼と、長い尾
  bird: () =>
    new Float32Array([
      ...skin(
        22,
        12,
        (u, v) => {
          const x = 52 - u * 104,
            R =
              12 *
                Math.sqrt(Math.max(0.001, Math.sin(Math.min(1, u * 1.15 + 0.06) * Math.PI))) *
                (u > 0.6 ? 1 - (u - 0.6) * 0.9 : 1) +
              0.4,
            a = v * TAU;
          return [x, Math.cos(a) * R, Math.sin(a) * R * 0.75];
        },
        (u, v) => [u * 104, v * 30],
        3,
        false,
      ),
      ...skin(
        8,
        10,
        (s, t) => {
          const a = t * TAU,
            w = 7 + s * 15;
          return [
            -40 - s * 46 + (1 - Math.abs(Math.cos(a))) * s * 4,
            Math.cos(a) * w,
            Math.sin(a) * 1.4 + 1,
          ];
        },
        (s, t) => [s * 46 + 300, Math.cos(t * TAU) * 20],
        3,
        false,
      ),
      ...[1, -1].flatMap((q) =>
        paddle(
          158,
          6,
          (e) => [
            22 + 22 * Math.sin(Math.min(1, e * 2.6) * 1.57) - 92 * Math.max(0, e - 0.3) ** 1.25,
            42 * (1 - e ** 2.6 * 0.9) + 2,
            5 * Math.sin(e * 2),
          ],
          5,
          q,
          3,
        ),
      ),
    ]),
};
// ================= 区画 =================
const G = (k: number, w = 0): C => [k * (1 + w), k * (1.005 + w * 0.4), k * (1.02 - w)],
  OR: C = [1, 0.4, 0.14],
  WH: C = [0.92, 0.95, 1];
const h1 = (i: number, k = 0) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5) % 1;
/** 区画の長さと幅。0 頭 / 1 砲 / 2 倉庫 / 3 炉 / 4 砲と放熱板 / 5 炉 / 6 肋骨 / 7 砲 / 8 炉 / 9 倉庫 / 10-12 管 / 13 推進板 */
const LS = [340, 330, 330, 330, 330, 330, 330, 320, 320, 310, 290, 280, 260, 240],
  WS = [580, 610, 620, 620, 615, 605, 590, 570, 540, 490, 410, 320, 230, 170],
  N = LS.length;
export const HALF = LS.reduce((a, b) => a + b, 0) / 2;
/** 背の歩ける幅の半分 */ export const SIDE = 205;
/** 区画の中心の、胴に沿った位置 */
const centers = LS.map((L, i) => HALF - LS.slice(0, i).reduce((a, b) => a + b, 0) - L / 2);
const center = (index: number) => itemAt(centers, index);
/** 肋骨の区画で、床が抜けている範囲 [始, 終, 内, 外] */
export const BAY: [number, number, number, number] = [center(6) - 118, center(6) + 118, 64, 196];
class Seg {
  c: number;
  s: number;
  k = 1;
  constructor(
    public r: Renderer,
    public B: Batch,
    public x: number,
    public y: number,
    public a: number,
    public z: number,
    public w: number,
    public L: number,
    public i: number,
    public fl = 0,
  ) {
    this.c = Math.cos(a);
    this.s = Math.sin(a);
  }
  p(f: number, q: number): [number, number] {
    return [this.x + f * this.c - q * this.s, this.y + f * this.s + q * this.c];
  }
  b(
    f: number,
    q: number,
    h: number,
    l: number,
    w: number,
    d: number,
    c: C,
    m = 1,
    e = 0,
    tp = 0,
    yaw = 0,
    lean = 0,
    sd = -1,
  ) {
    const [x, y] = this.p(f, q);
    if (e) {
      e *= this.k;
      if (this.k < 0.05) c = [0.1, 0.1, 0.1];
    }
    this.r.box(
      this.B,
      x,
      y,
      this.z + h,
      l,
      w,
      d,
      this.a + yaw,
      tp,
      c[0],
      c[1],
      c[2],
      m,
      e || -this.fl,
      sd < 0 ? h1(this.i * 7 + f * 0.13 + q * 0.07) : sd,
      lean,
    );
  }
  glow(f: number, q: number, h: number, R: number, k: number, c: C = OR) {
    k *= this.k;
    if (k < 0.02) return;
    const [x, y] = this.p(f, q);
    this.r.s(1, x, y, this.z + h, R, R, 0, c[0], c[1], c[2], k);
    if (this.z > -60)
      this.r.l(x, y, 10, R * 1.2, c[0] * k * 0.55, c[1] * k * 0.55, c[2] * k * 0.55);
  }
  smoke(f: number, q: number, h: number, t: number, k = 1) {
    if (this.k < 0.3) return;
    const [x, y] = this.p(f, q);
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.16 + i / 4 + Math.abs(f) * 0.01) % 1;
      this.r.s(
        7,
        x - this.c * u * 150 + u * 40,
        y - this.s * u * 150,
        this.z + h + u * 110,
        (13 + u * 48) * k,
        (13 + u * 48) * k,
        u + i,
        0.3,
        0.3,
        0.31,
        0.38 * (1 - u) * Math.min(1, u * 7),
        i * 0.21,
      );
    }
  }
}
/** 掘削機の刃の筒。前を向いて回る */
function drum(o: Seg, f: number, R: number, W: number, h: number, t: number) {
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * 0.5 * o.k,
      F = f + Math.cos(a) * R,
      H = h + Math.sin(a) * R;
    if (Math.sin(a) < -0.5) continue;
    o.b(F, 0, H - 12, 58, W, 24, G(0.2 + 0.1 * (i % 2)), 3);
    for (let j = 0; j < 9; j++) {
      const q = ((j - 4) * W) / 9 + ((i % 2) * W) / 18;
      o.b(F + Math.cos(a) * 16, q, H - 8 + Math.sin(a) * 22, 26, 17, 24, G(0.66, 0.05), 0, 0, 0.55);
    }
  }
  for (const s of [-1, 1]) {
    o.b(f - 60, s * (W / 2 + 24), h - R * 0.8, R * 2.3, 40, R * 1.6, G(0.6), 1);
    o.b(f, s * (W / 2 + 47), h - 40, 90, 10, 90, G(0.24), 3);
  }
}
/** 継ぎ目。蛇腹と、伸び縮みする軸 */
const joint = (o: Seg, w: number, d: number) => {
  const L = o.L;
  for (let k = 0; k < 3; k++)
    o.b(-L / 2 + 6 - k * 10, 0, -d + 20, 6, w * 0.8, d - 30, G(k % 2 ? 0.12 : 0.22), 3);
  o.b(-L / 2, 0, -16, 34, Math.min(SIDE * 2, w * 0.74), 15, G(0.2), 3);
  for (const s of [-1, 1]) {
    o.b(-L / 2, s * w * 0.3, -9, 78, 15, 11, G(0.44), 0);
    o.b(-L / 2, s * w * 0.3, -7, 104, 7, 7.4, G(0.7), 0);
  }
  o.b(-L / 2 - 4, 0, -d + 50, 12, w * 0.7, d - 90, OR, 3, 0.45);
};
/** 殻。真ん中の一段高い背が歩ける所、両脇は低い肩 */
function hull(o: Seg, d: number, k: number, hasBay: boolean) {
  const w = o.w,
    L = o.L - 30,
    D = Math.min(SIDE * 2, w * 0.74);
  if (!hasBay) {
    o.b(0, 0, -54, L, D, 54, G(k * 1.2), 1);
    o.b(0, 0, -122, L - 6, w * 0.97, 70, G(k * 0.86), 1);
    o.b(0, 0, -d, L, w, d - 120, G(k * 0.66), 1);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      if (!hasBay)
        o.b(((j - 2) * L) / 5, s * (w * 0.5 + 3), -d * 0.62, L / 7, 8, d * 0.3, G(k * 0.5), 3);
      if (!hasBay) o.b(((j - 2) * L) / 5, s * (w * 0.5 + 8), -d * 0.5, 12, 3, 9, OR, 3, 0.9);
    }
    for (let j = 0; j < 4; j++)
      o.b(((j - 1.5) * L) / 4, s * (D / 2 - 9), 0, 18, 5, 2.4, OR, 3, 0.85);
    o.b(0, s * (D / 2 - 2), 0, L, 3, 5, G(0.22), 3);
    if (!hasBay) {
      o.b(0, s * (D / 2 + 16), -52, L, 14, 14, G(0.5, 0.06), 0);
      o.b(0, s * (D / 2 + 36), -52, L * 0.9, 9, 9, G(0.34), 0);
    }
  }
}
/** 背骨と肋骨。あいだから、抱えた熱の箱が見える */
function bay(o: Seg, t: number) {
  const w = o.w,
    L = o.L;
  for (const s of [-1, 1]) {
    o.b(0, s * 52, -44, L, 16, 30, G(0.5), 0);
    o.b(0, s * 52, -150, L, 14, 18, G(0.36), 0);
    for (const e of [-1, 1]) o.b(e * (L / 2 - 24), s * 130, -42, 34, 152, 42, G(0.7), 1);
  }
  for (let j = 0; j < 7; j++)
    o.b(((j - 3) * L) / 7, 0, -13, L / 7 - 5, 126, 13, G(0.62 + (j % 2) * 0.06), 1);
  for (let j = 0; j < 4; j++)
    o.b(((j - 1.5) * L) / 4, 0, -120, 10, 100, 12, G(0.4), 0, 0, 0, j % 2 ? 0.7 : -0.7);
  for (const s of [-1, 1])
    for (let e = 0; e < 4; e++)
      for (let j = 0; j < 7; j++) {
        const u = j / 6,
          q = 62 + (w * 0.5 - 40) * Math.sin(u * 1.75),
          H = -26 - 320 * u ** 1.9;
        o.b(
          (e - 1.5) * 58 - u * 14,
          s * q,
          H - 26,
          22 - j,
          w * 0.11,
          40,
          G(0.8 - u * 0.16),
          1,
          0,
          0.06,
          0,
          0,
          0.1 + j * 0.1,
        );
      }
  for (let u = 0; u < 4; u++)
    for (let v = 0; v < 4; v++) {
      if (h1(u * 5 + 3, v) < 0.08) continue;
      const f = (u - 1.5) * 72,
        q = (v - 1.5) * 118;
      o.b(f, q, -300, 56, 88, 74, G(0.36), 5);
      for (const e of [18, 48])
        o.b(f, q, -300 + e, 57, 89, 5.5, OR, 3, 0.8 + 0.15 * Math.sin(t * 2 + u + v));
    }
  for (const s of [-1, 1]) o.glow(0, s * 130, -200, 230, 0.42);
}
/** 放熱板 */
const fins = (o: Seg, t: number) => {
  for (const s of [-1, 1])
    for (let j = 0; j < 9; j++) {
      const f = 130 - j * 36,
        l = 470 - Math.abs(j - 2.4) * 44,
        X = f - l * 0.34,
        Q = s * (o.w * 0.46 + l * 0.42);
      o.b(X, Q, -170 - j * 3, 24, l, 9, G(0.62 - j * 0.015), 5, 0, 0, s * 0.62);
      o.b(
        X + 6,
        Q,
        -161 - j * 3,
        4,
        l * 0.9,
        2.5,
        [1, 0.24, 0.1],
        3,
        0.42 + 0.14 * Math.sin(t * 2 - j),
        0,
        s * 0.62,
      );
    }
};
const crane = (o: Seg, q: number, t: number) => {
  const u = 0.5 + Math.sin(t * 0.22 + q) * 0.35,
    s = Math.sign(q);
  for (let j = 0; j < 7; j++)
    o.b(
      -40 + j * 30 * Math.cos(u),
      q + s * j * 24 * Math.sin(u),
      56 + j * 4,
      32,
      11,
      11,
      G(0.5, 0.1),
      0,
      0,
      0,
      s * u,
    );
  o.b(-40, q, -52, 34, 34, 126, G(0.32), 0);
};
/** 熱槽の一箱 */
const vat = (o: Seg, f: number, q: number, l = 42, w = 58, h = 34) => {
  o.b(f, q, 0, l, w, h, G(0.46), 5);
  for (const e of [0.22, 0.62]) o.b(f, q, h * e, l + 1.2, w + 1.2, 4, OR, 3, 0.75);
};
const stack = (o: Seg, f: number, q: number, t: number, z = 0, h = 92) => {
  o.b(f, q, z, 46, 46, h, G(0.44, 0.06), 1, 0, 0.22);
  o.b(f, q, z + h - 4, 42, 42, 7, G(0.15), 3);
  o.b(f, q, z + h * 0.3, 48, 48, 5, OR, 3, 0.35, 0.16);
  o.smoke(f, q, z + h + 6, t);
};
/** 背の上の物。戦うときは当たり判定になる [胴に沿った位置, 横, 長さ, 幅, 高さ, 種類] */
export const TOP: [number, number, number, number, number, "stack" | "vat" | "duct"][] = [
  [center(3) + 112, -160, 46, 46, 92, "stack"],
  [center(3) - 112, 160, 46, 46, 92, "stack"],
  [center(4) - 96, -128, 60, 40, 28, "duct"],
  [center(4) + 104, -96, 40, 74, 28, "duct"],
  [center(5) + 110, 160, 46, 46, 92, "stack"],
  [center(5) - 110, -160, 46, 46, 92, "stack"],
  [center(7) + 104, 118, 40, 74, 28, "duct"],
  [center(7) - 104, 126, 42, 58, 34, "vat"],
  [center(7) - 104, 60, 42, 58, 34, "vat"],
  [center(8) + 106, -160, 46, 46, 92, "stack"],
  [center(8) - 106, 158, 46, 46, 92, "stack"],
  [center(9) - 70, -126, 42, 58, 34, "vat"],
  [center(9) - 70, -62, 42, 58, 34, "vat"],
  [center(9) - 18, -126, 42, 58, 34, "vat"],
  [center(9) - 96, 128, 42, 58, 34, "vat"],
];
/** 砲と炉の置き場所 [位置, 横, 炉か] */
export const POST: [number, number, boolean][] = [
  [center(3), 0, true],
  [center(4), 62, false],
  [center(5), 0, true],
  [center(7), -72, false],
  [center(8), 0, true],
  [center(9) + 60, 78, false],
];
/** cx,cy: 胴の中心 a: 向き z(f): 背の高さ out: 尾から数えて消えた割合 deck: 背で戦うとき roll: 傾き */
export function body(
  r: Renderer,
  cx: number,
  cy: number,
  a: number,
  z: (f: number) => number,
  t: number,
  out: number,
  deck = false,
  roll = 0,
) {
  const B = r.fort;
  r.axle(0, cx, cy, Math.cos(a), Math.sin(a), 0, roll);
  let x = cx + Math.cos(a) * HALF,
    y = cy + Math.sin(a) * HALF,
    q = a;
  for (let i = 0; i < N; i++) {
    const L = itemAt(LS, i),
      w = itemAt(WS, i),
      mid = center(i);
    q =
      a +
      (deck
        ? i > 9
          ? Math.sin(t * 0.8 - i * 0.5) * 0.05 * (i - 9)
          : 0
        : Math.sin(i * 0.55 - t * 0.5) * 0.032 * i);
    const mx = x - (Math.cos(q) * L) / 2,
      my = y - (Math.sin(q) * L) / 2,
      Z = z(mid);
    x -= Math.cos(q) * L;
    y -= Math.sin(q) * L;
    if (!r.vis(mx, my, 640, Z)) continue;
    const o = new Seg(r, B, mx, my, q, Z, w, L, i),
      d = 350 - i * 14,
      k = 0.78 - h1(i, 2) * 0.12,
      D = Math.min(SIDE * 2, w * 0.74),
      rib = i === 6;
    o.k =
      cl(((N - i) / N - out) * N, 0, 1) * (out >= 1 ? 0 : 1) * (0.9 + 0.1 * Math.sin(t * 2 - i));
    hull(o, d, k, rib);
    if (i < N - 1) joint(o, Math.min(w, itemAt(WS, i + 1)), d);
    if (i === 0) {
      drum(o, L / 2 + 74, 132, w * 0.86, -150, t);
      for (const s of [-1, 1]) {
        o.b(70, s * 150, 0, 110, 74, 44, G(0.42), 1);
        o.b(60, s * 150, 44, 60, 50, 14, G(0.52), 5);
        for (let j = 0; j < 4; j++) o.b(127, s * (124 + j * 17), 12, 7, 13, 18, WH, 3, 1.2);
        o.glow(165, s * 150, 26, 150, 0.5, WH);
      }
      for (let j = 0; j < 3; j++) o.b(-110 + j * 40, 0, 0, 14, 120 - j * 20, 2, G(0.3), 3);
      if (!deck) {
        o.b(-60, 0, 0, 110, 130, 62, G(0.52), 1);
        o.b(-60, 0, 62, 74, 84, 30, G(0.58), 1);
        o.b(-90, 26, 92, 6, 6, 84, G(0.2), 3);
      }
    } else if (i === 1) {
      cannon(o, 40, -98, 0.2 + Math.sin(t * 0.3) * 0.3, 1.2);
      cannon(o, -60, 96, -0.2 + Math.sin(t * 0.25) * 0.3, 1.2);
    } else if (i === 2) {
      for (let u = 0; u < 5; u++)
        for (let v = 0; v < 5; v++)
          if (v !== 2 && h1(u * 9 + v, i) > 0.15) vat(o, (u - 2) * 56, (v - 2) * 78);
      o.b(0, 0, 58, 16, D * 0.98, 14, G(0.52, 0.1), 0);
      for (const s of [-1, 1]) o.b(0, s * D * 0.47, 0, 18, 12, 64, G(0.38), 0);
      o.b(0, Math.sin(t * 0.3) * 120, 40, 40, 40, 24, G(0.24), 0);
    } else if (rib) bay(o, t);
    else if (i === 4) {
      fins(o, t);
    } else if (i >= 10 && i < 13) {
      for (let j = 0; j < 4; j++)
        o.b(
          (j - 1.5) * 60,
          (h1(i, j) - 0.5) * D * 0.4,
          0,
          42,
          34 + h1(i, j + 5) * 30,
          12 + h1(i, j + 9) * 24,
          G(0.42 + h1(i, j) * 0.14),
          1,
        );
      for (const s of [-1, 1]) o.b(0, s * D * 0.3, 0, L, 12, 12, G(0.5, 0.06), 0);
    }
    if (i === 7) for (const s of [-1, 1]) crane(o, s * (w * 0.5 - 24), t);
    if (!deck) {
      for (const [f, qq, , , , T] of TOP)
        if (Math.abs(f - mid) < L / 2) {
          if (T === "stack") stack(o, f - mid, qq, t);
          else if (T === "vat") vat(o, f - mid, qq);
          else o.b(f - mid, qq, 0, 60, 44, 28, G(0.5), 5);
        }
      for (const [f, qq, gl] of POST)
        if (Math.abs(f - mid) < L / 2) {
          if (gl) grate(o, f - mid, qq, 1, t);
          else cannon(o, f - mid, qq, Math.sin(t * 0.3 + i) * 0.5, 1.15);
        }
    }
    if (i === 13) plates(o, t);
  }
}
/** 推進板。何枚もの板がずれて並び、尾びれの形になる */
const plates = (o: Seg, t: number) => {
  for (const s of [-1, 1])
    for (let j = 0; j < 6; j++) {
      const e = j / 5,
        Z = -96 + Math.sin(t * 0.8 - e) * 26 * e;
      o.b(-150 - j * 26, s * (62 + j * 74), Z, 210 - j * 24, 68, 24, G(0.72 - j * 0.02), 1);
      o.b(-150 - j * 26, s * (62 + j * 74), Z + 24, 150 - j * 20, 40, 6, G(0.52), 5);
      o.b(-255 - j * 14, s * (62 + j * 74), Z + 5, 8, 50, 12, OR, 3, 1);
      o.b(-130 - j * 26, s * (99 + j * 74), Z + 4, 60, 10, 12, G(0.2), 3);
    }
};
/** 二連の砲 */
function cannon(o: Seg, f: number, q: number, a: number, k: number, rec = 0, dead = false) {
  const [x, y] = o.p(f, q),
    A = o.a + a,
    c = Math.cos(A),
    s = Math.sin(A),
    B = (
      u: number,
      v: number,
      z: number,
      l: number,
      w: number,
      d: number,
      K: C,
      m = 3,
      e = 0,
      tp = 0.08,
    ) =>
      o.r.box(
        o.B,
        x + u * c - v * s,
        y + u * s + v * c,
        o.z + z,
        l,
        w,
        d,
        A,
        tp,
        K[0],
        K[1],
        K[2],
        m,
        e || -o.fl,
        0.4,
      );
  o.b(f, q, 0, 66 * k, 66 * k, 6, G(0.24), 3, 0, 0, 0.4);
  if (dead) {
    B(0, 0, 6, 46 * k, 42 * k, 9, G(0.13));
    B(30 * k, 9, 7, 44 * k, 7, 7, G(0.12));
    return;
  }
  B(-6 * k, 0, 6, 50 * k, 48 * k, 17 * k, G(0.6), 5);
  B(-14 * k, 0, 6 + 17 * k, 26 * k, 30 * k, 6, G(0.48), 5);
  B(20 * k, 0, 6, 14 * k, 34 * k, 13 * k, G(0.4));
  for (const e of [-11, 11]) {
    B((50 - rec * 9) * k, e * k, 6 + 5 * k, 56 * k, 7 * k, 7 * k, G(0.18));
    B((76 - rec * 9) * k, e * k, 6 + 4 * k, 9 * k, 10 * k, 9 * k, G(0.42));
  }
  B(12 * k, 0, 7 + 15 * k, 4, 18 * k, 3, [1, 0.2, 0.1], 3, 1);
}
/** 炉の格子。蓋が開いているあいだだけ、奥が見える */
function grate(o: Seg, f: number, q: number, open: number, t: number, dead = false) {
  const g = dead ? 0 : open * (1 + 0.15 * Math.sin(t * 9));
  o.b(f, q, 0, 178, 176, 3, G(0.17), 3);
  o.b(f, q, 1, 162, 160, 3, dead ? G(0.06) : OR, 3, dead ? 0 : 0.1 + g * 0.85);
  for (let j = 0; j < 7; j++) {
    const k = dead ? 0.4 : open;
    o.b(
      f + (j - 3) * 24,
      q,
      3 + k * 5,
      22 - k * 13,
      164,
      4 + k * 9,
      G(0.58 - (j % 2) * 0.06),
      0,
      0,
      0.04,
    );
  }
  for (const s of [-1, 1])
    for (const e of [-1, 1]) o.b(f + s * 88, q + e * 86, 0, 14, 14, 15, G(0.4), 0);
  if (dead) return;
  o.glow(f, q, 14, 130 + 90 * open, 0.16 + 0.34 * g);
}
const at = (r: Renderer, x: number, y: number, z: number, a: number, fl = 0) =>
  new Seg(r, r.fort, x, y, a, z, 0, 0, 5, fl);
export const gun = (
  r: Renderer,
  x: number,
  y: number,
  a: number,
  aim: number,
  rec: number,
  fl: number,
  dead: boolean,
) => cannon(at(r, x, y, 0, a, fl), 0, 0, aim - a, 1.0, rec, dead);
export const gill = (
  r: Renderer,
  x: number,
  y: number,
  a: number,
  open: number,
  t: number,
  fl: number,
  dead: boolean,
) => grate(at(r, x, y, 0, a, fl), 0, 0, open, t, dead);
export function block(
  r: Renderer,
  x: number,
  y: number,
  a: number,
  kind: string,
  l: number,
  w: number,
  h: number,
  t: number,
) {
  const o = at(r, x, y, 0, a);
  if (kind === "stack") stack(o, 0, 0, t);
  else if (kind === "vat") vat(o, 0, 0, l, w, h);
  else {
    o.b(0, 0, 0, l, w, h, G(0.52), 5);
    o.b(0, 0, h, l * 0.7, w * 0.7, 5, G(0.36), 3);
    for (const s of [-1, 1]) o.b(s * l * 0.3, 0, h * 0.3, 4, w + 1.5, 6, G(0.24), 3);
  }
}
/** 下から街を削る頭。刃の輪が回り、絞りが開くと喉が見える z: 縁の高さ gape: 開き */
export function bite(
  r: Renderer,
  x: number,
  y: number,
  z: number,
  yaw: number,
  gape: number,
  hurt: number,
  broke: boolean,
  t: number,
) {
  const B = r.fort2;
  r.axle(1, x, y, 1, 0, 0, 0);
  const b = (
    R: number,
    a: number,
    h: number,
    l: number,
    w: number,
    d: number,
    c: C,
    m = 1,
    e = 0,
    tp = 0,
    yw = 0,
    lean = 0,
  ) =>
    r.box(
      B,
      x + Math.cos(a) * R,
      y + Math.sin(a) * R,
      z + h,
      l,
      w,
      d,
      a + yw,
      tp,
      c[0],
      c[1],
      c[2],
      m,
      e || -hurt,
      h1(a * 9 + h),
      lean,
    );
  for (let i = 0; i < 12; i++) {
    const a = yaw + (i / 12) * TAU,
      k = 0.7 - h1(i, 3) * 0.16;
    if (broke && i % 5 === 2) continue;
    b(176, a, -900, 38, 100, 880, G(k * 0.8), 1);
    b(180, a, -20, 46, 98, 70, G(k), 1, 0, 0.1);
    b(204, a, -70, 12, 60, 60, G(0.26), 3);
    b(206, a, -40, 8, 14, 10, OR, 3, 0.9);
  }
  const spin = t * (gape > 0.5 ? 3.4 : 1.2) * (broke ? 0.3 : 1);
  for (let i = 0; i < 20; i++) {
    if (broke && h1(i, 5) < 0.35) continue;
    const a = spin + (i / 20) * TAU;
    b(148, a, 28, 34, 26, 30, G(0.24), 3);
    b(144, a, 54, 20, 20, 44, G(0.74, 0.05), 0, 0, 0.75, 0.3, -9);
  }
  for (let i = 0; i < 14; i++) {
    const a = -spin * 0.7 + (i / 14) * TAU;
    b(118, a, 4, 26, 24, 24, G(0.3), 3);
    b(112, a, 24, 15, 15, 30, G(0.66, 0.05), 0, 0, 0.75, 0.3, -7);
  }
  for (let i = 0; i < 8; i++) {
    const a = yaw + (i / 8) * TAU + (1 - gape) * 0.5,
      R = 42 + gape * 84;
    b(R, a, -34 + (i % 2) * 7, 88, 74, 12, G(0.52 - (i % 2) * 0.08), 5, 0, 0, 0.35);
    b(R - 30, a, -21 + (i % 2) * 7, 6, 60, 4, G(0.24), 3);
  }
  if (gape > 0.1) {
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + j * 0.31 + t * 0.5 * (j % 2 ? 1 : -1),
          R = 104 - j * 7;
        b(R, a, -90 - j * 64, 14, R * 0.5, 40, G(0.18), 3);
        if (i % 2) b(R - 9, a, -80 - j * 64, 4, R * 0.4, 12, OR, 3, gape * (0.35 + j * 0.13));
      }
    r.s(1, x, y, z - 420, 170, 170, 0, 1, 0.5, 0.18, 0.8 * gape);
    r.s(1, x, y, z - 60, 220, 220, 0, 1, 0.42, 0.15, 0.32 * gape);
    if (z > -500) r.l(x, y, 20, 300, 0.6 * gape, 0.22 * gape, 0.07 * gape);
  }
}
/** 街の上まで持ち上がる尾。管の区画が三つと推進板。pitch: 0で床に寝る */
export function fluke(
  r: Renderer,
  x: number,
  y: number,
  z: number,
  a: number,
  pitch: number,
  flex: number,
  dark: boolean,
  hurt = 0,
) {
  r.axle(1, x, y, Math.sin(a), -Math.cos(a), z, pitch);
  const c = Math.cos(a),
    s = Math.sin(a);
  (
    [
      [-60, 200, 150],
      [130, 176, 130],
      [300, 160, 112],
    ] as const
  ).forEach(([f, L, w], i) => {
    const o = new Seg(r, r.fort2, x + c * f, y + s * f, a + Math.PI, z + 30, w, L, 11 + i, hurt);
    o.k = dark ? 0 : 1;
    o.b(0, 0, -76, L - 16, w, 50, G(0.52), 1);
    o.b(0, 0, -28, L - 18, w * 0.8, 28, G(0.72), 1);
    for (const e of [-1, 1]) {
      o.b(0, e * w * 0.3, 0, L - 20, 11, 11, G(0.5, 0.06), 0);
      for (let j = 0; j < 3; j++) o.b(((j - 1) * L) / 4, e * w * 0.47, -12, 16, 4, 8, OR, 3, 0.85);
    }
    o.b(0, 0, 0, L * 0.4, w * 0.32, 14 + i * 5, G(0.46), 1);
    o.b(-L / 2, 0, -60, 22, w * 0.7, 50, G(0.2), 3);
    o.b(-L / 2, 0, -14, 40, w * 0.24, 12, G(0.66), 0);
  });
  const o = new Seg(r, r.fort2, x + c * 400, y + s * 400, a + Math.PI, z + 40, 120, 60, 13, hurt);
  o.k = dark ? 0 : 1;
  o.b(-10, 0, -60, 90, 140, 58, G(0.6), 1);
  for (const e of [-1, 1])
    for (let j = 0; j < 6; j++) {
      const u = j / 5,
        Z = -56 + flex * u * u * 0.5;
      o.b(-130 - j * 24, e * (52 + j * 62), Z, 210 - j * 24, 58, 26, G(0.76 - j * 0.025), 1);
      o.b(-120 - j * 24, e * (52 + j * 62), Z + 26, 140 - j * 18, 32, 6, G(0.52), 5);
      o.b(-232 - j * 13, e * (52 + j * 62), Z + 6, 8, 42, 13, OR, 3, 1);
      o.b(-110 - j * 24, e * (83 + j * 62), Z + 4, 54, 9, 13, G(0.2), 3);
    }
  if (!dark) o.glow(-160, 0, 20, 170, 0.25);
}
/** 遠くの奈落を、ただ通り過ぎていく姿 */
export function passing(r: Renderer, t: number, seed: number) {
  const T = 74,
    u = (t + 40 + (seed % 20)) % T;
  if (u > 26) return;
  const a = seed % 2 ? 0.22 : 1.35,
    k = (u / 26 - 0.5) * 9000;
  body(
    r,
    1200 + Math.cos(a) * k,
    1200 + Math.sin(a) * k,
    a,
    (f) => -1750 + Math.sin(f * 0.0016 - t * 0.7) * 90,
    t,
    0,
  );
}
