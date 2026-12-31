import { itemAt } from "../core/collections";
// 戦場の生成・当たり判定・経路。街は奈落の上に載っている
import type { Renderer } from "../render/gl";
import { Scar } from "./scar";
import * as S from "./shaftmap";
import { passing } from "../render/whale";
import type { Rect } from "./shaftmap";
export interface Building {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  hp: number;
  max: number;
  ruin: boolean;
  seed: number;
  tone: number;
  sink: number;
  dead: boolean;
  prop: number;
  top?: { ax: number; ay: number; t: number; hit: boolean };
}
export interface Vent {
  x: number;
  y: number;
  r: number;
}
export type Rng = () => number;
export type MapKind =
  | "city"
  | "plant"
  | "tower"
  | "nine"
  | "shaft"
  | "deep"
  | "mill"
  | "lift"
  | "belly";
export const rng =
  (s: number): Rng =>
  () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
export const ROADS: [number, number, number, number] = [300, 900, 1500, 2100];
const RW = 96;
const CELL = 40,
  EDGE = [0, ...ROADS, 2400];
const lo = (i: number) => itemAt(EDGE, i) + (i ? RW / 2 : 0),
  hi = (i: number) => itemAt(EDGE, i + 1) - (i < 4 ? RW / 2 : 0);
// 床の抜けた街区 [列, 行, 左, 上, 右, 下] (割合)
const PITS: Record<MapKind, [number, number, number, number, number, number][]> = {
  city: [
    [1, 1, 0, 0, 1, 1],
    [3, 2, 0, 0.42, 1, 1],
    [0, 3, 0, 0, 1, 1],
    [4, 0, 0, 0, 1, 1],
    [4, 3, 0, 0, 1, 0.6],
    [1, 3, 0.55, 0.3, 1, 1],
  ],
  nine: [
    [2, 2, 0, 0, 1, 1],
    [1, 3, 0, 0, 0.5, 1],
    [3, 1, 0.4, 0, 1, 1],
    [0, 0, 0, 0, 1, 1],
    [4, 3, 0, 0, 1, 1],
    [0, 2, 0, 0, 1, 1],
    [3, 3, 0, 0.6, 0.6, 1],
  ],
  plant: [
    [0, 1, 0, 0, 1, 1],
    [4, 1, 0, 0, 1, 1],
    [0, 3, 0, 0, 1, 1],
    [4, 3, 0, 0, 1, 1],
    [1, 0, 0, 0, 1, 1],
    [3, 4, 0, 0, 1, 1],
    [3, 0, 0.3, 0, 1, 1],
  ],
  tower: [
    [1, 2, 0, 0, 1, 1],
    [3, 3, 0, 0, 1, 0.55],
    [0, 2, 0, 0, 1, 1],
    [4, 1, 0, 0, 1, 1],
    [4, 2, 0, 0, 1, 1],
    [0, 4, 0, 0, 1, 1],
    [3, 1, 0.5, 0.3, 1, 1],
  ],
  // 中央の二つと四方の穴から、下を行くものが見える
  deep: [
    [2, 1, 0, 0, 1, 1],
    [2, 3, 0, 0, 1, 0.62],
    [0, 2, 0, 0, 1, 1],
    [4, 2, 0, 0, 1, 1],
    [0, 0, 0, 0, 1, 1],
    [4, 0, 0, 0, 1, 1],
    [0, 4, 0, 0, 1, 1],
    [3, 3, 0.5, 0, 1, 1],
  ],
  shaft: [],
  mill: [],
  lift: [],
  belly: [],
};
/** 倒れていく建物の一段。足元の縁を軸に、輪切りにして回す */
const TOPT = 1.35,
  slices = 6;
