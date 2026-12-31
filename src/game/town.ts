import { itemAt } from "../core/collections";
import type { AtlasUV } from "../world/shaftmap";
// 地下街と第三塢。機体を降りたヨダカが歩く場所
import type { Renderer } from "../render/gl";
import type { Sound } from "../platform/audio";
import type { Input } from "../platform/input";
import type { Loadout, Slot } from "../content/data";
import { spec } from "../content/data";
import { mech, person } from "../render/models";
import type { Body2 } from "../render/models";
import { Scar } from "../world/scar";
import { rng, World } from "../world/world";
import { body } from "../render/whale";
import { FOLK, LOSS } from "../content/folk";
import type { Talk } from "../content/folk";
type C = [number, number, number];
interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  c: C;
  m: number;
  e: number;
  tp: number;
  yaw: number;
  sd: number;
  ln: number;
}
interface Lamp {
  x: number;
  y: number;
  z: number;
  r: number;
  k: number;
  on: number;
  warm: number;
}
export interface Spot {
  id: string;
  x: number;
  y: number;
  r: number;
  tx: number;
  ty: number;
  h: number;
}
const W = 1000,
  H = 940,
  CELL = 10,
  NX = W / CELL,
  NY = H / CELL;
export const MX = 275,
  MY = 640;
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  ease = (v: number) => {
    v = cl(v, 0, 1);
    return v * v * (3 - 2 * v);
  };
const G = (t: number): C => [t, t * 1.005, t * 1.03],
  WARM: C = [1, 0.66, 0.34],
  RED: C = [1, 0.22, 0.1],
  PALE: C = [0.86, 0.88, 0.9];
const RUST: C = [0.3, 0.235, 0.2],
  CLOTH: C[] = [
    [0.52, 0.48, 0.42],
    [0.38, 0.4, 0.44],
    [0.56, 0.42, 0.33],
    [0.36, 0.38, 0.35],
    [0.64, 0.62, 0.57],
    [0.46, 0.36, 0.38],
  ];
// 歩ける床 x0 y0 x1 y1
type Floor = [number, number, number, number];
type Arms = [[number, number, number], [number, number, number]];
const FLOORS: Floor[] = [
  [120, 500, 430, 800],
  [235, 420, 315, 500],
  [40, 330, 940, 420],
  [640, 420, 860, 500],
  [235, 800, 315, 905],
  [68, 268, 172, 330],
  [190, 268, 304, 330],
  [320, 280, 376, 330],
  [486, 280, 604, 330],
];
export class Town {
  ground: HTMLCanvasElement;
  scar = new Scar(W, H);
  W = W;
  H = H;
  stage = 0;
  done: string[] = [];
  flags: string[] = [];
  x = MX + 34;
  y = MY + 46;
  a = 1.57;
  ph = 0;
  vx = 0;
  vy = 0;
  spots: Spot[] = [];
  near: Spot | null = null;
  private path: [number, number][] = [];
  private want: Spot | null = null;
  onUse = (_s: Spot) => {};
  private st: Box[] = [];
  private lamps: Lamp[] = [];
  private solid: Floor[] = [];
  private grid = new Uint8Array(NX * NY);
  private win: {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    o: number;
    k: number;
    side: number;
  }[] = [];
  private stepD = 0;
  private fit = 0;
  private fitSlot: Slot = "right";
  private oldLo: Loadout | null = null;
  lo!: Loadout;
  paint: [[number, number, number], [number, number, number]] = [
    [0.84, 0.85, 0.87],
    [0.24, 0.27, 0.33],
  ];
  wear = 0;
  private mend = 0;
  gate = 0;
  launch = 0;
  private arm: Arms = [
    [MX - 40, MY - 6, 30],
    [MX + 40, MY - 6, 30],
  ];
  private spark: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    t: number;
    m: number;
  }[] = [];
  private smoke: {
    x: number;
    y: number;
    z: number;
    t: number;
    m: number;
    s: number;
    vx: number;
    a: number;
  }[] = [];
  bow = 0;
  constructor(private snd: Sound) {
    const c = (this.ground = document.createElement("canvas"));
    c.width = c.height = 8;
    const g = c.getContext("2d", { alpha: false })!;
    g.fillStyle = "#00f";
    g.fillRect(0, 0, 8, 8);
  }
  has(n: string) {
    return !n || (n.match(/[a-z]\d/g) || []).every((x) => this.done.includes(x));
  }
  /** 続けて負けた回数 */ lost = 0;
  talk(id: string): Talk | undefined {
    const l = this.lost && LOSS[id];
    if (l && l.length)
      return { need: "x" + this.lost, lines: itemAt(l, Math.min(l.length, this.lost) - 1) };
    return FOLK[id]?.find((t) => this.has(t.need));
  }
  private b(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    c: C | number,
    m = 5,
    e = 0,
    tp = 0,
    yaw = 0,
    ln = 0,
  ) {
    this.st.push({
      x,
      y,
      z,
      w,
      d,
      h,
      c: typeof c === "number" ? G(c) : c,
      m,
      e,
      tp,
      yaw,
      sd: (Math.abs(x * 13 + y * 7 + z * 3) % 97) / 97,
      ln,
    });
  }
  private wall(x0: number, y0: number, x1: number, y1: number, h: number, t: number, z = 0) {
    this.b((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, h, t);
    if (z < 6) this.solid.push([x0, y0, x1, y1]);
  }
  private lamp(x: number, y: number, z: number, r: number, k: number, warm = 1) {
    this.lamps.push({ x, y, z, r, k, on: 1, warm });
    this.b(x, y, z + 1, 0.3, 0.3, 9, 0.1, 3);
    this.b(x, y, z, 2.4, 2.4, 1.6, 0.14, 3, 0, 0.5);
    this.b(x, y, z - 0.7, 1.5, 1.5, 0.8, warm ? [1, 0.78, 0.5] : [0.9, 0.94, 1], 3, 1);
  }
  /** 任務の進みに合わせて街を組み直す */
  build(done: string[], lo: Loadout) {
    this.done = done;
    this.stage = done.length;
    this.lo = lo;
    this.st = [];
    this.lamps = [];
    this.solid = [];
    this.win = [];
    this.spots = [];
    const R = rng(97),
      n = this.stage,
      has = (k: string) => done.includes(k),
      b = this.b.bind(this),
      spot = (id: string, x: number, y: number, r: number, tx = x, ty = y, h = 9) => {
        this.spots.push({ id, x, y, r, tx, ty, h });
      };
    // ---- 第三塢
    this.wall(112, 494, 122, 806, 34, 0.3);
    this.wall(428, 494, 438, 806, 34, 0.3);
    this.wall(112, 490, 236, 500, 15, 0.33);
    this.wall(314, 490, 438, 500, 15, 0.33);
    this.solid.push([120, 797, 236, 830], [314, 797, 430, 830]);
    for (const x of [122, 428])
      for (let i = 0; i < 5; i++) {
        b(x + (x < 200 ? 2 : -2), 520 + i * 62, 0, 7, 9, 46, 0.24);
        b(x + (x < 200 ? 5 : -5), 520 + i * 62, 30, 3, 5, 3, 0.4, 3);
      }
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        b(
          275 + s * (45 + i * 5),
          500.4,
          9,
          2.6,
          0.5,
          4,
          i % 2 ? [0.62, 0.6, 0.55] : [0.12, 0.12, 0.12],
          3,
        );
    b(250, 803, -2, 262, 4, 3, 0.4);
    b(MX, MY, 0, 74, 66, 1.4, 0.33);
    b(MX, MY, 1.4, 58, 50, 0.5, 0.27);
    for (const [x, y] of [
      [-38, -34],
      [38, -34],
      [-38, 34],
      [38, 34],
    ] as const)
      b(MX + x, MY + y, 0, 6, 6, 5, 0.2, 5, 0, 0.2);
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1])
        b(MX - 32 + i * 9, MY + s * 33.6, 1.45, 4.5, 1.6, 0.2, [0.66, 0.6, 0.46], 3);
    for (const s of [-1, 1]) {
      b(MX + s * 12, 730, 0.05, 1.6, 140, 0.5, 0.5, 5);
      b(MX + s * 40, MY - 6, 0, 11, 11, 7, 0.26);
      this.solid.push([MX + s * 40 - 6, MY - 12, MX + s * 40 + 6, MY]);
    }
    if (this.flags.includes("spare") && has("m5")) this.solid.push([380, 690, 416, 722]);
    this.solid.push([MX - 17, MY - 15, MX + 17, MY + 15]);
    // 天井の走行梁(細く、視界を塞がない)
    for (const x of [140, 410]) b(x, 645, 74, 4, 300, 5, 0.22);
    b(275, 540, 80, 276, 5, 6, 0.25);
    for (let i = 0; i < 5; i++)
      b(170 + i * 50, 540, 58 - (i % 2) * 12, 0.5, 0.5, 22 + (i % 2) * 12, 0.1, 3);
    // 部品棚と工具
    for (let i = 0; i < 4; i++) {
      const y = 530 + i * 40;
      b(131, y, 0, 13, 32, 2, 0.2);
      b(131, y, 13, 13, 32, 1.2, 0.2);
      b(131, y - 15, 0, 13, 1.4, 25, 0.17);
      b(131, y + 15, 0, 13, 1.4, 25, 0.17);
      for (let k = 0; k < 3; k++) {
        b(
          131 + R() * 2,
          y - 9 + k * 9,
          2,
          8,
          4 + R() * 3,
          3 + R() * 5,
          0.2 + R() * 0.3,
          0,
          0,
          0.1,
          R() - 0.5,
        );
        if (R() < 0.8)
          b(
            132,
            y - 9 + k * 9,
            14.2,
            16 * (0.5 + R() * 0.4),
            2.4 + R() * 2,
            2.6 + R() * 2,
            0.16 + R() * 0.2,
            0,
            0,
            0,
            R() * 0.4 - 0.2,
          );
      }
    }
    this.solid.push([122, 512, 140, 668]);
    b(404, 640, 0, 20, 44, 8.4, 0.24);
    b(403, 640, 8.4, 22, 46, 0.9, 0.42);
    for (let i = 0; i < 9; i++)
      b(
        396 + R() * 13,
        622 + i * 4.4,
        9.3,
        1 + R() * 3,
        0.5 + R(),
        0.5 + R() * 0.8,
        0.2 + R() * 0.4,
        3,
        0,
        0,
        R() * 3,
      );
    b(410, 655, 9.3, 1, 7, 5, [0.1, 0.11, 0.12], 3);
    b(409.4, 655, 10, 0.3, 6, 3.6, PALE, 3, 0.55);
    this.solid.push([393, 616, 416, 664]);
    b(380, 560, 0, 34, 24, 15, RUST, 0, 0, 0.03);
    b(380, 572.3, 4, 18, 0.6, 6, [0.62, 0.6, 0.55], 3);
    b(352, 545, 0, 14, 14, 10, 0.25, 0);
    this.solid.push([344, 536, 398, 574]);
    for (let i = 0; i < 3; i++) {
      b(168 + i * 15, 512, 0, 11, 11, 13, i === 1 ? [0.42, 0.2, 0.15] : 0.25, 0, 0, 0.06);
      b(168 + i * 15, 512, 13, 5, 5, 1.6, 0.16, 0);
    }
    this.solid.push([160, 505, 206, 520]);
    if (has("m2"))
      for (let i = 0; i < 2 + (n >> 1); i++)
        b(
          200 + (i % 3) * 13,
          704 + ((i / 3) | 0) * 12,
          0,
          11,
          9,
          8,
          0.22 + (i % 3) * 0.06,
          0,
          0,
          0.03,
          (i % 2) * 0.1,
        );
    this.lamp(200, 580, 60, 120, 0.85, 0);
    this.lamp(350, 600, 60, 120, 0.8, 0);
    this.lamp(398, 632, 22, 52, 0.9);
    this.lamp(275, 512, 46, 70, 0.75);
    this.lamp(180, 720, 56, 100, 0.5, 0);
    this.lamp(372, 730, 56, 100, 0.5, 0);
    spot("mech", MX, MY + 34, 20, MX, MY, 44);
    spot("bench", 384, 646, 20, 388, 632);
    if (this.flags.includes("spare") && has("m5")) spot("owl", 362, 752, 18, 372, 742);
    if (has("r2"))
      for (const x of [186, 312, 382, 478])
        for (let i = 0; i < 6; i++)
          b(
            x + (i % 3) * 3.4 - 3.4,
            331.2,
            9 + ((i / 3) | 0) * 4.6,
            2.8,
            0.4,
            3.9,
            [0.8, 0.78, 0.7],
            3,
            0.12,
          );
    // ---- 渡り廊下
    this.wall(229, 420, 235, 492, 9, 0.3);
    this.wall(315, 420, 321, 492, 9, 0.3);
    for (let i = 0; i < 6; i++)
      for (const x of [232, 318]) b(x, 426 + i * 12, 9, 0.7, 0.7, 5, 0.16, 3);
    b(232, 456, 14, 0.7, 66, 0.7, 0.36, 3);
    b(318, 456, 14, 0.7, 66, 0.7, 0.36, 3);
    // ---- 通りの南の手すり
    const rail = (x0: number, x1: number, y: number) => {
      this.solid.push([x0, y - 2, x1, y + 3]);
      b((x0 + x1) / 2, y, 0, x1 - x0, 2.4, 1.6, 0.3);
      b((x0 + x1) / 2, y, 5.6, x1 - x0, 0.7, 0.7, 0.4, 3);
      b((x0 + x1) / 2, y, 3.2, x1 - x0, 0.4, 0.4, 0.3, 3);
      for (let x = x0; x <= x1; x += 11) b(x, y, 0, 0.8, 0.8, 5.6, 0.22, 3);
    };
    rail(40, 229, 418);
    rail(321, 640, 418);
    rail(640, 860, 498);
    rail(860, 940, 418);
    for (const x of [641, 859]) {
      this.solid.push([x - 2, 420, x + 2, 500]);
      b(x, 459, 5.6, 0.7, 80, 0.7, 0.4, 3);
      for (let y = 424; y < 500; y += 11) b(x, y, 0, 0.8, 0.8, 5.6, 0.22, 3);
    }
    this.solid.push([30, 330, 42, 420], [936, 330, 950, 420]);
    b(36, 375, 0, 8, 90, 22, 0.28);
    b(944, 375, 0, 8, 90, 26, 0.28);
    // ---- 管制室
    const room = (x0: number, x1: number, y0: number, t: number, h = 22) => {
      this.wall(x0 - 4, y0 - 6, x1 + 4, y0, h, t);
      this.wall(x0 - 4, y0, x0, 330, h * 0.62, t);
      this.wall(x1, y0, x1 + 4, 330, h * 0.62, t);
      b((x0 + x1) / 2, 331, h, x1 - x0 + 8, 2.6, 2.6, 0.24, 3);
      for (const x of [x0 - 2, x1 + 2]) b(x, 331, 0, 3, 3, h, 0.22);
    };
    room(70, 170, 268, 0.33);
    b(118, 276, 0, 80, 9, 7, 0.22);
    b(118, 275, 7, 78, 7, 0.8, 0.36);
    for (let i = 0; i < 6; i++) {
      b(84 + i * 13.4, 270.8, 8.6 + (i % 2) * 1.2, 11.6, 1.2, 8, 0.1, 3);
      b(
        84 + i * 13.4,
        271.5,
        9.2 + (i % 2) * 1.2,
        10.4,
        0.3,
        6.6,
        i === 2 && n < 6 ? [0.8, 0.2, 0.12] : PALE,
        3,
        i < 2 + n ? 0.42 : 0.05,
      );
    }
    this.solid.push([74, 268, 160, 282]);
    b(150, 308, 0, 22, 16, 6.4, 0.24);
    b(150, 308, 6.4, 24, 18, 0.6, 0.5);
    b(150, 308, 7, 18, 12, 0.15, [0.72, 0.7, 0.64], 3);
    b(146, 306, 7.1, 5, 4, 0.3, RED, 3, 0.4);
    this.solid.push([138, 299, 162, 317]);
    b(166, 285, 0, 6, 10, 16, 0.2);
    for (let i = 0; i < 4; i++) b(166, 285, 3 + i * 3.4, 6.3, 7, 0.5, 0.4, 3);
    b(90, 322, 0, 9, 5, 4, 0.3, 0);
    this.solid.push([85, 319, 95, 325]);
    b(78, 263, 22, 1, 1, 26, 0.2, 3);
    b(78, 263, 47, 9, 0.6, 0.6, 0.3, 3);
    b(78, 263, 41, 13, 0.6, 0.6, 0.3, 3);
    this.lamp(112, 304, 25, 66, 0.85);
    spot("ctrl", 116, 300, 20, 116, 288);
    // ---- 組合の男の店
    room(192, 302, 268, 0.29, 24);
    b(247, 314, 0, 70, 7, 7.6, RUST);
    b(247, 314, 7.6, 73, 9, 0.9, 0.4);
    this.solid.push([211, 309, 284, 319]);
    b(262, 314, 8.5, 5, 4, 0.6, 0.5, 3);
    b(262, 314, 9, 0.8, 0.8, 5, 0.4, 3);
    b(262, 314, 13.6, 9, 0.8, 0.6, 0.4, 3);
    for (const s of [-1, 1]) b(262 + s * 4, 314, 10.4, 3, 3, 0.5, 0.5, 3);
    b(228, 314, 8.5, 8, 5, 0.3, [0.72, 0.7, 0.64], 3, 0, 0, 0.1);
    const heap = 10 + (has("m1") ? 22 : 0) + n * 3;
    for (let i = 0; i < heap; i++) {
      const s = i % 2,
        u = R(),
        v = R();
      b(
        (s ? 293 : 201) + (u - 0.5) * 15,
        275 + v * 30,
        (i / heap) * (has("m1") ? 13 : 5),
        3 + R() * 8,
        2 + R() * 6,
        2 + R() * 4,
        i % 7 === 0 ? RUST : 0.16 + R() * 0.3,
        0,
        0,
        R() * 0.3,
        R() * 3,
      );
    }
    this.solid.push([192, 268, 211, 308], [284, 268, 302, 308]);
    b(247, 270, 6, 60, 4, 1, 0.34);
    b(247, 270, 13, 60, 4, 1, 0.34);
    for (let i = 0; i < 14; i++)
      b(
        221 + i * 4,
        270,
        i % 2 ? 7 : 14,
        2 + R() * 1.6,
        2.6,
        2 + R() * 3.4,
        R() < 0.2 ? RUST : 0.2 + R() * 0.35,
        3,
      );
    this.lamp(247, 302, 24, 70, 1);
    spot("guild", 247, 326, 18, 247, 303);
    // ---- 記録番の棚
    room(322, 374, 280, 0.31, 20);
    for (let i = 0; i < 4; i++) {
      b(328 + i * 13, 283, 0, 11, 6, 17, 0.17);
      for (let k = 0; k < 4; k++)
        for (let j = 0; j < 4; j++)
          if (R() < 0.4 + n * 0.06)
            b(
              324.6 + i * 13 + j * 2.3,
              285.4,
              1 + k * 4,
              1.8,
              1.8,
              2.2 + R(),
              [0.45 + R() * 0.2, 0.42 + R() * 0.16, 0.36],
              3,
            );
    }
    this.solid.push([322, 280, 374, 288]);
    b(332, 306, 0, 13, 9, 6, 0.25);
    this.solid.push([325, 300, 339, 311]);
    if (has("n1"))
      for (const q of [330, 334]) {
        b(q, 306, 6, 1, 1, 1.6, [0.8, 0.78, 0.7], 3);
        b(q, 306, 7.6, 0.6, 0.6, 0.8, WARM, 3, 1.3);
        this.lamps.push({ x: q, y: 307, z: 9, r: 22, k: 0.55, on: 1, warm: 1 });
      }
    this.lamp(354, 312, 20, 50, 0.8);
    if (n) spot("arch", 352, 322, 17, 354, 305);
    // ---- 取り分の板。塔ごとに、去年の冬の死者(白)と、今年の熱(橙)
    {
      const X = 640,
        Y = 392;
      b(X, Y, 0, 4, 20, 9, 0.2);
      b(X, Y, 9, 74, 36, 1.4, RUST);
      b(X, Y, 10.4, 71, 33, 0.5, 0.2);
      this.solid.push([X - 37, Y - 16, X + 37, Y + 16]);
      const gauges = [
        [3.2, 3.4],
        [2.4, 3],
        [6.4, 6.2],
        [2.8, 3],
        [0, 0.8],
        [2.6, 2.8],
        [0, 13],
      ] as const;
      for (const [i, [dead, heat]] of gauges.entries()) {
        const x = X - 30 + i * 10;
        for (const [a, c, l, v] of World.numeral(i + 1))
          b(
            x + a * 0.24,
            Y - 12 + c * 0.24,
            10.9,
            l * 0.24,
            0.75,
            0.3,
            i === 6 ? [0.85, 0.3, 0.2] : [0.86, 0.85, 0.8],
            3,
            0,
            0,
            v * 1.571,
          );
        b(x - 1.6, Y - 7 + dead / 2, 10.9, 2, Math.max(0.01, dead), 0.3, [0.84, 0.84, 0.82], 3);
        b(x + 1.6, Y - 7 + heat / 2, 10.9, 2, heat, 0.3, [1, 0.48, 0.18], 3, 0.55);
      }
      b(X + 26, Y + 9, 10.9, 6, 2, 0.3, [0.45, 0.42, 0.38], 3, 0, 0, 0.3);
      this.lamp(X, Y - 14, 25, 46, 0.95);
      if (has("m1")) spot("board", X, 374, 18, X, Y - 27, 2);
    }
    // アズマから来た人の持ち物。七の字を、消さずにある
    for (const [a, c, l, v] of World.numeral(7))
      b(
        380 + a * 0.34,
        572.8,
        12.4 - c * 0.34 - (v === 1 ? l * 0.17 : 0),
        v === 1 ? 1 : l * 0.34,
        0.3,
        v === 1 ? l * 0.34 : 1,
        [0.78, 0.74, 0.66],
        3,
      );
    for (const [a, c, l, v] of World.numeral(7))
      b(
        411 + a * 0.16,
        628 + c * 0.16,
        9.35,
        l * 0.16,
        0.5,
        0.2,
        [0.7, 0.66, 0.58],
        3,
        0,
        0,
        v * 1.571,
      );
    b(226, 324, 0, 5, 5, 4.2, RUST, 3);
    b(226, 321.8, 4.2, 5, 0.8, 5, RUST, 3);
    // ---- 薬の店(任務が進むと開く)
    this.wall(392, 296, 470, 330, 30, 0.3);
    const med = n >= 4;
    b(
      431,
      330.6,
      0,
      34,
      1,
      15,
      med ? [0.88, 0.84, 0.74] : [0.2, 0.2, 0.2],
      med ? 3 : 5,
      med ? 0.5 : 0,
    );
    if (!med) for (let i = 0; i < 7; i++) b(431, 331.4, 1 + i * 2.1, 34, 0.4, 0.5, 0.3, 3);
    else {
      b(424, 331.6, 0, 0.8, 0.6, 15, 0.12, 3);
      b(438, 331.6, 0, 0.8, 0.6, 15, 0.12, 3);
      this.lamps.push({ x: 431, y: 340, z: 8, r: 52, k: 0.75, on: 1, warm: 0 });
    }
    // ---- 食堂
    room(488, 602, 280, 0.3, 22);
    b(545, 320, 0, 92, 6, 7, 0.26);
    b(545, 320.6, 7, 95, 8.4, 0.8, [0.42, 0.33, 0.25], 3);
    this.solid.push([497, 315, 594, 325]);
    for (let i = 0; i < 6; i++) {
      b(506 + i * 16, 330.5, 0, 1.2, 1.2, 3.4, 0.2, 3);
      b(506 + i * 16, 330.5, 3.4, 4, 4, 0.8, RUST, 3);
    }
    for (let i = 0; i < 3; i++) {
      b(520 + i * 22, 292, 0, 15, 12, 8, 0.2);
      b(520 + i * 22, 292, 8, 10, 10, 5, 0.36, 0, 0, -0.1);
      b(520 + i * 22, 298.2, 2, 9, 0.4, 2.4, RED, 3, 0.9);
      this.lamps.push({ x: 520 + i * 22, y: 304, z: 3, r: 24, k: 0.45, on: 1, warm: 2 });
    }
    this.solid.push([510, 284, 574, 300]);
    for (let i = 0; i < 3; i++)
      b(528 + i * 15, 319, 7.8, 2.6, 2.6, 1.5, [0.72, 0.7, 0.66], 3, 0, -0.3);
    for (let i = 0; i < 5; i++)
      b(500 + i * 22.6, 332.6, 13.4, 20, 0.5, 6.5, [0.44, 0.15, 0.11], 3, 0, 0.04);
    this.lamp(520, 312, 23, 56, 1);
    this.lamp(572, 312, 23, 56, 1);
    if (n) spot("meal", 560, 336, 16, 556, 308);
    if (has("n1")) spot("hatsu", 524, 336, 16, 526, 309);
    // ---- 住まい: 何層も積まれた窓
    const block = (x0: number, x1: number, y0: number, y1: number, h: number, t: number) => {
      this.b((x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, h, t);
      this.solid.push([x0, y0, x1, y1]);
      for (let z = 6; z < h - 9; z += 13)
        for (let x = x0 + 7; x < x1 - 5; x += 11 + R() * 5) {
          if (R() < 0.16) continue;
          this.win.push({
            x,
            y: y1 + 0.3,
            z: z + R() * 1.4,
            w: 4.6 + R() * 2.6,
            h: 5 + R() * 2,
            o: R(),
            k: R(),
            side: 0,
          });
          if (R() < 0.3) {
            b(x, y1 + 3, z - 1.6, 10, 6, 0.8, 0.3);
            b(x, y1 + 5.8, z - 0.8, 10, 0.5, 3.2, 0.24, 3);
            if (R() < 0.5)
              for (let q = 0; q < 3; q++)
                b(
                  x - 3.4 + q * 3.2,
                  y1 + 6.4,
                  z - 1 - R() * 2,
                  2.4,
                  0.3,
                  4,
                  itemAt(CLOTH, (R() * 6) | 0),
                  3,
                );
          }
        }
      for (let i = 0; i < (x1 - x0) / 34; i++) {
        const x = x0 + 8 + R() * (x1 - x0 - 16);
        b(x, y1 + 1.4, 0, 2, 2, h * (0.5 + R() * 0.5), 0.2);
      }
    };
    block(612, 700, 270, 330, 62, 0.3);
    block(706, 800, 262, 330, 88, 0.33);
    block(806, 936, 274, 330, 52, 0.29);
    block(40, 180, 170, 258, 96, 0.3);
    block(186, 318, 160, 256, 140, 0.33);
    block(324, 480, 176, 268, 78, 0.28);
    block(486, 640, 150, 268, 170, 0.32);
    block(646, 800, 140, 252, 210, 0.3);
    block(806, 960, 150, 262, 130, 0.33);
    for (let i = 0; i < 9; i++) {
      const x = 90 + i * 98,
        z = 58 + (i % 3) * 9;
      for (let k = 0; k < 8; k++) {
        const u = (k + 0.5) / 8;
        b(x + (u - 0.5) * 60, 300, z - Math.sin(u * 3.14) * 6, 8, 0.3, 0.3, 0.1, 3);
      }
    }
    // 通りの管。増熱廠が止まってからは、ほのかに暖かい
    b(490, 266, 44, 880, 3, 3, 0.24);
    for (let i = 0; i < 24; i++) b(60 + i * 37, 266, 43.4, 3.4, 4.2, 4.2, 0.34, 3);
    if (has("r1"))
      for (let i = 0; i < 12; i++)
        b(70 + i * 74, 267.8, 44.8, 40, 0.3, 1.2, RED, 3, 0.5 + 0.1 * (i % 3));
    b(490, 337.4, 1, 880, 1.8, 1.8, 0.2);
    const posts = [66, 182, 312, 384, 476, 612, 704, 802, 900];
    posts.forEach((x, i) => {
      b(x, 412, 0, 1.6, 1.6, 27, 0.2, 3);
      b(x, 408, 27, 0.9, 9, 0.9, 0.2, 3);
      this.lamps.push({ x, y: 404, z: 25, r: 78, k: 0.85, on: i < 3 + n ? 1 : 0, warm: 1 });
      b(x, 404, 25, 3, 3, 1.8, 0.12, 3, 0, 0.4);
    });
    // ---- 広場。火と、子供と、下の灯を数える老人
    const fx = 752,
      fy = 450;
    this.solid.push([fx - 11, fy - 9, fx + 11, fy + 9]);
    if (has("m2")) {
      b(fx, fy, 0, 20, 16, 2.4, 0.2);
      b(fx, fy, 2.4, 16, 12, 13, [0.38, 0.36, 0.34], 0, 0, 0.06);
      for (const z of [5, 10]) b(fx, fy, z, 16.8, 12.8, 1.8, [1, 0.32, 0.14], 3, 0.95);
      this.lamps.push({ x: fx, y: fy + 3, z: 8, r: 92, k: 1.25, on: 1, warm: 2 });
    } else {
      b(fx, fy, 0, 8, 8, 8, RUST, 3, 0, 0.08);
      b(fx, fy, 8, 6, 6, 0.6, WARM, 3, 1);
      this.lamps.push({ x: fx, y: fy, z: 10, r: 66, k: 0.95, on: 1, warm: 1 });
    }
    for (const [x, y, w] of [
      [700, 476, 26],
      [808, 470, 26],
      [716, 432, 18],
    ] as const) {
      b(x, y, 0, w, 5, 1.4, 0.2, 3);
      b(x, y, 1.4, w, 5.6, 0.7, [0.36, 0.3, 0.24], 3);
      this.solid.push([x - w / 2, y - 3, x + w / 2, y + 3]);
    }
    if (n) spot("kids", 752, 470, 20, 752, 462, 8);
    if (n) spot("old", 808, 482, 16, 808, 478);
    if (has("m3")) {
      spot("agent", 452, 398, 16, 452, 408);
    }
    for (let i = 0; i < 12; i++) {
      const x = 60 + R() * 860;
      if (Math.abs(x - 275) < 50) continue;
      b(
        x,
        412 + R() * 2,
        0,
        5 + R() * 5,
        4 + R() * 3,
        4 + R() * 5,
        0.2 + R() * 0.16,
        0,
        0,
        0.05,
        R() * 0.4 - 0.2,
      );
    }
    if (has("f1") || has("f2"))
      for (let i = 0; i < 14; i++) b(340 + i * 21, 410, 0, 9, 4, 0.5, itemAt(CLOTH, i % 6), 3);
    this.nav();
  }
  private nav() {
    this.grid.fill(1);
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const x = (i + 0.5) * CELL,
          y = (j + 0.5) * CELL;
        if (this.free(x, y, 2.6)) this.grid[j * NX + i] = 0;
      }
  }
  private free(x: number, y: number, r: number) {
    const on = (a: number, c: number) =>
      FLOORS.some((f) => a >= f[0] && a <= f[2] && c >= f[1] && c <= f[3]);
    if (!(on(x - r, y) && on(x + r, y) && on(x, y - r) && on(x, y + r))) return false;
    for (const s of this.solid)
      if (x > s[0] - r && x < s[2] + r && y > s[1] - r && y < s[3] + r) return false;
    return true;
  }
  /** 指した場所まで歩く */
  go(x: number, y: number, s: Spot | null) {
    if (s) {
      x = s.x;
      y = s.y;
    }
    const q = new Int32Array(NX * NY),
      from = new Int32Array(NX * NY).fill(-1),
      c = (a: number, m: number) => cl((a / CELL) | 0, 0, m - 1),
      S = c(this.y, NY) * NX + c(this.x, NX);
    let h = 0,
      t = 0,
      best = S,
      bd = 1e9;
    q[t++] = S;
    from[S] = S;
    while (h < t) {
      const i = itemAt(q, h++),
        ix = i % NX,
        iy = (i / NX) | 0,
        d = Math.hypot((ix + 0.5) * CELL - x, (iy + 0.5) * CELL - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
      for (const [a, e] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const nx = ix + a,
          ny = iy + e,
          k = ny * NX + nx;
        if (
          nx < 0 ||
          ny < 0 ||
          nx >= NX ||
          ny >= NY ||
          from[k] !== -1 ||
          this.grid[k] ||
          (a && e && (this.grid[iy * NX + nx] || this.grid[ny * NX + ix]))
        )
          continue;
        from[k] = i;
        q[t++] = k;
      }
    }
    const p: [number, number][] = [];
    for (let i = best; i !== S; i = itemAt(from, i))
      p.push([((i % NX) + 0.5) * CELL, (((i / NX) | 0) + 0.5) * CELL]);
    p.reverse();
    if (bd < 12 && this.free(x, y, 2)) p.push([x, y]);
    this.path = p;
    this.want = s;
  }
  private leadT = -9;
  private leadP: [number, number] = [0, 0];
  /** 目当ての人へ向かう道の、少し先の地点 */
  lead(s: Spot, t: number): [number, number] {
    if (Math.abs(t - this.leadT) > 0.35) {
      this.leadT = t;
      const p = this.path,
        w = this.want;
      this.go(0, 0, s);
      const q = this.path;
      this.leadP = q[Math.min(q.length - 1, 5)] ?? [s.x, s.y];
      this.path = p;
      this.want = w;
    }
    const dx = this.leadP[0] - this.x,
      dy = this.leadP[1] - this.y,
      l = Math.hypot(dx, dy) || 1;
    return [this.x + (dx / l) * 900, this.y + (dy / l) * 900];
  }
  tap(r: Renderer, sx: number, sy: number) {
    let s: Spot | null = null,
      bd = 46;
    for (const q of this.spots)
      for (const z of [0, q.h]) {
        const [a, b] = r.toScreen(q.tx, q.ty, z),
          d = Math.hypot(a - sx, b - sy);
        if (d < bd) {
          bd = d;
          s = q;
        }
      }
    if (s && s === this.near) {
      this.onUse(s);
      return;
    }
    const [x, y] = r.toWorld(sx, sy, 0);
    this.go(x, y, s);
  }
  walk(s: Spot) {
    this.go(s.x, s.y, s);
  }
  /** 手前の壁に隠れているか。奥行きの傾きから、上の面と前の面の重なりを見る */
  hidden(tilt: number) {
    const y = this.y - 6 * tilt;
    for (const b of this.st)
      if (
        b.h > 9 &&
        b.y + b.d / 2 > this.y + 1 &&
        Math.abs(b.x - this.x) < b.w / 2 &&
        b.y - b.d / 2 - (b.z + b.h) * tilt < y - 2 &&
        b.y + b.d / 2 - b.z * tilt > y + 2
      )
        return true;
    return false;
  }
  halt() {
    this.path = [];
    this.want = null;
    this.vx = this.vy = 0;
  }
  step(dt: number, inp: Input) {
    inp.read();
    let mx = inp.mx,
      my = inp.my;
    const l = Math.hypot(mx, my);
    if (l > 0.2) {
      this.path = [];
      this.want = null;
    } else if (this.path[0]) {
      const [x, y] = this.path[0],
        d = Math.hypot(x - this.x, y - this.y);
      if (d < 3.4) {
        this.path.shift();
      }
      const q = this.path[0];
      if (q) {
        const e = Math.hypot(q[0] - this.x, q[1] - this.y) || 1;
        mx = (q[0] - this.x) / e;
        my = (q[1] - this.y) / e;
      } else mx = my = 0;
      if (!this.path.length && this.want) {
        const w = this.want;
        this.want = null;
        if (Math.hypot(w.x - this.x, w.y - this.y) < w.r + 4) {
          this.a = Math.atan2(w.ty - this.y, w.tx - this.x);
          this.near = w;
          this.onUse(w);
        }
      }
    }
    const sp = inp.dash || this.path.length > 12 ? 92 : 62,
      k = 1 - Math.exp(-dt * 11);
    this.vx += (mx * sp - this.vx) * k;
    this.vy += (my * sp - this.vy) * k;
    const nx = this.x + this.vx * dt,
      ny = this.y + this.vy * dt;
    if (this.free(nx, ny, 2.2)) {
      this.x = nx;
      this.y = ny;
    } else if (this.free(nx, this.y, 2.2)) {
      this.x = nx;
      this.vy *= 0.5;
    } else if (this.free(this.x, ny, 2.2)) {
      this.y = ny;
      this.vx *= 0.5;
    } else {
      this.vx = this.vy = 0;
      if (this.path.length) this.path.shift();
    }
    const v = Math.hypot(this.vx, this.vy);
    if (v > 4) {
      let d = (Math.atan2(this.vy, this.vx) - this.a) % 6.2832;
      if (d > 3.1416) d -= 6.2832;
      if (d < -3.1416) d += 6.2832;
      this.a += d * Math.min(1, dt * 12);
      this.ph += v * dt * 0.32;
      this.stepD += v * dt;
      if (this.stepD > 9.8) {
        this.stepD = 0;
        this.snd.play("foot", v > 75 ? 0.9 : 0.65);
      }
    } else this.ph += (Math.round(this.ph / Math.PI) * Math.PI - this.ph) * dt * 9;
    let b: Spot | null = null,
      bd = 1e9;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - this.x, s.y - this.y);
      if (d < s.r && d < bd) {
        bd = d;
        b = s;
      }
    }
    this.near = b;
  }
  /** 部品を替える。腕が外し、吊り替え、溶接する */
  swap(slot: Slot, was: Loadout, now: Loadout) {
    this.oldLo = { ...was };
    this.lo = { ...now };
    this.fitSlot = slot;
    this.fit = 0.001;
    this.snd.play("hydro");
  }
  repair(wear: number) {
    this.wear = wear;
    this.mend = wear > 0.05 ? 9 : 0;
  }
  private burst(x: number, y: number, z: number, n: number, v = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        q = Math.random() * v;
      this.spark.push({
        x,
        y,
        z,
        vx: Math.cos(a) * q,
        vy: Math.sin(a) * q,
        vz: Math.random() * v * 0.9,
        t: 0,
        m: 0.25 + Math.random() * 0.5,
      });
    }
  }
  private ph1 = 0;
  private snap = false;
  render(r: Renderer, t: number, dt: number, me = true) {
    const R = r;
    R.beams = [[600, 700, 150, 0.55]];
    R.cuts = [];
    for (const f of FLOORS) {
      const w = f[2] - f[0],
        d = f[3] - f[1];
      R.box(
        R.deck,
        f[0] + w / 2,
        f[1] + d / 2,
        -14,
        w,
        d,
        14,
        0,
        0,
        ...(f[1] >= 268 && f[3] === 330 ? G(0.4) : G(0.43)),
        5,
        0,
        0.3,
      );
    }
    for (const o of this.st)
      if (o.h > 60 || R.vis(o.x, o.y, Math.max(o.w, o.d) * 0.7 + 6, o.z + o.h))
        R.addBox(
          o.x,
          o.y,
          o.z,
          o.w,
          o.d,
          o.h,
          o.yaw,
          o.tp,
          o.c[0],
          o.c[1],
          o.c[2],
          o.m,
          o.e,
          o.sd,
          o.ln,
        );
    const night = 0.18 + Math.min(1, this.stage / 9) * 0.5;
    for (const w of this.win) {
      if (!R.vis(w.x, w.y, 8, w.z)) continue;
      const on = w.o < night,
        f = on
          ? w.k < 0.06
            ? Math.sin(t * 13 + w.k * 900) > -0.3
              ? 0.5
              : 0.1
            : 0.34 + w.k * 0.3
          : 0;
      R.addBox(
        w.x,
        w.y,
        w.z,
        w.w,
        0.5,
        w.h,
        0,
        0,
        on ? 1 : 0.1,
        on ? 0.7 + w.k * 0.1 : 0.105,
        on ? 0.42 + w.k * 0.14 : 0.115,
        3,
        f,
        w.k,
      );
      R.addBox(w.x, w.y + 0.3, w.z, 0.5, 0.4, w.h, 0, 0, 0.14, 0.14, 0.14, 3);
      if (on && w.z < 40 && w.k > 0.6) R.addLight(w.x, w.y + 6, w.z, 34, 0.42, 0.27, 0.14);
    }
    for (const l of this.lamps)
      if (l.on) {
        const f = l.warm === 2 ? 0.88 + 0.12 * Math.sin(t * 5 + l.x) : 1,
          k = l.k * f * 2.1,
          c: C = l.warm === 2 ? [1, 0.34, 0.15] : l.warm ? [1, 0.66, 0.36] : [0.8, 0.84, 0.88];
        R.addLight(l.x, l.y, l.z * 0.35, l.r, c[0] * k, c[1] * k, c[2] * k);
        R.addSpr(1, l.x, l.y, l.z, 10, 10, 0, c[0], c[1], c[2], 0.5 * l.k);
      }
    this.dock(R, t, dt);
    this.people(R, t, me);
    this.below(R, t);
    if (Math.random() < dt * 9) {
      const i = (Math.random() * 3) | 0;
      this.smoke.push({ x: 520 + i * 22, y: 292, z: 14, t: 0, m: 2.6, s: 3, vx: 2, a: 0.32 });
    }
    for (const x of [150, 420, 690, 880])
      if (Math.random() < dt * 2.2)
        this.smoke.push({ x, y: 336, z: 2, t: 0, m: 3, s: 3, vx: 3, a: 0.2 });
    for (const q of this.smoke) {
      q.t += dt;
      q.z += dt * 9;
      q.x += q.vx * dt;
      const k = q.t / q.m;
      R.addSpr(
        0,
        q.x,
        q.y,
        q.z,
        q.s + k * 9,
        q.s + k * 9,
        q.x,
        0.66,
        0.64,
        0.62,
        q.a * (1 - k) * Math.min(1, k * 6),
        (q.x * 0.13) % 1,
      );
    }
    this.smoke = this.smoke.filter((q) => q.t < q.m);
    for (const q of this.spark) {
      q.t += dt;
      q.vz -= 110 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.z < 0.4) {
        q.z = 0.4;
        q.vz *= -0.4;
      }
      R.addSpr(2, q.x, q.y, q.z, 1.3, 0.22, Math.atan2(q.vy, q.vx), 1, 0.74, 0.42, 1 - q.t / q.m);
    }
    this.spark = this.spark.filter((q) => q.t < q.m);
    // 高い所から落ちる雪明かりの塵
    for (let i = 0; i < 26; i++) {
      const u = (t * 0.03 + i * 0.137) % 1,
        x = 560 + Math.sin(i * 7.7) * 90 + Math.sin(t * 0.2 + i) * 8,
        y = 560 + Math.cos(i * 5.1) * 90;
      R.addSpr(1, x, y, 160 - u * 420, 0.9, 0.9, 0, 0.8, 0.82, 0.85, 0.5);
    }
  }
  private dock(R: Renderer, t: number, dt: number) {
    let lo = this.lo;
    const L = this.launch,
      tip: Record<Slot, [number, number, number]> = {
        right: [-14, 11, 25],
        left: [14, 11, 25],
        back: [-9, -4, 39],
        body: [0, 7, 29],
        legs: [9, 5, 10],
        gen: [0, -11, 27],
      };
    let tg: Arms = [
      [MX - 30, MY + 14, 30],
      [MX + 30, MY + 14, 30],
    ];
    if (this.fit > 0) {
      const o = this.fit;
      this.fit += dt;
      const q = tip[this.fitSlot],
        e = this.fit,
        near = ease(e / 0.32) * (1 - ease((e - 1.25) / 0.4));
      if (e < 0.52 && this.oldLo) lo = this.oldLo;
      tg = [
        [MX - 30 + (q[0] + 30) * near, MY + 14 + (q[1] - 14) * near, 30 + (q[2] - 26) * near],
        [MX + 30 + (q[0] + 3 - 30) * near, MY + 14 + (q[1] - 14) * near, 30 + (q[2] - 26) * near],
      ];
      if (o < 0.42 && e >= 0.42) {
        this.snd.play("clamp");
        this.burst(MX + q[0], MY + q[1], q[2], 14);
        this.bow = 1.6;
      }
      if (e > 0.6 && e < 1.2 && Math.random() < dt * 60) {
        this.burst(MX + q[0], MY + q[1], q[2], 2, 30);
        if (!this.snap) {
          this.snap = true;
          this.snd.play("weld");
        }
      }
      if (o < 1.2 && e >= 1.2) {
        this.snd.play("wrench");
        this.snap = false;
      }
      if (e > 1.7) {
        this.fit = 0;
        this.oldLo = null;
      }
    } else if (!L) {
      const u = t * 0.4;
      tg = [
        [MX - 28 + Math.sin(u) * 5, MY + 12 + Math.cos(u * 0.7) * 5, 31],
        [MX + 28 + Math.cos(u * 0.8) * 5, MY + 14 + Math.sin(u * 0.9) * 5, 27],
      ];
      if (this.mend > 0) {
        this.mend -= dt;
        this.wear = Math.max(0.1, this.wear - dt * 0.05);
        tg[1] = [MX + 13 + Math.sin(u * 3) * 2, MY + 10, 26 + Math.sin(u * 2) * 5];
        if (Math.sin(t * 1.7) > -0.2 && Math.random() < dt * 40)
          this.burst(tg[1][0], tg[1][1], tg[1][2] - 4, 2, 26);
      }
    } else
      tg = [
        [MX - 46, MY - 24, 38],
        [MX + 46, MY - 24, 38],
      ];
    for (const i of [0, 1] as const) {
      const bx = MX + (i === 0 ? -40 : 40),
        by = MY - 6,
        a = this.arm[i],
        g = tg[i],
        k = 1 - Math.exp(-dt * 9);
      a[0] += (g[0] - a[0]) * k;
      a[1] += (g[1] - a[1]) * k;
      a[2] += (g[2] - a[2]) * k;
      const Z = Math.max(46, a[2] + 12),
        dx = a[0] - bx,
        dy = a[1] - by,
        d = Math.max(4, Math.hypot(dx, dy)),
        l = 26,
        base = Math.atan2(dy, dx),
        b = Math.acos(cl(d / 2 / l, 0, 1)) * (i ? -1 : 1),
        ex = bx + Math.cos(base + b) * l,
        ey = by + Math.sin(base + b) * l,
        A: C = [0.52, 0.47, 0.36],
        seg = (x0: number, y0: number, x1: number, y1: number, z: number, w: number) =>
          R.addBox(
            (x0 + x1) / 2,
            (y0 + y1) / 2,
            z,
            Math.hypot(x1 - x0, y1 - y0) + 3,
            w,
            w * 0.9,
            Math.atan2(y1 - y0, x1 - x0),
            0.05,
            ...A,
            0,
            0,
            0.4,
          );
      R.addBox(bx, by, 7, 6, 6, Z - 7, 0, 0.1, 0.26, 0.26, 0.27, 0, 0, 0.3);
      R.addBox(bx, by, Z - 2, 8, 8, 6, base, 0.1, ...A, 0, 0, 0.2);
      seg(bx, by, ex, ey, Z, 4);
      R.addBox(ex, ey, Z - 4, 5, 5, 9, 0, 0.1, 0.2, 0.2, 0.21, 0);
      seg(ex, ey, a[0], a[1], Z - 3, 3.2);
      R.addBox(a[0], a[1], a[2], 2.2, 2.2, Z - a[2], 0, 0, 0.62, 0.62, 0.63, 0);
      for (const s of [-1, 1])
        R.addBox(a[0] + s * 1.6, a[1], a[2] - 3, 0.9, 2.4, 4, 0, 0.2, 0.2, 0.2, 0.2, 0);
    }
    // 門と桟橋。開くと外の明るさが流れこむ
    const o = ease(this.gate);
    if (L)
      for (const [y, q] of [
        [812, 170],
        [770, 150],
        [720, 120],
      ] as const)
        R.addLight(MX, y, 4, q, 1.1 * o, 1.16 * o, 1.26 * o);
    for (const s of [-1, 1]) {
      const x = MX + s * (20 + o * 38);
      R.addBox(x, 804, 0, 40, 4, 25, 0, 0, 0.33, 0.33, 0.34, 5, 0, 0.3 + s * 0.2);
      for (let i = 0; i < 5; i++)
        R.addBox(
          x - 16 + i * 8,
          806.2,
          17,
          4,
          0.4,
          4,
          0,
          0,
          i % 2 ? 0.62 : 0.1,
          i % 2 ? 0.58 : 0.1,
          i % 2 ? 0.48 : 0.1,
          3,
        );
      R.addBox(
        MX + s * 46,
        806,
        25,
        3,
        3,
        3,
        0,
        0,
        1,
        0.2,
        0.1,
        3,
        L ? 0.5 + 0.5 * Math.sin(t * 11) : 0.35,
      );
      if (L) R.addLight(MX + s * 46, 800, 20, 60, 0.8 * (0.5 + 0.5 * Math.sin(t * 11)), 0.1, 0.05);
    }
    if (this.flags.includes("spare") && this.done.includes("m5")) {
      const o: Loadout = {
        body: "kagami",
        legs: "saka",
        right: "mg",
        left: "blade",
        back: "vt8",
        gen: "ro3",
      };
      mech(
        R,
        {
          crest: "owl",
          x: 398,
          y: 706,
          z: 0,
          leg: Math.PI * 0.78,
          aim: Math.PI * 0.8,
          phase: 0,
          flash: 0,
          rec: [0, 0, 0],
          slash: 0,
          boost: 0,
          tone: [0.25, 0.24, 0.26],
          trim: [0.4, 0.38, 0.34],
          eye: [0.2, 0.22, 0.24],
          t,
          lag: -0.6 + Math.sin(t * 0.7) * 0.06,
          dip: 2,
          wear: 0.7,
        },
        spec(o),
      );
    }
    let my = MY,
      z = 1.9,
      ph = 0,
      boost = 0,
      dip = this.bow;
    this.bow *= Math.exp(-dt * 7);
    const s = spec(lo);
    if (L) {
      const w = cl(L - 1.5, 0, 9);
      my = MY + Math.min(w, 1.7) * 62 + Math.max(0, w - 1.7) ** 2 * 420;
      ph = Math.min(w, 1.75) * 5.4;
      boost = ease((w - 1.55) * 3);
      z = 1.9;
      dip = 5 * ease((w - 1.35) * 4) * (1 - ease((w - 1.75) * 5));
      if (my > 905) z = -(((my - 905) / 60) ** 2) * 5;
      this.mz = my;
      const n = Math.floor(ph / Math.PI);
      if (n !== this.ph1 && w > 0 && w < 1.8) {
        this.ph1 = n;
        this.snd.play("step", 3.4);
        this.snd.play("clamp", 0.25);
        for (let i = 0; i < 4; i++)
          this.smoke.push({
            x: MX + (i - 1.5) * 7,
            y: my + 4,
            z: 1,
            t: 0,
            m: 1.1,
            s: 3,
            vx: (i - 1.5) * 9,
            a: 0.3,
          });
      }
      if (boost > 0.3 && Math.random() < dt * 60)
        this.smoke.push({
          x: MX + (Math.random() - 0.5) * 20,
          y: my - 18,
          z: 6,
          t: 0,
          m: 1.3,
          s: 6,
          vx: (Math.random() - 0.5) * 60,
          a: 0.4,
        });
    }
    mech(
      R,
      {
        wing: true,
        x: MX,
        y: my,
        z,
        leg: Math.PI / 2,
        aim: Math.PI / 2 + (L ? 0 : Math.sin(t * 0.23) * 0.03),
        phase: ph,
        flash: 0,
        rec: [0, 0, 0],
        slash: 0,
        boost: Math.max(0.0, boost),
        tone: [this.paint[0][0] * 0.88, this.paint[0][1] * 0.88, this.paint[0][2] * 0.88],
        trim: this.paint[1],
        eye: L > 0.5 ? [0.75, 0.92, 1] : [0.3, 0.36, 0.4],
        t,
        lag: -Math.PI / 2 + Math.sin(t * 0.9) * 0.08,
        dip,
        wear: this.wear,
      },
      s,
    );
    if (boost > 0.05) {
      R.addLight(MX, my - 16, 14, 130, 1 * boost, 0.6 * boost, 0.4 * boost);
      for (const q of [-4.5, 4.5])
        R.addSpr(2, MX + q, my - 26, z + 22, 16, 3.4, -Math.PI / 2, 1, 0.55, 0.38, boost);
    }
    if (this.mend > 0 || this.fit)
      R.addLight(
        this.arm[1][0],
        this.arm[1][1],
        20,
        30,
        ...((q: number): C => [q, q * 0.8, q * 0.55])(Math.random() * 0.7),
      );
  }
  mz = MY;
  /** 床下を長い灯が通っているあいだの、揺れの強さ */ hum = 0;
  /** 街の下。長い灯が、四十一秒かけて通る */
  private below(R: Renderer, t: number) {
    const over = this.done.includes("f1") || (this.done.includes("f2") && false),
      T = 96,
      u = ((t + 60) % T) / 41,
      was = this.hum;
    this.hum = !over && u < 1 ? Math.sin(u * Math.PI) ** 0.5 : 0;
    if (this.hum > 0) {
      if (!was) this.snd.play("quake", 0.12);
      const x = 500 + (u - 0.5) * 6600;
      body(R, x, 690, 0.05, (f) => -760 + Math.sin(f * 0.0019 - t) * 40, t, 0, false);
    }
    // 向こう岸へ渡る橋を、灯りを持った人が行き来する
    for (const [y, z, n] of [
      [620, -240, 4],
      [800, -430, 3],
    ] as const) {
      R.box(R.mid, 700, y, z - 8, 1500, 14, 8, 0, 0, 0.28, 0.28, 0.29, 1, 0, 0.4);
      for (const s of [-1, 1])
        R.box(R.mid, 700, y + s * 7, z, 1500, 0.8, 5, 0, 0, 0.2, 0.2, 0.21, 3);
      for (let i = 0; i < n; i++) {
        const w = i % 2 ? 1 : -1,
          x = ((((t * 8 * w + i * 410) % 1500) + 1500) % 1500) - 50;
        R.box(R.mid, x, y + w * 3, z, 3, 2.4, 7, 0, 0.2, 0.2, 0.19, 0.18, 3);
        R.s(1, x + 3 * w, y + w * 3 + 1, z + 5, 5, 5, 0, 1, 0.72, 0.4, 0.9);
        R.s(1, x + 3 * w, y + w * 3 + 1, z + 5, 20, 20, 0, 1, 0.66, 0.34, 0.22);
      }
    }
    for (let i = 0; i < 3; i++) {
      const c = (t * 0.05 + i * 0.6) % 2,
        z = -1300 + 1260 * (c < 1 ? c : 2 - c),
        x = -150 + i * 640,
        y = i === 1 ? 1600 : 760;
      R.box(R.mid, x, y, z, 16, 16, 15, 0, 0, 0.28, 0.28, 0.29, 3);
      R.box(R.mid, x, y, z + 4, 16.6, 16.6, 6, 0, 0, 1, 0.78, 0.5, 3, 0.8);
      R.s(1, x, y, z + 8, 44, 44, 0, 1, 0.74, 0.44, 0.35);
    }
  }
  private people(R: Renderer, t: number, me: boolean) {
    const n = this.stage,
      has = (k: string) => this.done.includes(k),
      look = (x: number, y: number, a: number) => {
        const d = Math.hypot(this.x - x, this.y - y);
        return me && d < 34 ? Math.atan2(this.y - y, this.x - x) : a;
      },
      P = (x: number, y: number, a: number, ph: number, o: Body2, z = 0) => {
        if (R.vis(x, y, 14)) person(R, x, y, z, a, ph, { ...o, h: (o.h ?? 1) * 1.42 });
      };
    if (me)
      P(this.x, this.y, this.a, this.ph, {
        coat: [0.8, 0.8, 0.79],
        hood: [0.36, 0.36, 0.37],
        scarf: [0.72, 0.13, 0.08],
        gear: "pilot",
        wind: cl(Math.hypot(this.vx, this.vy) / 70, 0, 1),
      });
    if (!has("m4") || n > 7) {
      P(116, 287, look(116, 287, -1.57), 0, {
        coat: [0.4, 0.37, 0.34],
        hood: [0.2, 0.15, 0.12],
        gear: "radio",
        sit: true,
        arm: 0.5 + 0.3 * Math.sin(t * 1.3),
      });
      R.addBox(116, 288.6, 0, 3, 3, 1.6, 0, 0, 0.2, 0.2, 0.2, 3);
    } else
      P(116, 293, look(116, 293, 1.57), 0, {
        coat: [0.4, 0.37, 0.34],
        hood: [0.2, 0.15, 0.12],
        gear: "radio",
      });
    P(247 + Math.sin(t * 0.3) * 5, 303, look(247, 303, 1.57), Math.sin(t * 0.3) * 2, {
      coat: [0.36, 0.25, 0.19],
      hood: [0.44, 0.42, 0.4],
      h: 1.14,
      gear: "bale",
      arm: 0.4 + 0.4 * Math.sin(t * 0.8),
    });
    P(388, 632 + Math.sin(t * 0.5) * 6, look(388, 632, 0), Math.sin(t * 0.5) * 3, {
      coat: [0.52, 0.4, 0.2],
      hood: [0.34, 0.13, 0.1],
      gear: "wrench",
      arm: 0.6 + 0.4 * Math.sin(t * 5),
    });
    if (n)
      P(355, 304, look(355, 304, 1.57), 0, {
        coat: [0.24, 0.26, 0.3],
        hood: [0.82, 0.81, 0.78],
        h: 0.98,
        gear: "books",
        arm: 0.3,
      });
    if (n)
      P(556 + Math.sin(t * 0.7) * 8, 307, look(556, 307, -1.57), Math.sin(t * 0.7) * 4, {
        coat: [0.62, 0.59, 0.53],
        hood: [0.52, 0.5, 0.47],
        gear: "cook",
      });
    if (has("n1"))
      P(526, 308, look(526, 308, 1.57), 0, {
        coat: [0.34, 0.4, 0.38],
        hood: [0.16, 0.12, 0.1],
        h: 0.92,
        gear: "crutch",
        arm: 0.5 + 0.5 * Math.sin(t * 2),
      });
    const eat = Math.min(5, Math.ceil(n * 0.7));
    for (let i = 0; i < eat; i++) {
      const k = itemAt([1, 4, 0, 5, 3], i);
      if (k === 1 && has("n1") && me && Math.abs(this.x - 522) < 14) continue;
      P(
        506 + k * 16,
        331,
        -1.57,
        0,
        {
          coat: itemAt(CLOTH, (k * 5 + 2) % 6),
          sit: true,
          arm: 0.4 + 0.4 * Math.max(0, Math.sin(t * 1.2 + k * 2)),
          h: 0.96,
        },
        2.2,
      );
    }
    // 通りを行き来する人。任務が進むほど増える
    const crowd = n ? 4 + n * 2 : 3;
    for (let i = 0; i < crowd; i++) {
      const s = 11 + ((i * 7) % 9),
        span = 240 + ((i * 97) % 420),
        x0 = 60 + ((i * 173) % 320),
        T = span / s,
        u = (t + i * 37) % (T * 2 + 8),
        rest = (u > T && u < T + 4) || u > T * 2 + 4,
        f = u < T ? u / T : u < T + 4 ? 1 : u < T * 2 + 4 ? 1 - (u - T - 4) / T : 0,
        x = x0 + f * span,
        y = 346 + ((i * 29) % 54) + Math.sin(x * 0.02 + i) * 4;
      P(x, y, rest ? look(x, y, i % 2 ? 1.4 : -1.4) : u < T ? 0 : Math.PI, rest ? 0 : x * 0.33, {
        coat: itemAt(CLOTH, i % 6),
        pack: i % 3 === 0,
        lamp: i % 5 === 1,
        h: 0.92 + (i % 4) * 0.05,
        ...(i % 2 === 1 && { hood: itemAt(CLOTH, (i + 2) % 6) }),
      });
    }
    if (n) {
      const hot = has("m2"),
        kids = hot ? Math.min(7, 3 + (n >> 1)) : 2;
      for (let i = 0; i < kids; i++) {
        if (hot && i % 2 === 0) {
          const a = i * 1.05 + 0.5;
          P(752 + Math.cos(a) * 17, 450 + Math.sin(a) * 15, a + Math.PI, 0, {
            coat: itemAt(CLOTH, (i + 3) % 6),
            h: 0.62,
            arm: 0.9,
            hood: [0.18, 0.14, 0.12],
          });
        } else {
          const w = t * 0.62 + i * 2.2,
            r1 = 34 + (i % 3) * 7,
            x = 752 + Math.cos(w) * r1,
            y = 449 + Math.sin(w) * 19;
          P(x, y, Math.atan2(Math.cos(w) * 19, -Math.sin(w) * r1), w * 11, {
            coat: itemAt(CLOTH, (i * 2 + 1) % 6),
            h: 0.6,
            ...(i % 3 === 1 && { scarf: [0.62, 0.5, 0.26] }),
            wind: 1,
          });
        }
      }
      P(
        808,
        473,
        look(808, 473, 1.57),
        0,
        { coat: [0.27, 0.26, 0.25], hood: [0.64, 0.63, 0.61], sit: true, h: 0.95, gear: "cane" },
        0.8,
      );
      P(700, 474, -0.4, 0, { coat: itemAt(CLOTH, 2), sit: true }, 0.8);
    }
    if (this.flags.includes("spare") && has("m5"))
      P(372, 742, look(372, 742, 2.2), 0, {
        coat: [0.22, 0.21, 0.23],
        hood: [0.5, 0.48, 0.45],
        gear: "owl",
      });
    if (has("m3"))
      P(452, 409, look(452, 409, 1.57), 0, {
        coat: [0.17, 0.18, 0.2],
        hood: [0.12, 0.11, 0.11],
        h: 1.08,
        gear: "umbrella",
      });
    if (has("f1") || has("f2"))
      for (let i = 0; i < 9; i++)
        P(
          344 + i * 31,
          408,
          -1.4 + Math.sin(i * 3) * 0.6,
          0,
          { coat: itemAt(CLOTH, (i * 5) % 6), sit: true, h: i % 3 === 2 ? 0.62 : 0.95 },
          0.3,
        );
    if (n)
      for (let i = 0; i < 2; i++)
        P(210 + i * 9, 716, 0.2, 0, {
          coat: [0.4, 0.36, 0.28],
          arm: 0.5 + 0.5 * Math.sin(t * 2 + i),
        });
  }
  /** 通りの看板と床の文字 */
  signs(r: Renderer, uv: AtlasUV) {
    const g = (
        k: keyof AtlasUV,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        c: C,
        e = 0,
        worn = 0,
      ) => {
        r.glyph(true, x, y, z, w, h, uv[k], ...c, e, 0, worn);
      },
      P: C = [0.8, 0.79, 0.75],
      on = this.stage;
    g("ctrl", 120, 332.6, 23.6, 20, 10, P);
    g("guild", 247, 332.6, 26, 26, 13, WARM, 0.8);
    g("rec", 348, 332.6, 21.6, 16, 8, P);
    g("med", 460, 330.8, 22, 11, 11, on >= 4 ? RED : [0.32, 0.31, 0.3], on >= 4 ? 0.8 : 0);
    g("meal", 545, 333.4, 25, 13, 13, WARM, 0.9);
    g("inn", 754, 331, 50, 24, 12, on >= 3 ? WARM : [0.34, 0.33, 0.32], on >= 3 ? 0.6 : 0);
    g("dock", 386, 501.2, 13, 32, 8, P);
    g("water", 640, 331, 14, 7, 7, P, 0, 0.2);
    r.glyph(false, MX, 762, 0.3, 36, 18, uv.out, 0.74, 0.7, 0.6, 0, 0, 0.3);
    r.glyph(false, 180, 560, 0.3, 60, 60, uv.seven, 0.7, 0.7, 0.68, 0, 0, 0.4);
    r.glyph(false, 275, 470, 0.3, 14, 14, uv.down, 0.7, 0.7, 0.68, 0, 0, 0.35);
  }
  far(r: Renderer) {
    const b = r.far,
      q = rng(77);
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
      m = 1,
      e = 0,
      c?: C,
    ) => r.box(b, x, y, z0, w, d, z1 - z0, yaw, 0, ...(c ?? G(t)), m, e, q());
    box(275, 650, -900, -14, 300, 290, 0.26);
    box(490, 300, -2600, -14, 900, 170, 0.27);
    box(750, 455, -300, -14, 200, 70, 0.25);
    box(490, 40, -5000, 260, 1300, 250, 0.25);
    for (const x of [150, 400, 640, 880]) box(x, 412, -700, -14, 12, 12, 0.2);
    // 通りの真下。崖に貼りついた住まいが、見えなくなる深さまで続く
    const cliff = (x0: number, x1: number, y: number, top: number, n: number, sp: number) => {
      for (let k = 0; k < n; k++) {
        const x = x0 + q() * (x1 - x0),
          z = top - 18 - Math.pow(q(), 1.4) * sp,
          a = z * -0.0009;
        if (q() < 0.12) {
          const w = 40 + q() * 90;
          box(x, y + 9, z - 4, z, w, 20, 0.34);
          for (let i = 0; i < w / 9; i++)
            box(x - w / 2 + i * 9, y + 19, z, z + 5, 0.8, 0.8, 0.3, 0, 3);
        } else {
          const w = 3 + q() * 2.6,
            on = q() < 0.66;
          box(
            x,
            y + 0.8,
            z,
            z + w * 1.15,
            w,
            1.6,
            0.1,
            0,
            3,
            on ? 0.34 + q() * 0.3 + a * 0.3 : 0,
            on ? [1, 0.7 + q() * 0.1, 0.4 + q() * 0.14] : G(0.1),
          );
        }
      }
    };
    for (const [x0, x1, y] of [
      [42, 228, 386],
      [322, 938, 386],
      [126, 424, 796],
      [652, 848, 491],
    ] as const) {
      cliff(x0, x1, y, -14, x1 - x0 > 400 ? 330 : 110, y > 480 && y < 500 ? 260 : 1900);
      for (let i = 0; i < (x1 - x0) / 60; i++) {
        const x = x0 + q() * (x1 - x0),
          h = 200 + q() * 1500;
        box(x, y + 3, -14 - h, -14, 3 + q() * 7, 6, 0.26);
      }
      for (let i = 0; i < 5; i++) {
        const z = -90 - i * i * 70 - q() * 60;
        box((x0 + x1) / 2, y + 10, z - 7, z, (x1 - x0) * (0.7 + q() * 0.3), 24, 0.32);
      }
    }
    // 対岸の街。崖の両側に、窓の列が底まで続く
    for (const [x, y, w, d] of [
      [-420, 700, 500, 1700],
      [1500, 700, 560, 1700],
      [560, 1900, 2600, 560],
    ] as const) {
      for (let k = 0; k < 11; k++) {
        const z = 120 - k * 460,
          o = (q() - 0.5) * 120;
        box(x + (w < d ? o : 0), y + (w < d ? 0 : o), z - 440, z, w, d, 0.24 + q() * 0.08);
        for (let i = 0; i < 26; i++) {
          const L = w < d ? d : w,
            u = (q() - 0.5) * L * 0.94,
            zz = z - 30 - q() * 380,
            on = q() < 0.62,
            s = 7 + q() * 9,
            ww = on ? 1 : 0.1;
          const fx = w < d ? (x < 0 ? x + o + w / 2 + 2 : x + o - w / 2 - 2) : x + u,
            fy = w < d ? y + u : y + o - d / 2 - 2;
          if (on)
            box(fx, fy, zz, zz + s * 1.1, w < d ? 3 : s, w < d ? s : 3, 0, 0, 3, 0.55 + q() * 0.4, [
              ww,
              0.7,
              0.42,
            ]);
          if (i % 7 === 0)
            box(
              fx + (w < d ? (x < 0 ? 30 : -30) : 0),
              fy - (w < d ? 0 : 30),
              zz - 8,
              zz,
              w < d ? 70 : 160,
              w < d ? 160 : 70,
              0.3,
            );
        }
      }
    }
    for (let k = 0; k < 9; k++) {
      const z = -260 - k * 330,
        y = 560 + (q() - 0.5) * 700,
        a = (q() - 0.5) * 0.3;
      box(560, y, z - 22, z, 2400, 30 + k * 8, 0.3, a);
      for (let i = 0; i < 12; i++)
        box(
          560 + (i - 6) * 150 * Math.cos(a),
          y + (i - 6) * 150 * Math.sin(a),
          z,
          z + 7,
          6,
          6,
          0,
          0,
          3,
          0.9,
          [1, 0.74, 0.46],
        );
    }
    for (let i = 0; i < 10; i++) box(460 + q() * 560, 540 + q() * 300, -4000, -30, 1.2, 1.2, 0.16);
    // 底の灯。毎晩ともる
    for (let i = 0; i < 90; i++) {
      const a = q() * 6.28,
        d = Math.sqrt(q()) * 700;
      box(
        620 + Math.cos(a) * d * 1.6,
        1000 + Math.sin(a) * d,
        -4600,
        -4580,
        22,
        22,
        0,
        0,
        3,
        1.4,
        [1, 0.72, 0.42],
      );
    }
  }
}