export class World {
  b: Building[] = [];
  vents: Vent[] = [];
  tanks: { x: number; y: number; hp: number; t: number }[] = [];
  decks: Rect[] = [];
  ground: HTMLCanvasElement;
  W = 2400;
  H = 2400;
  N: number;
  M: number;
  nav: Uint8Array;
  private readonly queue: Int32Array;
  navDirty = false;
  scar: Scar;
  beams: [number, number, number, number][] = [];
  start: [number, number] = [1200, 2270];
  private curb: [number, number, number, number][] = [];
  constructor(
    public seed: number,
    public kind: MapKind,
  ) {
    const R = rng(seed * 7919);
    if (kind === "shaft") {
      this.W = 1280;
      this.H = 10720;
      this.start = [S.OX, S.OY + 80];
    }
    this.N = this.W / CELL;
    this.M = Math.ceil(this.H / CELL);
    this.nav = new Uint8Array(this.N * this.M);
    this.queue = new Int32Array(this.nav.length);
    this.scar = new Scar(this.W, this.H);
    const c = (this.ground = document.createElement("canvas"));
    const g = (
      (c.width = 1024),
      (c.height = kind === "shaft" ? 2048 : 1024),
      c.getContext("2d", { alpha: false })!
    );
    if (kind === "shaft") {
      this.shaft(R);
      g.fillStyle = "#00f";
      g.fillRect(0, 0, 1024, 2048);
      this.buildNav();
      return;
    }
    if (kind === "mill" || kind === "lift" || kind === "belly") {
      if (kind === "mill") this.mill(R);
      else if (kind === "belly") this.belly(R);
      else {
        this.decks = [{ x0: 860, y0: 860, x1: 1540, y1: 1540 }];
        this.start = [1200, 1400];
        this.vents.push({ x: 1200, y: 1200, r: 105 });
        for (const [x, y, w, d] of [
          [1200, 857, 680, 6],
          [1200, 1543, 680, 6],
          [857, 1200, 6, 680],
          [1543, 1200, 6, 680],
        ] as const)
          this.curb.push([x, y, w, d]);
      }
      g.fillStyle = "#00f";
      g.fillRect(0, 0, 1024, 1024);
      this.buildNav();
      return;
    }
    const plaza: [number, number, number][] = [[1200, 2250, 170]];
    if (kind === "plant") plaza.push([1200, 1200, 300]);
    if (kind === "tower") plaza.push([1200, 620, 420]);
    if (kind === "nine") plaza.push([1200, 640, 150]);
    // 床
    const pits: Rect[] = PITS[kind].map(([i, j, a, b, e, f]) => {
      const x = lo(i),
        y = lo(j),
        w = hi(i) - x,
        h = hi(j) - y;
      return { x0: x + w * a, y0: y + h * b, x1: x + w * e, y1: y + h * f };
    });
    for (const r of ROADS) {
      this.decks.push(
        { x0: r - RW / 2, y0: 0, x1: r + RW / 2, y1: 2400 },
        { x0: 0, y0: r - RW / 2, x1: 2400, y1: r + RW / 2 },
      );
    }
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        const q = { x0: lo(i), y0: lo(j), x1: hi(i), y1: hi(j) },
          p = pits.find((p) => p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0);
        if (!p) {
          this.decks.push(q);
          continue;
        }
        for (const d of [
          { ...q, y1: p.y0 },
          { ...q, y0: p.y1 },
          { x0: q.x0, x1: p.x0, y0: p.y0, y1: p.y1 },
          { x0: p.x1, x1: q.x1, y0: p.y0, y1: p.y1 },
        ])
          if (d.x1 - d.x0 > 2 && d.y1 - d.y0 > 2) this.decks.push(d);
      }
    for (const p of pits) {
      this.curb.push(
        [(p.x0 + p.x1) / 2, p.y0 - 3, p.x1 - p.x0, 6],
        [(p.x0 + p.x1) / 2, p.y1 + 3, p.x1 - p.x0, 6],
        [p.x0 - 3, (p.y0 + p.y1) / 2, 6, p.y1 - p.y0],
        [p.x1 + 3, (p.y0 + p.y1) / 2, 6, p.y1 - p.y0],
      );
      if (p.x1 - p.x0 > 400 && p.y1 - p.y0 > 250 && this.beams.length < 3)
        this.beams.push([
          (p.x0 + p.x1) / 2 + (R() - 0.5) * 160,
          (p.y0 + p.y1) / 2,
          120 + R() * 60,
          0.75 + R() * 0.3,
        ]);
    }
    for (const [x, y, w, d] of [
      [1200, -3, 2400, 6],
      [1200, 2403, 2400, 6],
      [-3, 1200, 6, 2400],
      [2403, 1200, 6, 2400],
    ] as const)
      this.curb.push([x, y, w, d]);
    const hole = (x: number, y: number, r: number) =>
      pits.some((p) => x > p.x0 - r && x < p.x1 + r && y > p.y0 - r && y < p.y1 + r);
    const add = (
      x: number,
      y: number,
      w: number,
      d: number,
      h: number,
      ruin = false,
      prop = 0,
      hp = 0,
    ) => {
      const m = hp || (prop ? 60 : 300 + (w * d * h) / 1800);
      this.b.push({
        x,
        y,
        w,
        d,
        h,
        hp: m,
        max: m,
        ruin,
        seed: R(),
        tone: 0.27 + R() * 0.12,
        sink: 0,
        dead: false,
        prop,
      });
    };
    if (kind === "tower") {
      add(1200, 90, 460, 170, 300, true, 0, 1e9);
      add(1200, 105, 250, 130, 190, false, 0, 1e9);
      add(890, 150, 110, 150, 210, true, 0, 1e9);
      add(1510, 150, 110, 150, 250, true, 0, 1e9);
    }
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        const x0 = lo(i) + 14,
          x1 = hi(i) - 14,
          y0 = lo(j) + 14,
          y1 = hi(j) - 14,
          nine = kind === "nine",
          small = x1 - x0 < 300;
        const nx = small ? (nine ? 2 : 1) : (nine ? 4 : 2) + (R() < 0.4 ? 1 : 0),
          ny = y1 - y0 < 300 ? (nine ? 2 : 1) : (nine ? 3 : 2) + (R() < 0.4 ? 1 : 0),
          cw = (x1 - x0) / nx,
          ch = (y1 - y0) / ny;
        for (let a = 0; a < nx; a++)
          for (let e = 0; e < ny; e++) {
            const cx = x0 + (a + 0.5) * cw,
              cy = y0 + (e + 0.5) * ch;
            if (
              plaza.some(
                (p) => Math.hypot(p[0] - cx, p[1] - cy) < p[2] + Math.max(cw, ch) * 0.35,
              ) ||
              hole(cx, cy, Math.max(cw, ch) * 0.45)
            )
              continue;
            if (kind === "tower" && cy < 300 && Math.abs(cx - 1200) < 460) continue;
            if (R() < (nine ? 0.16 : 0.2)) {
              for (let k = 0; k < 3; k++)
                add(
                  cx + (R() - 0.5) * cw * 0.7,
                  cy + (R() - 0.5) * ch * 0.7,
                  14 + R() * 18,
                  10 + R() * 10,
                  8 + R() * 8,
                  false,
                  1,
                );
              continue;
            }
            const f = nine ? 0.1 : 0,
              w = cw * (0.5 + f + R() * 0.24),
              d = ch * (0.46 + f + R() * 0.24),
              ruin = R() < (kind === "plant" ? 0.2 : nine ? 0.22 : 0.38),
              h = nine ? 30 + R() * 58 : kind === "plant" ? 34 + R() * 60 : 46 + R() * R() * 150;
            add(
              cx + (R() - 0.5) * Math.max(0, cw - w - 44) * 0.8,
              cy + (R() - 0.5) * Math.max(0, ch - d - 44) * 0.8,
              w,
              d,
              h,
              ruin,
            );
            if (!ruin)
              for (let k = 0; k < (nine ? 2 : 1); k++)
                if (R() < 0.65) {
                  const p = this.b[this.b.length - 1 - k];
                  if (!p || p.prop) continue;
                  add(
                    p.x + (R() - 0.5) * w * 0.5,
                    p.y + (R() - 0.5) * d * 0.4,
                    w * (0.24 + R() * 0.2),
                    d * (0.24 + R() * 0.2),
                    h + 10 + R() * 26,
                    false,
                    9,
                    1e8,
                  );
                }
          }
      }
    for (let k = 0; k < 90; k++) {
      const v = R() < 0.5,
        r = itemAt(ROADS, (R() * ROADS.length) | 0),
        s = 80 + R() * 2240,
        o = (R() - 0.5) * (RW - 24),
        x = v ? r + o : s,
        y = v ? s : r + o;
      if (plaza.some((p) => Math.hypot(p[0] - x, p[1] - y) < p[2] * 0.7)) continue;
      const bar = R() < 0.3;
      add(x, y, bar ? 26 : v ? 10 : 21, bar ? 6 : v ? 21 : 10, bar ? 9 : 8, false, bar ? 2 : 1);
    }
    for (const x of ROADS)
      for (const y of ROADS) if (R() < 0.5) this.vents.push({ x: x + 30, y: y - 30, r: 105 });
    if (kind !== "city") this.vents.push({ x: 1200, y: 1980, r: 105 });
    for (let k = 0; k < 60 && this.tanks.length < 13; k++) {
      const x = 120 + R() * 2160,
        y = 120 + R() * 2160;
      if (
        this.free(x, y, 20) &&
        Math.hypot(x - 1200, y - 2270) > 260 &&
        Math.hypot(x - 1200, y - 1200) > 200
      )
        this.tanks.push({ x, y, hp: 60, t: -1 });
    }
    // 路面図
    const q = 1024 / 2400;
    g.fillStyle = "#000";
    g.fillRect(0, 0, 1024, 1024);
    g.scale(q, q);
    g.globalCompositeOperation = "lighter";
    g.filter = "blur(1px)";
    g.fillStyle = "#00f";
    for (const p of plaza) {
      g.beginPath();
      g.arc(p[0], p[1], p[2] * 0.95, 0, 7);
      g.fill();
    }
    if (kind === "nine" || kind === "plant") {
      g.fillStyle = kind === "nine" ? "#0000a0" : "#000070";
      g.fillRect(0, 0, 2400, 2400);
    }
    for (const r of ROADS) {
      g.globalCompositeOperation = "lighten";
      g.fillStyle = "#f00";
      g.fillRect(r - RW / 2, 0, RW, 2400);
      g.fillRect(0, r - RW / 2, 2400, RW);
    }
    g.fillStyle = "#0f0";
    g.globalCompositeOperation = "lighter";
    for (const r of ROADS)
      for (let z = 0; z < 2400; z += 44) {
        if (ROADS.some((k) => Math.abs(k - z - 12) < 70)) continue;
        g.fillRect(r - 2, z, 4, 24);
        g.fillRect(z, r - 2, 24, 4);
      }
    for (const x of ROADS)
      for (const y of ROADS)
        for (let k = -36; k <= 36; k += 12) {
          g.fillRect(x + k - 3, y + 56, 6, 18);
          g.fillRect(x + k - 3, y - 74, 6, 18);
        }
    this.buildNav();
  }
  private shaft(R: Rng) {
    const m = (q: Rect): Rect => ({
      x0: q.x0 + S.OX,
      y0: q.y0 + S.OY,
      x1: q.x1 + S.OX,
      y1: q.y1 + S.OY,
    });
    this.decks = S.DECKS.map(m);
    const add = (q: Rect, h: number, hp: number, prop: number) => {
      const w = q.x1 - q.x0,
        d = q.y1 - q.y0;
      this.b.push({
        x: (q.x0 + q.x1) / 2,
        y: (q.y0 + q.y1) / 2,
        w,
        d,
        h,
        hp,
        max: hp,
        ruin: false,
        seed: R(),
        tone: 0.3,
        sink: 0,
        dead: false,
        prop,
      });
    };
    for (const s of S.SOLIDS)
      if (s !== S.GATE)
        add(m(s), s.h, s.brk ? 380 + ((s.x1 - s.x0) * (s.y1 - s.y0)) / 60 : 1e9, s.brk ? 0 : 8);
    for (const [x, y, w, d, h] of S.CRATES) add(m(S.R(x, y, w, d)), h, 60, 1);
    for (const s of S.SHOPS)
      add(m(S.R(-430 + s.w / 2 - 12, s.y + 6, s.w * 0.62, s.d * 0.66)), s.h + 34, 1e8, 9);
    this.tanks = S.TANKS.map(([x, y]) => ({ x: x + S.OX, y: y + S.OY, hp: 60, t: -1 }));
    this.beams = [
      [S.OX, S.OY - 9140, 170, 1],
      [S.OX - 300, S.OY - 1960, 250, 0.85],
      [S.OX + 420, S.OY - 4700, 360, 0.6],
    ];
    this.vents.push(
      { x: S.OX - 60, y: S.OY - 3420, r: 105 },
      { x: S.OX + 250, y: S.OY - 8900, r: 105 },
      { x: S.OX - 300, y: S.OY - 9420, r: 105 },
    );
  }
  /** 屋内。部屋と通路を先に決め、残りを建物の塊で埋める */
  rooms: Rect[] = [];
  lamps: [number, number, number][] = [];
  belts: { x0: number; y0: number; x1: number; y1: number; vx: number; vy: number; z: number }[] =
    [];
  press: { x: number; y: number; s: number; per: number; t: number; z: number }[] = [];
  run = 0;
  private mill(R: Rng) {
    const q = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
    this.rooms = [
      q(960, 2000, 1440, 2360),
      q(640, 1240, 1760, 1920),
      q(120, 1160, 560, 1960),
      q(1840, 1160, 2280, 1960),
      q(560, 320, 1840, 1080),
      q(1120, 1920, 1280, 2000),
      q(560, 1480, 640, 1640),
      q(1760, 1480, 1840, 1640),
      q(1120, 1080, 1280, 1240),
      q(240, 760, 400, 1160),
      q(240, 640, 560, 760),
      q(2000, 760, 2160, 1160),
      q(1840, 640, 2160, 760),
    ];
    this.decks = [q(0, 0, 2400, 2400)];
    this.start = [1200, 2250];
    const N = 60,
      g = new Uint8Array(N * N);
    for (const r of this.rooms)
      for (let y = r.y0 / 40; y < r.y1 / 40; y++)
        for (let x = r.x0 / 40; x < r.x1 / 40; x++) g[y * N + x] = 1;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (g[y * N + x]) continue;
        let w = 1,
          h = 1;
        while (x + w < N && w < 14 && !g[y * N + x + w]) w++;
        grow: while (y + h < N && h < 14) {
          for (let i = 0; i < w; i++) if (g[(y + h) * N + x + i]) break grow;
          h++;
        }
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[(y + j) * N + x + i] = 2;
        this.b.push({
          x: (x + w / 2) * 40,
          y: (y + h / 2) * 40,
          w: w * 40,
          d: h * 40,
          h: 56,
          hp: 1e9,
          max: 1e9,
          ruin: false,
          seed: R() * 0.4,
          tone: 0.2 + R() * 0.03,
          sink: 0,
          dead: false,
          prop: 0,
        });
      }
    const add = (
      x: number,
      y: number,
      w: number,
      d: number,
      h: number,
      hp: number,
      prop = 0,
      tone = 0.3,
    ) =>
      this.b.push({
        x,
        y,
        w,
        d,
        h,
        hp,
        max: hp,
        ruin: false,
        seed: R() * 0.4,
        tone,
        sink: 0,
        dead: false,
        prop,
      });
    // 粉箱と挽き台。壊せるので、道にも盾にもなる
    for (const [x, y, w, d, h] of [
      [820, 1360, 110, 70, 44],
      [1580, 1360, 110, 70, 44],
      [820, 1800, 110, 70, 44],
      [1580, 1800, 110, 70, 44],
      [220, 1290, 90, 90, 60],
      [220, 1560, 90, 90, 60],
      [220, 1830, 90, 90, 60],
      [2180, 1290, 90, 90, 60],
      [2180, 1560, 90, 90, 60],
      [2180, 1830, 90, 90, 60],
      [760, 480, 80, 120, 50],
      [1640, 480, 80, 120, 50],
      [980, 900, 70, 70, 40],
      [1420, 900, 70, 70, 40],
    ] as const)
      add(x, y, w, d, h, 520 + (w * d * h) / 1400);
    for (let i = 0; i < 74; i++) {
      const r = itemAt(this.rooms, i % 5),
        x = r.x0 + 30 + R() * (r.x1 - r.x0 - 60),
        y = r.y0 + 30 + R() * (r.y1 - r.y0 - 60);
      if (Math.hypot(x - 1200, y - 2250) < 90 || Math.abs(y - 1580) < 60 || !this.free(x, y, 12))
        continue;
      add(x, y, 15 + R() * 6, 11 + R() * 4, 7 + R() * 4, 40, 1, 0.5 + R() * 0.16);
    }
    this.belts = [
      { ...q(640, 1520, 1760, 1600), vx: 1, vy: 0, z: 0 },
      { ...q(1160, 320, 1240, 1080), vx: 0, vy: 1, z: 0 },
      { ...q(400, 1160, 470, 1960), vx: 0, vy: -1, z: 1 },
      { ...q(1930, 1160, 2000, 1960), vx: 0, vy: -1, z: 2 },
    ];
    (
      [
        [820, 1560],
        [1060, 1560],
        [1340, 1560],
        [1580, 1560],
        [1200, 460],
        [1200, 700],
        [1200, 940],
      ] as const
    ).forEach(([x, y], i) =>
      this.press.push({ x, y, s: 42, per: 3.4 + (i % 3) * 0.5, t: i * 0.7, z: i < 4 ? 0 : 1 }),
    );
    for (const r of this.rooms) {
      const w = r.x1 - r.x0,
        h = r.y1 - r.y0,
        nx = Math.max(1, Math.round(w / 260)),
        ny = Math.max(1, Math.round(h / 270));
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          this.lamps.push([
            r.x0 + ((i + 0.5) * w) / nx,
            r.y0 + ((j + 0.5) * h) / ny,
            r.x1 < 600 ? 1 : r.x0 > 1700 ? 2 : r.y1 < 1300 ? 3 : 0,
          ]);
    }
    this.vents.push(
      { x: 1330, y: 2090, r: 105 },
      { x: 700, y: 1700, r: 105 },
      { x: 1700, y: 980, r: 105 },
    );
    for (const [x, y] of [
      [1480, 1290],
      [900, 1880],
      [480, 1220],
      [1900, 1900],
      [640, 1020],
      [1760, 380],
    ] as const)
      this.tanks.push({ x, y, hp: 60, t: -1 });
  }
  /** ハクゲイの腹。長い身廊と、左右の弁の窪み */
  alcove: [number, number][] = [];
  vats: { x: number; y: number; n: number; on: boolean }[] = [];
  private belly(R: Rng) {
    const q = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
    this.alcove = [
      [755, 1760],
      [1645, 1210],
      [755, 660],
    ];
    this.decks = [{ ...q(0, 0, 2400, 2400), own: true }];
    this.start = [1330, 2190];
    this.run = 1;
    this.belts = [{ ...q(1166, 260, 1234, 2300), vx: 0, vy: -1, z: 0 }];
    const wall = (x0: number, y0: number, x1: number, y1: number) =>
      this.b.push({
        x: (x0 + x1) / 2,
        y: (y0 + y1) / 2,
        w: x1 - x0,
        d: y1 - y0,
        h: 200,
        hp: 1e9,
        max: 1e9,
        ruin: false,
        seed: R(),
        tone: 0.2,
        sink: 0,
        dead: false,
        prop: 8,
      });
    wall(0, 0, 2400, 270);
    wall(0, 2300, 2400, 2400);
    for (const s of [0, 1]) {
      let y = 270;
      for (const [, ay] of this.alcove
        .filter((a) => (a[0] > 1200 ? 1 : 0) === s)
        .sort((a, b) => a[1] - b[1])) {
        wall(s ? 1540 : 0, y, s ? 2400 : 860, ay - 85);
        wall(s ? 1720 : 0, ay - 85, s ? 2400 : 680, ay + 85);
        y = ay + 85;
      }
      wall(s ? 1540 : 0, y, s ? 2400 : 860, 2300);
    }
    // 塔の番号がついた熱槽。七がいちばん多く、五だけが空
    const seq = [
      7, 1, 7, 3, 2, 7, 4, 7, 5, 6, 7, 1, 7, 2, 7, 3, 7, 4, 7, 6, 5, 7, 7, 1, 7, 2, 7, 7, 3, 7,
    ];
    let k = 0;
    for (const [y, xs] of [
      [2030, [930, 1060, 1440]],
      [1890, [1330, 1470]],
      [1610, [930, 1090, 1310]],
      [1480, [1450]],
      [1340, [940, 1070]],
      [1100, [1000, 1320]],
      [960, [930, 1450]],
      [820, [1090, 1330, 1460]],
      [560, [1010, 1400]],
      [440, [930, 1310, 1470]],
    ] as [number, number[]][])
      for (const x of xs) {
        const n = itemAt(seq, k++ % seq.length);
        this.vats.push({ x, y, n, on: n !== 5 });
        this.b.push({
          x,
          y,
          w: 84,
          d: 62,
          h: 54,
          hp: 1e9,
          max: 1e9,
          ruin: false,
          seed: R(),
          tone: 0.3,
          sink: 0,
          dead: false,
          prop: 8,
        });
      }
  }
  /** 漢数字を、箱の上に白く書く */
  static numeral(n: number) {
    const segments = World.NUM[n];
    if (!segments) throw new RangeError(`Unknown numeral ${n}`);
    return segments;
  }
  private static NUM: Record<number, [number, number, number, number][]> = {
    1: [[0, 0, 22, 0]],
    2: [
      [0, -6, 15, 0],
      [0, 6, 23, 0],
    ],
    3: [
      [0, -8, 17, 0],
      [0, 0, 14, 0],
      [0, 8, 23, 0],
    ],
    4: [
      [0, -9, 23, 0],
      [0, 9, 23, 0],
      [-11, 0, 18, 1],
      [11, 0, 18, 1],
      [-4, -3, 11, 1],
      [4, -3, 11, 1],
    ],
    5: [
      [0, -9, 20, 0],
      [-2, 0, 17, 1],
      [0, -1, 15, 0],
      [6, 4, 11, 1],
      [0, 9, 23, 0],
    ],
    6: [
      [0, -10, 5, 1],
      [0, -4, 23, 0],
      [-5, 5, 11, 1.9],
      [5, 5, 11, 1.2],
    ],
    7: [
      [0, -1, 23, -0.12],
      [-2, 0, 18, 1],
      [4, 9, 12, 0],
      [10, 6, 6, 1],
    ],
  };
  private ventral(r: Renderer, t: number) {
    const cy = r.camY,
      on = this.run;
    for (let j = Math.floor((cy - 620) / 120); j < (cy + 620) / 120; j++)
      for (const [x, w] of [
        [1010, 312],
        [1390, 312],
        [760, 190],
        [1640, 190],
      ] as const) {
        const y = j * 120 + 60;
        if (y > 240 && y < 2340)
          r.box(
            r.deck,
            x,
            y,
            -26,
            w - 2,
            118,
            26,
            0,
            0,
            0.33,
            0.325,
            0.32,
            5,
            0,
            ((j * 7 + x) % 13) / 13,
          );
      }
    r.box(r.mid, 1200, 1300, -150, 3000, 3600, 40, 0, 0, 0.1, 0.096, 0.092, 3);
    // 床の溝を、箱が前へ運ばれていく
    r.box(r.mid, 1200, 1280, -90, 70, 2100, 10, 0, 0, 0.12, 0.11, 0.11, 3);
    for (const s of [-1, 1])
      r.addBox(1200 + s * 36, 1280, -4, 4, 2100, 7, 0, 0, 0.46, 0.42, 0.34, 3);
    const sp = 74 * on;
    this.beltT += sp / 60;
    for (let i = 0; i < 30; i++) {
      const y = 2300 - ((i * 72 + this.beltT) % 2160);
      if (Math.abs(y - cy) > 640) continue;
      const n = i % 5 === 2 ? 0 : 1;
      r.box(r.mid, 1200, y, -80, 46, 44, 34, 0, 0.06, 0.34, 0.33, 0.32, 0);
      r.box(r.mid, 1200, y, -64, 48, 46, 5, 0, 0, 1, 0.36, 0.12, 3, n * 0.9);
      if (n) {
        r.addLight(1200, y, 6, 90, 0.42, 0.15, 0.05);
      }
      if (i % 2) r.addBox(1200, y + 20, -2, 70, 3, 3, 0, 0, 0.3, 0.29, 0.28, 3);
    }
    // 肋骨。床から立ち、頭の上で内へ曲がる
    for (let j = 0; j < 13; j++) {
      const y = 330 + j * 165;
      if (Math.abs(y - cy) > 760) continue;
      for (const s of [-1, 1]) {
        if (this.alcove.some((a) => (a[0] > 1200 ? 1 : -1) === s && Math.abs(a[1] - y) < 96))
          continue;
        const X = 1200 + s * 340;
        for (let k = 0; k < 7; k++) {
          const z = k * 46,
            u = k / 6,
            inn = u ** 2.6 * 84;
          r.addBox(
            X + s * 22 - s * inn,
            y,
            z,
            46 - k * 3,
            30 - k * 1.5,
            48,
            0,
            0,
            0.62 - k * 0.02,
            0.61 - k * 0.02,
            0.59 - k * 0.02,
            5,
            0,
            0.2 + k * 0.1,
            -s * (6 + k * 4),
          );
        }
        r.addSpr(1, X - s * 6, y + 40, 40, 34, 34, 0, 1, 0.5, 0.2, 0.4 * on);
        r.addLight(
          X - s * 20,
          y + 60,
          24,
          170,
          0.55 * on + 0.06,
          0.24 * on + 0.05,
          0.1 * on + 0.05,
        );
      }
    }
    for (const s of [-1, 1])
      r.box(r.mid, 1200 + s * 1180, 1300, -60, 900, 3400, 255, 0, 0, 0.13, 0.125, 0.12, 5, 0, 0.4);
    for (const y of [-120, 2620])
      r.box(r.mid, 1200, y, -60, 1500, 740, 250, 0, 0, 0.15, 0.145, 0.14, 5, 0, 0.6);
    // 側壁。管が前へ走る
    for (const s of [-1, 1])
      for (let j = Math.floor((cy - 760) / 170); j < (cy + 760) / 170; j++) {
        const y = j * 170 + 85;
        if (this.alcove.some((a) => (a[0] > 1200 ? 1 : -1) === s && Math.abs(a[1] - y) < 125)) {
          r.addBox(1200 + s * 620, y, 0, 200, 170, 190, 0, 0, 0.2, 0.195, 0.19, 5, 0, 0.3);
          continue;
        }
        r.addBox(
          1200 + s * 470,
          y,
          0,
          240,
          170,
          196,
          0,
          0,
          0.24,
          0.235,
          0.23,
          5,
          0,
          ((j * 5) % 7) / 7,
        );
        for (const [z, w] of [
          [30, 16],
          [74, 11],
          [112, 20],
        ] as const)
          r.addBox(
            1200 + s * (344 - w * 0.2),
            y,
            z,
            w,
            170,
            w,
            0,
            0.05,
            0.4,
            0.34,
            0.28,
            0,
            0,
            z * 0.01,
          );
      }
    for (const v of this.vats) {
      if (!r.vis(v.x, v.y, 80, 50)) continue;
      r.addBox(v.x, v.y, 0, 84, 62, 54, 0, 0.04, 0.42, 0.41, 0.4, 5, 0, v.n * 0.13);
      for (const z of [12, 34])
        r.addBox(
          v.x,
          v.y,
          z,
          85.5,
          63.5,
          4,
          0,
          0,
          v.on ? 1 : 0.15,
          v.on ? 0.36 : 0.14,
          v.on ? 0.13 : 0.13,
          3,
          v.on ? 0.5 + 0.3 * Math.sin(t * 2 + v.x) : 0,
        );
      for (const [x, y, l, a] of World.numeral(v.n))
        r.addBox(
          v.x + x * 1.25,
          v.y + y * 1.25,
          54,
          l * 1.25,
          3.6,
          0.8,
          a * 1.571,
          0,
          0.92,
          0.92,
          0.9,
          3,
        );
      if (v.on) r.addLight(v.x, v.y + 30, 16, 110, 0.5, 0.18, 0.06);
    }
    for (const [x, y] of this.alcove) r.addLight(x, y, 60, 240, 0.55, 0.5, 0.46);
    r.addLight(1200, 330, 40, 260, 0.3, 0.3, 0.32);
  }
  private beltT = 0;
  /** 搬送帯が足もとを運ぶ速さ */
  drift(x: number, y: number): [number, number] {
    if (this.kind === "belly" && this.run <= 0) return [0, 0];
    for (const b of this.belts)
      if (this.run > b.z && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)
        return [b.vx * 74, b.vy * 74];
    return [0, 0];
  }
  private indoor(r: Renderer, t: number) {
    for (const b of this.belts) {
      const on = this.run > b.z,
        hz = b.vx !== 0,
        L = hz ? b.x1 - b.x0 : b.y1 - b.y0,
        W = hz ? b.y1 - b.y0 : b.x1 - b.x0,
        cx = (b.x0 + b.x1) / 2,
        cy = (b.y0 + b.y1) / 2;
      r.addBox(cx, cy, 0, b.x1 - b.x0, b.y1 - b.y0, 0.5, 0, 0, 0.13, 0.13, 0.14, 3);
      for (const s of [-1, 1])
        r.addBox(
          hz ? cx : cx + (s * W) / 2,
          hz ? cy + (s * W) / 2 : cy,
          0,
          hz ? L : 4,
          hz ? 4 : L,
          3,
          0,
          0,
          0.46,
          0.4,
          0.26,
          3,
        );
      const n = (L / 28) | 0,
        o = on ? (t * 74) % 28 : 0;
      for (let i = 0; i < n; i++) {
        const u = (i * 28 + o) * (b.vx + b.vy) + (b.vx + b.vy > 0 ? 0 : L),
          x = hz ? b.x0 + u : cx,
          y = hz ? cy : b.y0 + u;
        if (r.vis(x, y, 40))
          r.addBox(x, y, 0.5, hz ? 3 : W - 8, hz ? W - 8 : 3, 0.8, 0, 0, 0.27, 0.27, 0.28, 3);
      }
    }
    for (const p of this.press) {
      if (!r.vis(p.x, p.y, 90)) continue;
      const on = this.run > p.z,
        u = p.t % p.per,
        k = !on ? 0 : u < 0.16 ? u / 0.16 : u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.9),
        z = 46 * (1 - k),
        warn = on && u > p.per - 1;
      for (const s of [-1, 1])
        for (const q of [-1, 1])
          r.addBox(p.x + s * (p.s + 5), p.y + q * (p.s + 5), 0, 8, 8, 62, 0, 0, 0.3, 0.3, 0.31);
      r.addBox(p.x, p.y, z + 1, p.s * 1.7, p.s * 1.7, 13, 0, 0.06, 0.4, 0.38, 0.34, 0);
      r.addBox(p.x, p.y, z + 14, 20, 20, Math.max(2, 52 - z), 0, 0, 0.52, 0.52, 0.53);
      if (warn) {
        const e = 0.5 + 0.5 * Math.sin(t * 24);
        for (const s of [-1, 1]) {
          r.addSpr(5, p.x + s * p.s, p.y, 1.5, p.s, 2.4, 1.571, 1, 0.16, 0.08, e);
          r.addSpr(5, p.x, p.y + s * p.s, 1.5, p.s, 2.4, 0, 1, 0.16, 0.08, e);
        }
        r.addLight(p.x, p.y, 6, 110, 0.7 * e, 0.12 * e, 0.06 * e);
      }
    }
    for (const [x, y, z] of this.lamps) {
      if (!r.vis(x, y, 230)) continue;
      const on =
          z === 0 ? (this.run > 0 ? 1 : 0.55) : this.run > (z === 3 ? 1 : 0) || z === 0 ? 1 : 0.34,
        f = on < 1 && Math.sin(t * 19 + x) > 0.93 ? 0.4 : 1;
      r.addBox(x, y, 70, 4, 4, 3, 0, 0.3, 0.2, 0.2, 0.2, 3);
      r.addLight(x, y, 40, 230, 0.8 * on * f, 0.58 * on * f, 0.32 * on * f);
    }
  }
  /** 昇降機。壁のほうが下がっていく */
  rise = 0;
  private liftway(r: Renderer) {
    const H = 150,
      o = this.rise % H,
      f0 = Math.floor(this.rise / H);
    for (let k = -9; k <= 1; k++) {
      const z = k * H - o + H,
        f = f0 + k + 1,
        dim = Math.max(0.2, 1 + Math.min(0, z) / 1500),
        h = Math.abs(Math.sin(f * 91.7) * 4375) % 1;
      for (let e = 0; e < 4; e++) {
        if (e === 1 && z > -20) continue;
        const ns = e < 2,
          sg = e % 2 ? 1 : -1,
          d = 400 + 26,
          x = ns ? 1200 : 1200 + sg * d,
          y = ns ? 1200 + sg * d : 1200;
        if (e > 1 && z > 90) continue;
        r.box(
          r.mid,
          x,
          y,
          z,
          ns ? 860 : 34,
          ns ? 34 : 860,
          26,
          0,
          0,
          0.36 * dim,
          0.36 * dim,
          0.37 * dim,
          1,
          0,
          h,
        );
        r.box(
          r.mid,
          ns ? x : x + sg * 40,
          ns ? y + sg * 40 : y,
          z - H + 26,
          ns ? 900 : 30,
          ns ? 30 : 900,
          H,
          0,
          0,
          0.23 * dim,
          0.23 * dim,
          0.24 * dim,
          1,
          0,
          h * 0.5,
        );
        for (let i = 0; i < 9; i++) {
          const q = Math.abs(Math.sin(f * 12.9 + i * 78.2 + e * 37) * 43758) % 1;
          if (q < 0.3) continue;
          const u = -330 + i * 82;
          const X = ns ? x + u : x + sg * 24,
            Y = ns ? y + sg * 24 : y + u;
          r.box(
            r.mid,
            X,
            Y,
            z - 74,
            ns ? 26 : 3,
            ns ? 3 : 26,
            34,
            0,
            0,
            0.07,
            0.075,
            0.085,
            3,
            0,
            q,
          );
          if (q > 0.95) {
            r.box(
              r.mid,
              X,
              Y,
              z - 70,
              ns ? 22 : 3.6,
              ns ? 3.6 : 22,
              26,
              0,
              0,
              1,
              0.74,
              0.46,
              3,
              0.5,
              q,
            );
          }
        }
      }
    }
    for (const s of [-1, 1])
      for (const q of [-1, 1]) {
        const x = 1200 + s * 356,
          y = 1200 + q * 356;
        r.box(r.mid, x, y, -1500, 22, 22, q > 0 ? 1480 : 1700, 0, 0, 0.3, 0.3, 0.31, 1, 0, 0.4);
        r.addBox(x - s * 24, y - q * 24, 0, 26, 26, 16, 0, 0.1, 0.42, 0.38, 0.27, 0);
      }
    for (const s of [-1, 1]) r.addLight(1200 + s * 250, 1200 - s * 120, 60, 330, 0.3, 0.32, 0.36);
    r.addLight(1200, 1200, 70, 420, 0.28, 0.29, 0.32);
  }
  /** 建物のうち、もう削れてなくなった割合 */
  worn(b: Building) {
    let n = 0,
      o = 0;
    for (let y = b.y - b.d / 2 + 4; y < b.y + b.d / 2; y += 8)
      for (let x = b.x - b.w / 2 + 4; x < b.x + b.w / 2; x += 8) {
        n++;
        if (this.scar.open(x, y)) o++;
      }
    return n ? o / n : 0;
  }
  solid(b: Building) {
    return !b.dead && (b.prop === 0 || b.prop === 8);
  }
  onDeck(x: number, y: number, m = 0): boolean {
    const f = (a: number, b: number) => {
      for (const d of this.decks) if (a > d.x0 && a < d.x1 && b > d.y0 && b < d.y1) return true;
      return false;
    };
    return m ? f(x - m, y) && f(x + m, y) && f(x, y - m) && f(x, y + m) : f(x, y);
  }
  buildNav() {
    const { N, M } = this;
    this.nav.fill(0);
    this.navDirty = false;
    for (let j = 0; j < M; j++)
      for (let i = 0; i < N; i++)
        if (!this.onDeck((i + 0.5) * CELL, (j + 0.5) * CELL, 10)) this.nav[j * N + i] = 1;
    for (const b of this.b)
      if (this.solid(b)) {
        const m = 15,
          x0 = Math.floor((b.x - b.w / 2 - m) / CELL + 0.5),
          x1 = Math.floor((b.x + b.w / 2 + m) / CELL - 0.5),
          y0 = Math.floor((b.y - b.d / 2 - m) / CELL + 0.5),
          y1 = Math.floor((b.y + b.d / 2 + m) / CELL - 0.5);
        for (let y = Math.max(0, y0); y <= Math.min(M - 1, y1); y++)
          for (let x = Math.max(0, x0); x <= Math.min(N - 1, x1); x++) this.nav[y * N + x] = 1;
      }
  }
  flow(tx: number, ty: number, out: Int16Array) {
    if (this.navDirty) this.buildNav();
    const { N, M } = this;
    out.fill(-1);
    const q = this.queue;
    let h = 0,
      t = 0;
    const cx = Math.max(0, Math.min(N - 1, (tx / CELL) | 0)),
      cy = Math.max(0, Math.min(M - 1, (ty / CELL) | 0));
    q[t++] = cy * N + cx;
    out[cy * N + cx] = 0;
    const visit = (j: number, d: number) => {
      if (out[j] === -1 && !this.nav[j]) {
        out[j] = d;
        q[t++] = j;
      }
    };
    while (h < t) {
      const i = itemAt(q, h++),
        x = i % N,
        d = itemAt(out, i) + 1;
      if (x) visit(i - 1, d);
      if (x < N - 1) visit(i + 1, d);
      if (i >= N) visit(i - N, d);
      if (i < q.length - N) visit(i + N, d);
    }
  }
  field() {
    return new Int16Array(this.N * this.M);
  }
  dir(f: Int16Array, x: number, y: number, tx: number, ty: number): number {
    const { N, M } = this,
      cx = Math.max(0, Math.min(N - 1, (x / CELL) | 0)),
      cy = Math.max(0, Math.min(M - 1, (y / CELL) | 0));
    let best = itemAt(f, cy * N + cx),
      bx = -1,
      by = 0;
    if (best < 0) best = 9999;
    if (best <= 1) return Math.atan2(ty - y, tx - x);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const a = cx + i,
          b = cy + j;
        if ((!i && !j) || a < 0 || b < 0 || a >= N || b >= M) continue;
        if (i && j && (this.nav[cy * N + a] || this.nav[b * N + cx])) continue;
        const v = itemAt(f, b * N + a);
        if (v >= 0 && v < best) {
          best = v;
          bx = a;
          by = b;
        }
      }
    return bx < 0
      ? Math.atan2(ty - y, tx - x)
      : Math.atan2((by + 0.5) * CELL - y, (bx + 0.5) * CELL - x);
  }
  private blocked(x: number, y: number) {
    return (
      !this.scar.open(x, y) &&
      this.b.some(
        (b) => this.solid(b) && Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.d / 2,
      )
    );
  }
  /** 円を建物の外へ押し出す。削れた縁には沿わせる。小物に触れたら crush */
  push(o: { x: number; y: number; r: number }, crush: (b: Building) => void): boolean {
    let hit = false;
    const worn = this.scar.near(o.x, o.y, o.r + 9);
    for (const b of this.b) {
      if (b.dead || b.prop === 9) continue;
      const dx = o.x - b.x,
        dy = o.y - b.y,
        hw = b.w / 2,
        hd = b.d / 2;
      if (Math.abs(dx) > hw + o.r || Math.abs(dy) > hd + o.r) continue;
      const nx = Math.max(-hw, Math.min(hw, dx)),
        ny = Math.max(-hd, Math.min(hd, dy)),
        ex = dx - nx,
        ey = dy - ny,
        l = Math.hypot(ex, ey);
      if (l >= o.r) continue;
      if (b.prop === 1 || b.prop === 2) {
        crush(b);
        continue;
      }
      if (worn) continue;
      hit = true;
      if (l > 0.001) {
        o.x = b.x + nx + (ex / l) * o.r;
        o.y = b.y + ny + (ey / l) * o.r;
      } else {
        const px = hw - Math.abs(dx),
          py = hd - Math.abs(dy);
        if (px < py) o.x = b.x + (dx < 0 ? -1 : 1) * (hw + o.r);
        else o.y = b.y + (dy < 0 ? -1 : 1) * (hd + o.r);
      }
    }
    if (worn)
      for (let k = 0; k < 6; k++) {
        let nx = 0,
          ny = 0,
          c = 0;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.2832,
            u = Math.cos(a),
            v = Math.sin(a);
          if (this.blocked(o.x + u * o.r * 0.8, o.y + v * o.r * 0.8)) {
            nx -= u;
            ny -= v;
            c++;
          }
        }
        const l = Math.hypot(nx, ny);
        if (!c || l < 0.1) break;
        hit = true;
        o.x += (nx / l) * 2.2;
        o.y += (ny / l) * 2.2;
      }
    return hit;
  }
  at(x: number, y: number, z = 18): Building | null {
    for (const b of this.b)
      if (
        !b.dead &&
        b.prop !== 9 &&
        b.h > z &&
        Math.abs(x - b.x) < b.w / 2 &&
        Math.abs(y - b.y) < b.d / 2 &&
        !(b.prop !== 1 && b.prop !== 2 && this.scar.open(x, y))
      )
        return b;
    return null;
  }
  ray(x0: number, y0: number, x1: number, y1: number): [number, Building | null] {
    let best = 1,
      hb: Building | null = null;
    const dx = x1 - x0 || 1e-6,
      dy = y1 - y0 || 1e-6;
    for (const b of this.b) {
      if (!this.solid(b)) continue;
      const a = (b.x - b.w / 2 - x0) / dx,
        c = (b.x + b.w / 2 - x0) / dx,
        d = (b.y - b.d / 2 - y0) / dy,
        e = (b.y + b.d / 2 - y0) / dy;
      const t0 = Math.max(Math.min(a, c), Math.min(d, e)),
        t1 = Math.min(Math.max(a, c), Math.max(d, e));
      if (t1 >= Math.max(0, t0) && t0 < best && t1 > 0) {
        best = Math.max(0, t0);
        hb = b;
      }
    }
    return [best, hb];
  }
  los(x0: number, y0: number, x1: number, y1: number) {
    return this.ray(x0, y0, x1, y1)[0] >= 1;
  }
  free(x: number, y: number, r = 26) {
    return (
      this.onDeck(x, y, r) &&
      !this.b.some(
        (b) =>
          !b.dead &&
          b.prop !== 9 &&
          Math.abs(x - b.x) < b.w / 2 + r &&
          Math.abs(y - b.y) < b.d / 2 + r,
      )
    );
  }
  near(x: number, y: number, rad: number, R: Rng): [number, number] {
    for (let i = 0; i < 140; i++) {
      const a = R() * 6.283,
        d = Math.sqrt(R()) * (rad + i * 4),
        px = x + Math.cos(a) * d,
        py = y + Math.sin(a) * d;
      if (this.free(px, py)) return [px, py];
    }
    return [x, y];
  }
  /** 動かない遠景。一度だけ積む */
  far(r: Renderer) {
    if (this.kind === "mill") {
      const b = r.far;
      b.n = 0;
      b.dirty = true;
      for (const [x, y, w, d] of [
        [1200, -500, 4400, 1000],
        [1200, 2900, 4400, 1000],
        [-500, 1200, 1000, 2400],
        [2900, 1200, 1000, 2400],
      ] as const)
        r.box(b, x, y, -400, w, d, 456, 0, 0, 0.2, 0.2, 0.21, 1, 0, 0.3);
      return;
    }
    if (this.kind === "lift") {
      const b = r.far;
      b.n = 0;
      b.dirty = true;
      for (const [x, y, w, d, h] of [
        [1200, 220, 3200, 1100, 420],
        [1200, 2180, 3200, 1100, -26],
        [240, 1200, 1000, 1000, 260],
        [2160, 1200, 1000, 1000, 260],
      ] as const)
        r.box(b, x, y, -7600, w, d, 7600 + h, 0, 0, 0.12, 0.12, 0.13, 1, 0, 0.4);
      return;
    }
    if (this.kind === "belly") {
      r.far.n = 0;
      r.far.dirty = true;
      return;
    }
    if (this.kind === "shaft") {
      S.far(S.shifted(r));
      return;
    }
    const b = r.far,
      q = rng(this.seed * 131 + 7);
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
    ) => r.box(b, x, y, z0, w, d, z1 - z0, yaw, tp, t, t * 1.01, t * 1.04, 1, 0, q());
    // 街を支える柱と梁
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++) {
        const cx = (lo(i) + hi(i)) / 2,
          cy = (lo(j) + hi(j)) / 2;
        if (!this.onDeck(cx, cy)) continue;
        const s = (hi(i) - lo(i)) * (0.3 + q() * 0.2);
        box(cx, cy, -7600, -40, s, s, 0.28, 0, 0.3);
        for (let k = 0; k < 3; k++) {
          const z = -300 - k * 900 - q() * 300;
          box(cx + (q() - 0.5) * 100, cy + (q() - 0.5) * 100, z - 60, z, s * 1.12, s * 1.1, 0.32);
        }
      }
    for (const v of ROADS) {
      const k0 = b.n;
      box(v, 1200, -110, -40, 60, 2400, 0.25);
      if (this.lost.has("x" + v)) b.n = k0;
      const k1 = b.n;
      box(1200, v, -110, -40, 2400, 60, 0.25);
      if (this.lost.has("y" + v)) b.n = k1;
    }
    for (let k = 0; k < 10; k++) {
      const z = -520 - k * k * 52 - q() * 200,
        w = 34 + k * 34,
        a = (q() - 0.5) * 0.5 + (k % 2 ? 1.571 : 0),
        x = 1200 + (q() - 0.5) * 1700,
        y = 1200 + (q() - 0.5) * 1700;
      box(x, y, z - w * 0.5, z, 5200, w, 0.3, a);
      box(x, y, z, z + 14, 5200, w * 0.14, 0.36, a);
    }
    // 四方を囲む構造物
    for (let e = 0; e < 4; e++)
      for (let k = -3; k <= 3; k++) {
        const u = 1200 + k * 640 + (q() - 0.5) * 60,
          dist = 620 + q() * 520 + (e === 0 && this.kind === "tower" ? 500 : 0),
          top = -120 + q() * q() * 820,
          w = 540 + q() * 130,
          x = e < 2 ? u : e === 2 ? -dist - 450 : 2400 + dist + 450,
          y = e === 0 ? -dist - 450 : e === 1 ? 2400 + dist + 450 : u,
          ns = e < 2;
        box(x, y, -7600, top, ns ? w : 900, ns ? 900 : w, 0.25 + q() * 0.07);
        for (let n = 0; n < 6; n++) {
          const z = top - 160 - n * 760 - q() * 300,
            o = 480 + q() * 160;
          box(
            ns ? x + (q() - 0.5) * 300 : x + (e === 2 ? o : -o),
            ns ? y + (e === 0 ? o : -o) : y + (q() - 0.5) * 300,
            z - 90 - q() * 300,
            z,
            160 + q() * 260,
            160 + q() * 260,
            0.28 + q() * 0.1,
          );
        }
        for (let n = 0; n < 3; n++) {
          const o = 470;
          box(
            ns ? u + (q() - 0.5) * w : x + (e === 2 ? o : -o),
            ns ? y + (e === 0 ? o : -o) : u + (q() - 0.5) * w,
            -5000,
            top - 40,
            18,
            18,
            0.2,
          );
        }
      }
    // 隣の区画の窓。人が住んでいるらしい所だけ、固まって灯る
    for (let k = 0; k < 26; k++) {
      const e = k % 4,
        u = q() * 2600 - 100,
        d = 616 + q() * 6,
        zc = -30 - q() * 900,
        nx = (3 + q() * 5) | 0,
        nz = (2 + q() * 4) | 0;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          if (q() < 0.42) continue;
          const v = u + i * 22,
            z = zc - j * 26,
            x = e < 2 ? v : e === 2 ? -d : 2400 + d,
            y = e === 0 ? -d : e === 1 ? 2400 + d : v;
          r.box(
            b,
            x,
            y,
            z,
            e < 2 ? 9 : 5,
            e < 2 ? 5 : 9,
            12,
            0,
            0,
            1,
            0.74 + q() * 0.1,
            0.44,
            3,
            0.35 + q() * 0.4,
          );
        }
    }
    // 街の外へ延びる道と、途切れた道
    for (const v of ROADS)
      for (const s of [0, 1]) {
        const L = q() < 0.55 ? 1200 : 160 + q() * 300;
        box(v, s ? 2400 + L / 2 : -L / 2, -46, 0, RW, L, 0.36);
        const K = q() < 0.55 || (v === 300 && !s) || (v === 2100 && s) ? 1200 : 160 + q() * 300;
        box(s ? 2400 + K / 2 : -K / 2, v, -46, 0, K, RW, 0.36);
      }
    for (let k = 0; k < 16; k++) {
      const x = q() * 2400,
        y = q() * 2400;
      if (this.onDeck(x, y, 14)) continue;
      const tp = this.kind === "deep" ? 60 : 700;
      box(x, y, -6000, tp, 2.4, 2.4, 0.16);
      box(x + 8, y + 5, -6000, tp, 2.4, 2.4, 0.16);
    }
  }
  dropCurb(q: Rect) {
    this.curb = this.curb.filter(
      ([x, y, w, d]) =>
        !(x + w / 2 > q.x0 && x - w / 2 < q.x1 && y + d / 2 > q.y0 && y - d / 2 < q.y1),
    );
    this.vents = this.vents.filter(
      (v) => !(v.x > q.x0 - 30 && v.x < q.x1 + 30 && v.y > q.y0 && v.y < q.y1),
    );
  }
  /** 床を抜く。残った床は四つに割れる */
  cutDeck(q: Rect) {
    const out: Rect[] = [];
    for (const d of this.decks) {
      if (d.x1 <= q.x0 || d.x0 >= q.x1 || d.y1 <= q.y0 || d.y0 >= q.y1) {
        out.push(d);
        continue;
      }
      const a = Math.max(d.y0, q.y0),
        b = Math.min(d.y1, q.y1);
      for (const e of [
        { ...d, y1: a },
        { ...d, y0: b },
        { x0: d.x0, x1: q.x0, y0: a, y1: b },
        { x0: q.x1, x1: d.x1, y0: a, y1: b },
      ])
        if (e.x1 - e.x0 > 1 && e.y1 - e.y0 > 1) out.push(e);
    }
    this.decks = out;
    this.navDirty = true;
  }
  /** 抜けた道の梁 */ lost = new Set<string>();
  chunks: {
    x: number;
    y: number;
    z: number;
    vz: number;
    w: number;
    d: number;
    yaw: number;
    sp: number;
    s: number;
  }[] = [];
  debris: {
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    yaw: number;
    s: number;
    t: number;
  }[] = [];
  holes = 0;
  lit = true;
  quiet: [number, number, number] = [0, 0, 0];
  private toppled(r: Renderer, b: Building) {
    const q = b.top!,
      k = Math.min(1, q.t / TOPT),
      th = (Math.PI / 2) * k ** 2.6,
      c = Math.cos(th),
      s = Math.sin(th),
      T = b.tone,
      along = q.ax ? b.w : b.d,
      side = q.ax ? b.d : b.w,
      h = b.h / slices,
      px = b.x + (q.ax * b.w) / 2,
      py = b.y + (q.ay * b.d) / 2,
      fade = k >= 1 ? Math.min(1, (q.t - TOPT) / 0.5) : 0;
    if (fade >= 1) return;
    for (let i = 0; i < slices; i++) {
      const v = (i + 0.5) * h,
        u = -along / 2,
        f = u * c + v * s,
        z = -u * s + v * c,
        L = along * c + h * s * 1.06,
        H = along * s + h * c,
        z0 = Math.max(0, z - H / 2),
        x = px + q.ax * f,
        y = py + q.ay * f;
      const sx = Math.max(-511, Math.min(511, Math.round(x - b.x))),
        sy = Math.max(-511, Math.min(511, Math.round(y - b.y)));
      r.mark = -(1 + sx + 512 + (sy + 512) * 1024);
      r.addBox(
        x,
        y,
        z0 - fade * H * 0.9,
        q.ax ? L : side * (1 - i * 0.012),
        q.ax ? side * (1 - i * 0.012) : L,
        H,
        0,
        0,
        T,
        T * 1.01,
        T * 1.05,
        1,
        0,
        b.seed + i * 0.13,
      );
    }
    r.mark = 0;
  }
  /** 屋上の物。室外機、管、はしご小屋、雪の吹きだまり、はためく覆い */
  private roof(r: Renderer, b: Building, t: number) {
    const s = (k: number) => Math.abs(Math.sin(b.seed * 913.7 + k * 41.3) * 9871) % 1,
      h = b.h,
      w = b.w,
      d = b.d,
      T = b.tone,
      box = (
        x: number,
        y: number,
        z: number,
        a: number,
        c: number,
        e: number,
        k: number,
        yaw = 0,
        tp = 0,
        m = 3,
      ) => r.addBox(b.x + x, b.y + y, h + z, a, c, e, yaw, tp, k, k * 1.01, k * 1.04, m, 0, s(9));
    for (const [x, y, a, c] of [
      [0, -d / 2 + 2, w, 4],
      [0, d / 2 - 2, w, 4],
      [-w / 2 + 2, 0, 4, d - 8],
      [w / 2 - 2, 0, 4, d - 8],
    ] as const)
      box(x, y, 0, a, c, 4.5, T * 1.25);
    const n = 2 + ((s(1) * 3) | 0);
    for (let i = 0; i < n; i++) {
      const x = (s(i + 2) - 0.5) * (w - 26),
        y = (s(i + 12) - 0.5) * (d - 26),
        q = s(i + 22);
      if (q < 0.45) {
        box(x, y, 0, 13, 10, 7, T * 1.5, 0, 0.05);
        box(x, y, 7, 8, 8, 1, T * 0.5, t * (4 + q * 6) * (q < 0.3 ? 1 : 0), 0);
      } else if (q < 0.75) {
        box(x, y, 0, 6, 6, 5, T * 1.1);
        box(x, y, 5, 3.4, 3.4, 13, T * 0.8);
        box(x, y, 18, 6, 6, 2, T * 0.9);
        if (q > 0.62 && r.vis(b.x + x, b.y + y, 60, h))
          for (let k = 0; k < 3; k++) {
            const u = (t * 0.22 + k / 3 + q) % 1;
            r.addSpr(
              7,
              b.x + x + u * 34,
              b.y + y - u * 10,
              h + 22 + u * 40,
              6 + u * 20,
              6 + u * 20,
              k + u,
              0.46,
              0.46,
              0.48,
              0.3 * (1 - u) * Math.min(1, u * 6),
              k * 0.31 + q,
            );
          }
      } else box(x, y, 0, 18, 13, 12, T * 1.2, 0, 0.02);
    }
    // 縁に沿う管と、隅の雪
    if (s(31) > 0.3) {
      const y = (s(32) - 0.5) * d * 0.7;
      box(0, y, 1, w * 0.9, 2.6, 2.6, T * 1.7);
      box(w * 0.45 - 2, y, -h * 0.4, 2.6, 2.6, h * 0.4 + 3, T * 1.6);
    }
    if (s(50) > 0.62) {
      const f = Math.sin(t * 3 + b.seed * 50);
      for (let i = 0; i < 4; i++)
        r.addBox(
          b.x - w / 2 - 2 - i * 0.8 * f,
          b.y - d * 0.2 + i * 7,
          h - 6 - i * 1.4 + f * i * 0.6,
          1.2,
          7,
          9,
          0,
          0,
          0.34,
          0.24,
          0.2,
          3,
          0,
          0.3,
        );
    }
  }
  /** 見上げなくても分かる、頭の上の物。影だけが床を渡る */
  private above(r: Renderer, t: number) {
    const k = this.seed % 5;
    {
      const a = 0.3 + k * 0.22,
        x = 900 + k * 90,
        y = 760,
        c = Math.cos(a),
        n = Math.sin(a);
      for (const q of [-19, 19])
        r.box(r.cast, x - n * q, y + c * q, 640, 5200, 5, 6, a, 0, 0, 0, 0);
      for (let j = -40; j <= 40; j++)
        r.box(
          r.cast,
          x + c * j * 44,
          y + n * j * 44,
          636,
          4,
          38,
          4,
          a + (j % 2 ? 0.5 : -0.5),
          0,
          0,
          0,
          0,
        );
    }
    for (const s of [-1, 1]) r.box(r.cast, 1200 + s * 420, 900, 560, 5, 5200, 5, 0.9, 0, 0, 0, 0);
    const T = 58,
      u = ((t + k * 9) % T) / 26;
    if (u < 1) {
      const a = 0.5 + k * 0.3,
        L = (u - 0.5) * 5200,
        X = 700 + Math.cos(a) * L,
        Y = 800 + Math.sin(a) * L;
      for (let i = -4; i <= 4; i++)
        r.box(
          r.cast,
          X + Math.cos(a) * i * 88,
          Y + Math.sin(a) * i * 88,
          820,
          96,
          210 * Math.sqrt(1 - (i / 5) ** 2),
          40,
          a,
          0.1,
          0,
          0,
          0,
        );
      r.box(r.cast, X, Y, 820, 90, 560, 20, a, 0.2, 0, 0, 0);
    }
  }
  /** 足もとの下と、行けない隣。灯りを持った人と、昇降機が動いている */
  private away(r: Renderer, t: number) {
    this.beams.forEach(([bx, by], i) => {
      const z = -210 - i * 70,
        y = by + (i % 2 ? 60 : -50);
      if (!r.vis(bx, y, 520, z)) return;
      r.box(r.mid, bx, y, z - 10, 1100, 26, 10, 0, 0, 0.33, 0.33, 0.34, 1, 0, 0.3);
      for (const s of [-1, 1])
        r.box(r.mid, bx, y + s * 13, z, 1100, 1.4, 9, 0, 0, 0.24, 0.24, 0.25, 3);
      for (let k = 0; k < 5; k++) {
        const w = k < 3 ? 1 : -1,
          x = bx + ((((t * 15 * w + k * (k < 3 ? 26 : 320) + i * 140) % 1100) + 1100) % 1100) - 550,
          q = y + (k < 3 ? 4 : -5);
        r.box(r.mid, x, q, z, 5, 4, 11, 0, 0.2, 0.16, 0.15, 0.15, 3);
        r.box(r.mid, x, q, z + 11, 3, 3, 3, 0, 0, 0.3, 0.28, 0.26, 3);
        r.s(1, x + 4 * w, q + 3, z + 7, 9, 9, 0, 1, 0.72, 0.4, 0.9);
        r.s(1, x + 4 * w, q + 3, z + 7, 34, 34, 0, 1, 0.66, 0.34, 0.22);
      }
    });
    for (let i = 0; i < 6; i++) {
      const e = i % 4,
        u = 260 + i * 370,
        d = 540 + ((i * 97) % 140),
        x = e < 2 ? u : e === 2 ? -d : 2400 + d,
        y = e === 0 ? -d : e === 1 ? 2400 + d : u,
        c = (t * 0.045 + i * 0.37) % 2,
        z = -1700 + 1650 * (c < 1 ? c * c * (3 - 2 * c) : 1 - (c - 1) ** 2 * (5 - 2 * c));
      if (!r.vis(x, y, 80, z)) continue;
      r.box(r.mid, x, y, z, 34, 34, 30, 0, 0, 0.3, 0.3, 0.31, 3);
      r.box(r.mid, x, y, z + 6, 35, 35, 12, 0, 0, 1, 0.78, 0.5, 3, 0.8);
      r.s(1, x, y, z + 16, 90, 90, 0, 1, 0.74, 0.44, 0.35);
    }
  }
  render(r: Renderer, t: number, dt: number) {
    for (const c of this.chunks) {
      c.vz -= 520 * dt;
      c.z += c.vz * dt;
      c.yaw += c.sp * dt;
      if (r.vis(c.x, c.y, 80, c.z))
        r.box(r.mid, c.x, c.y, c.z - 16, c.w, c.d, 22, c.yaw, 0.08, 0.4, 0.41, 0.43, 3, 0, c.s);
    }
    this.chunks = this.chunks.filter((c) => c.z > -5000);
    if (this.kind === "belly") this.ventral(r, t);
    else if (this.kind === "mill") this.indoor(r, t);
    else if (this.kind === "lift") this.liftway(r);
    else if (this.kind !== "shaft") {
      this.train(r, t);
      if (r.zoom / Math.sqrt(r.w * r.h) < 0.0025) this.above(r, t);
      this.away(r, t);
      if (this.kind === "nine" || this.kind === "tower" || this.kind === "city")
        passing(r, t, this.seed);
    }
    for (const q of this.debris)
      if (r.vis(q.x, q.y, 24))
        r.addBox(q.x, q.y, 0, q.w, q.d, q.h, q.yaw, 0.16, q.t, q.t, q.t * 1.03, 3, 0, q.s);
    for (const d of this.decks) {
      if (d.own) continue;
      const w = d.x1 - d.x0,
        h = d.y1 - d.y0,
        x = d.x0 + w / 2,
        y = d.y0 + h / 2;
      if (r.vis(x, y, Math.max(w, h) * 0.75))
        r.box(
          r.deck,
          x,
          y,
          -40,
          w,
          h,
          40,
          0,
          0,
          0.43,
          0.44,
          0.46,
          2,
          0,
          this.kind === "shaft" ? 0.9 : 0.2,
        );
    }
    for (const [x, y, w, d] of this.curb)
      if (r.vis(x, y, Math.max(w, d) * 0.6))
        r.box(r.act, x, y, 0, w, d, 5, 0, 0, 0.4, 0.4, 0.41, 3, 0, 0.5);
    for (const b of this.b) {
      if (b.dead && b.sink < 1) b.sink = Math.min(1, b.sink + dt * 1.05);
      if (b.prop === 8 || !r.vis(b.x, b.y, Math.max(b.w, b.d) * 0.75, b.h)) continue;
      const T = b.tone;
      if (b.prop === 1 || b.prop === 2) {
        const h = b.dead ? 2.5 : b.h;
        r.addBox(b.x, b.y, 0, b.w, b.d, h, b.seed * 0.5 - 0.25, 0.12, T, T, T * 1.05, 3, 0, b.seed);
        if (!b.dead && b.prop === 1)
          r.addBox(
            b.x,
            b.y,
            h,
            b.w * 0.55,
            b.d * 0.62,
            4,
            b.seed * 0.5 - 0.25,
            0.25,
            T * 0.6,
            T * 0.6,
            T * 0.65,
            3,
            0,
            b.seed,
          );
        continue;
      }
      if (b.top && b.dead) {
        this.toppled(r, b);
        if (b.top.t < TOPT) continue;
      }
      if (b.dead) {
        if (b.prop === 9 || b.prop === 7) continue;
        const h = Math.max(7, b.h * (1 - b.sink) ** 2);
        if (b.sink < 0.9) r.addBox(b.x, b.y, 0, b.w, b.d, h, 0, 0.1, T, T, T, 2, 0, b.seed);
        else {
          r.addBox(b.x, b.y, 0, b.w * 0.86, b.d * 0.86, 4, 0, 0.1, T, T, T, 3, 0, b.seed);
          for (let k = 0; k < 9; k++) {
            const s = Math.sin(b.seed * 99 + k * 7.3),
              c = Math.cos(b.seed * 57 + k * 4.1);
            r.addBox(
              b.x + s * b.w * 0.42,
              b.y + c * b.d * 0.42,
              2,
              14 + 16 * Math.abs(c),
              10 + 12 * Math.abs(s),
              6 + 9 * Math.abs(s * c),
              s * 3,
              0.2,
              T,
              T,
              T,
              3,
              0,
              b.seed + k,
            );
          }
        }
        continue;
      }
      r.addBox(b.x, b.y, 0, b.w, b.d, b.h, 0, 0, T, T * 1.01, T * 1.05, b.ruin ? 2 : 1, 0, b.seed);
      if (b.ruin) r.addBox(b.x, b.y, 0, b.w - 6, b.d - 6, b.h * 0.22, 0, 0, T, T, T, 3, 0, b.seed);
      if (b.prop === 0 && !b.ruin && b.h > 34 && b.h < 180 && b.w > 44 && b.d > 40 && !r.lite)
        this.roof(r, b, t);
      if (
        this.lit &&
        b.prop === 0 &&
        !b.ruin &&
        b.w > 50 &&
        b.seed > 0.52 &&
        b.seed < 0.74 &&
        (this.kind === "city" || this.kind === "nine" || this.kind === "plant")
      )
        this.home(r, b, t);
      if (!b.ruin && b.prop === 0 && b.h > 70 && b.seed > 0.45) {
        const on = Math.sin(t * 2.4 + b.seed * 40) > 0.2,
          x = b.x + b.w / 2 - 8,
          y = b.y + b.d / 2 - 8;
        r.addBox(x, y, b.h, 2, 2, 14, 0, 0, 0.12, 0.12, 0.13);
        if (on) {
          r.addSpr(1, x, y, b.h + 15, 13, 13, 0, 1, 0.16, 0.1, 1);
          r.addLight(x, y, b.h, 70, 0.8, 0.1, 0.06);
        }
      }
    }
    for (const q of this.tanks)
      if (r.vis(q.x, q.y, 80)) {
        if (q.t === -2) {
          r.addBox(q.x, q.y, 0, 20, 18, 4, q.x, 0.3, 0.12, 0.12, 0.12, 3);
          continue;
        }
        const b = q.hp > 0 ? 0.75 + 0.2 * Math.sin(t * 3 + q.x) : 1.8;
        r.addBox(q.x, q.y, 0, 25, 25, 5, 0.3, 0.1, 0.22, 0.22, 0.23, 3);
        r.addBox(q.x, q.y, 5, 19, 19, 21, 0.3, 0.08, 0.4, 0.39, 0.38, 0);
        for (const z of [11, 19]) r.addBox(q.x, q.y, z, 20, 20, 2.6, 0.3, 0, 1, 0.32, 0.14, 3, b);
        r.addLight(q.x, q.y, 14, 74, 0.5 * b, 0.14 * b, 0.06 * b);
      }
    for (const v of this.vents) {
      if (!r.vis(v.x, v.y, v.r + 60)) continue;
      const f = 0.85 + 0.15 * Math.sin(t * 5 + v.x);
      r.addBox(v.x, v.y, 0, 30, 30, 4, 0, 0.1, 0.16, 0.16, 0.17);
      for (let k = -1; k <= 1; k++)
        r.addBox(v.x + k * 8, v.y, 4, 4, 22, 0.8, 0, 0, 1, 0.26, 0.13, 0, f);
      r.addLight(v.x, v.y, 6, v.r * 1.15, 0.55 * f, 0.13 * f, 0.07 * f);
      for (let k = 0; k < 4; k++) {
        const p = (t * 0.3 + k / 4 + v.x * 0.01) % 1;
        r.addSpr(
          0,
          v.x + Math.sin(p * 5 + k * 2) * 7 + p * 16,
          v.y - p * 6,
          6 + p * 70,
          9 + p * 26,
          9 + p * 26,
          k + p,
          0.62,
          0.6,
          0.6,
          0.3 * (1 - p) * Math.min(1, p * 5),
          k * 0.3 + v.y * 0.01,
        );
      }
    }
    // 下層を行く灯
    if (this.kind === "mill" || this.kind === "lift" || this.kind === "belly") {
      /* 屋内には下層の灯がない */
    } else if (this.kind !== "shaft")
      for (let k = 0; k < 7; k++) {
        const z = -420 - k * 330,
          u = (((t * (0.011 + k * 0.001) + k * 0.31) % 1) - 0.5) * 4200,
          v = 260 + k * 310,
          h = k % 2;
        r.s(
          2,
          h ? 1200 + u : v,
          h ? v : 1200 + u,
          z,
          60 + k * 12,
          7 + k * 2,
          h ? 0 : 1.571,
          1,
          0.93,
          0.84,
          0.5,
        );
      }
    else
      S.BRIDGES.forEach(([y, z, , , a], i) => {
        for (let k = 0; k < 3; k++) {
          const u =
            (((t * (0.012 + i * 0.002) + k * 0.37 + i * 0.13) % 1) - 0.5) * 3300 * (i % 2 ? 1 : -1);
          r.s(
            2,
            S.OX + u * Math.cos(a),
            S.OY + y + u * Math.sin(a),
            z + 12,
            60 + i * 10,
            7 + i * 2,
            a + (i % 2 ? 0 : Math.PI),
            1,
            0.93,
            0.84,
            0.5,
          );
        }
      });
  }
  /** 人が残っている建物。戦いが近づくと灯を消す */
  private dim = new Map<Building, number>();
  private home(r: Renderer, b: Building, t: number) {
    const near = this.quiet[2] > 0 && Math.hypot(b.x - this.quiet[0], b.y - this.quiet[1]) < 300,
      o = this.dim.get(b) ?? 1,
      k = Math.max(0, Math.min(1, o + (near ? -0.03 : 0.004)));
    this.dim.set(b, k);
    const n = 2 + (((b.seed * 97) | 0) % 4);
    for (let i = 0; i < n; i++) {
      const u = (((b.seed * 31 * (i + 1)) % 1) - 0.5) * (b.w - 16),
        z = 8 + ((b.seed * 53 * (i + 2)) % 1) * Math.min(60, b.h - 20),
        on = k > (i / n) * 0.8 + 0.1;
      r.addBox(
        b.x + u,
        b.y + b.d / 2 + 0.4,
        z,
        6,
        1.4,
        5,
        0,
        0,
        on ? 1 : 0.1,
        on ? 0.72 : 0.1,
        on ? 0.42 : 0.11,
        3,
        on ? 0.62 + 0.1 * Math.sin(t * 2 + i * 3) : 0,
      );
      if (on && z < 34) r.addLight(b.x + u, b.y + b.d / 2 + 8, z * 0.5, 46, 0.3, 0.19, 0.09);
    }
  }
  /** 街の下を渡る列車 */
  private train(r: Renderer, t: number) {
    for (const [z, v, per, off, hor] of [
      [-190, 640, 17, 0, 1],
      [-330, 1760, 23, 9, 1],
      [-250, 1340, 29, 15, 0],
    ] as const) {
      if (r.vis(1200, v, 1400, z)) {
        const L = 3400;
        for (const q of [-9, 9])
          r.box(
            r.mid,
            hor ? 1200 : v + q,
            hor ? v + q : 1200,
            z - 8,
            hor ? L : 3,
            hor ? 3 : L,
            4,
            0,
            0,
            0.3,
            0.3,
            0.31,
            1,
            0,
            0.4,
          );
        for (let i = 0; i < 9; i++) {
          const u = -400 + i * 400;
          r.box(
            r.mid,
            hor ? u : v,
            hor ? v : u,
            z - 900,
            24,
            24,
            892,
            0,
            0,
            0.27,
            0.27,
            0.28,
            1,
            0,
            0.2,
          );
        }
      }
      const u = (((t + off) % per) / per) * 5600 - 1600;
      for (let i = 0; i < 9; i++) {
        const p = u - i * 104,
          x = hor ? p : v,
          y = hor ? v : p;
        if (p < -500 || p > 2900 || !r.vis(x, y, 120, z)) continue;
        r.box(
          r.mid,
          x,
          y,
          z,
          hor ? 98 : 26,
          hor ? 26 : 98,
          26,
          0,
          0.04,
          0.36,
          0.36,
          0.37,
          1,
          0,
          0.1 * i,
        );
        r.box(r.mid, x, y, z + 26, hor ? 80 : 12, hor ? 12 : 80, 4, 0, 0.1, 0.28, 0.28, 0.29, 3);
        for (let k = 0; k < 7; k++) {
          const w = (k - 3) * 13;
          r.box(
            r.mid,
            hor ? x + w : x,
            hor ? y + 13.4 : y + w,
            z + 12,
            hor ? 8 : 27.6,
            hor ? 1 : 8,
            8,
            0,
            0,
            1,
            0.8,
            0.55,
            3,
            i % 4 === 3 && k > 3 ? 0.1 : 0.9,
          );
        }
        r.addSpr(1, x, y + (hor ? 18 : 0), z + 14, 60, 26, hor ? 0 : 1.57, 1, 0.72, 0.42, 0.34);
        if (!i)
          r.addSpr(1, hor ? x + 60 : x, hor ? y : y + 60, z + 12, 60, 60, 0, 1, 0.9, 0.72, 0.8);
      }
    }
  }
}
