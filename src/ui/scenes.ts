// 途中と結末の映像。ゲーム内の描画だけで作り、いつでも飛ばせる
import { tr } from "../i18n/i18n";
import type { Renderer } from "../render/gl";
import type { Sound } from "../platform/audio";
import { World } from "../world/world";
import { spec } from "../content/data";
import type { Spec } from "../content/data";
import { mech, person } from "../render/models";
import type { Body2, Pose } from "../render/models";
import { body } from "../render/whale";
type C = [number, number, number];
export type SceneId = "azuma" | "owl" | "f1" | "f2" | "f3";
export const SCENE_NAME: Record<SceneId, string> = {
  azuma: "七つめの塔",
  owl: "二番機",
  f1: "青い空",
  f2: "七つめの灯",
  f3: "空いた椀",
};
interface Shot {
  d: number;
  text: [number, number, string][];
  cue?: [number, () => void][];
  draw(u: number, k: number, r: Renderer): void;
}
const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  ez = (v: number) => {
    v = cl(v);
    return v * v * (3 - 2 * v);
  },
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  rnd = (i: number, j = 0) => Math.abs(Math.sin(i * 12.99 + j * 78.23) * 43758.5) % 1;
const VOID = -9000,
  PX = 1200,
  PY = 700,
  OWL = spec({ body: "kagami", legs: "saka", right: "mg", left: "blade", back: "vt8", gen: "ro3" });
const YODAKA: Body2 = {
    coat: [0.8, 0.8, 0.79],
    hood: [0.36, 0.36, 0.37],
    scarf: [0.72, 0.13, 0.08],
    gear: "pilot",
    wind: 0.7,
    h: 1.25,
  },
  TSUGUMI: Body2 = { coat: [0.4, 0.37, 0.34], hood: [0.2, 0.15, 0.12], gear: "radio", h: 1.2 };
const CLOTH: C[] = [
  [0.52, 0.48, 0.42],
  [0.38, 0.4, 0.44],
  [0.56, 0.42, 0.33],
  [0.36, 0.38, 0.35],
  [0.64, 0.62, 0.57],
  [0.46, 0.36, 0.38],
];
/** 塔の正面。win は窓ごとの明るさを返す */
function tower(
  r: Renderer,
  X: number,
  Y: number,
  win: (i: number, j: number, h: number) => number,
  snow = 0,
) {
  const b = (x: number, y: number, z0: number, z1: number, a: number, d: number, c: number) =>
    r.box(
      r.mid,
      x,
      y,
      z0,
      a,
      d,
      z1 - z0,
      0,
      0,
      c,
      c * 1.01,
      c * 1.05,
      1,
      0,
      (Math.abs(x * 7) % 97) / 97,
    );
  b(X, Y, -7000, 260, 460, 300, 0.3);
  b(X - 270, Y + 20, -7000, 120, 130, 220, 0.27);
  b(X + 280, Y + 10, -7000, 190, 140, 240, 0.28);
  b(X, Y - 20, 260, 330, 300, 180, 0.33);
  b(X + 60, Y - 30, 330, 420, 60, 60, 0.28);
  for (let i = 0; i < 6; i++) b(X, Y + 6, -900 + i * 190, -880 + i * 190, 486, 316, 0.36);
  if (snow) {
    const s = (x: number, y: number, z: number, w: number, d: number) =>
      r.box(r.mid, x, y, z, w, d, 9, 0, 0.04, 0.8, 0.83, 0.88, 3, 0, 0.5);
    s(X, Y, 260, 462, 302);
    s(X - 270, Y + 20, 120, 132, 222);
    s(X + 280, Y + 10, 190, 142, 242);
    s(X, Y - 20, 330, 302, 182);
    for (let i = 0; i < 6; i++) s(X, Y + 160, -880 + i * 190, 480, 14);
  }
  for (let j = 0; j < 26; j++)
    for (let i = 0; i < 21; i++) {
      const h = rnd(i, j);
      if (h < 0.26 || Math.abs((j * 40 - 860) % 190) < 12) continue;
      const on = win(i, j, h);
      if (on > 0)
        r.box(
          r.mid,
          X - 210 + i * 21,
          Y + 151,
          -860 + j * 42,
          9,
          3,
          13,
          0,
          0,
          1,
          0.74,
          0.46,
          3,
          on,
          h,
        );
    }
}
export class Scene {
  t = 0;
  px = PX;
  py = PY;
  world: World;
  private shots: Shot[];
  private n = -1;
  private at = 0;
  private cue = 0;
  private text = "";
  private T = 0;
  private base = 1;
  private dt = 0;
  constructor(
    private el: HTMLElement,
    private snd: Sound,
    private sp: Spec,
    public id: SceneId,
    private paint: [C, C],
    flags: string[],
  ) {
    el.innerHTML = "";
    this.world = new World(id === "owl" ? 53 : 48, "tower");
    this.world.tanks = [];
    this.world.b = this.world.b.filter(
      (b) =>
        (b.w > 60 || Math.abs(b.x - PX) > 420 || b.y > 1300) &&
        !(b.y > 300 && Math.abs(b.x - PX) < 260),
    );
    const spare = flags.includes("spare");
    this.shots =
      id === "azuma"
        ? this.azuma()
        : id === "owl"
          ? this.owl()
          : id === "f1"
            ? this.blue(spare)
            : id === "f3"
              ? this.rooms(spare)
              : this.seven(spare);
  }
  private cam(
    r: Renderer,
    x: number,
    y: number,
    z: number,
    tilt: number,
    amb: C,
    storm: number,
    snow = 1,
  ) {
    r.camX = this.px = x;
    r.camY = this.py = y;
    r.zoom = this.base / z;
    r.tilt = tilt;
    r.amb = amb;
    r.storm = storm;
    r.snow = snow;
  }
  private m(
    r: Renderer,
    x: number,
    y: number,
    a: number,
    o: Partial<Pose> & { owl?: boolean; lit?: number } = {},
  ) {
    const e = o.lit ?? 1,
      own = !o.owl;
    mech(
      r,
      {
        wing: own,
        x,
        y,
        z: 0,
        leg: a,
        aim: a,
        phase: 0,
        flash: 0,
        rec: [0, 0, 0],
        slash: 0,
        boost: 0,
        tone: own
          ? [this.paint[0][0] * 0.95, this.paint[0][1] * 0.95, this.paint[0][2] * 0.95]
          : [0.19, 0.18, 0.2],
        trim: own ? this.paint[1] : [0.55, 0.1, 0.08],
        eye: own
          ? [0.75 * e + 0.04, 0.92 * e + 0.04, e + 0.04]
          : [e + 0.04, 0.16 * e + 0.04, 0.1 * e + 0.04],
        t: this.T,
        lag: a + Math.PI + Math.sin(this.T * 0.9) * 0.12,
        crest: own ? undefined : "owl",
        wear: 0.35,
        ...o,
      },
      own ? this.sp : OWL,
    );
    if (e > 0.05)
      r.addLight(
        x + Math.cos(a) * 34,
        y + Math.sin(a) * 34,
        16,
        80,
        ...(own ? ([0.3 * e, 0.36 * e, 0.42 * e] as C) : ([0.55 * e, 0.1 * e, 0.06 * e] as C)),
      );
    r.addLight(x, y - 10, 24, 80, 0.22, 0.24, 0.28);
  }
  private heap(r: Renderer, x: number, y: number, n: number, d: number, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rnd(i),
        q = d * (0.75 + rnd(i, 2) * 0.7),
        w = (11 + rnd(i, 3) * 12) * s;
      r.addSpr(
        0,
        x + Math.cos(a) * q,
        y + Math.sin(a) * q * 0.85,
        0.5,
        w * 1.5,
        w,
        a,
        0.74,
        0.77,
        0.82,
        0.5,
        rnd(i, 4),
      );
    }
  }
  private fire(r: Renderer, x: number, y: number) {
    const f = 0.8 + 0.2 * Math.sin(this.T * 11) * Math.sin(this.T * 7.3);
    r.addBox(x, y, 0, 9, 9, 7, 0.4, 0.1, 0.22, 0.18, 0.16, 3);
    r.addBox(x, y, 7, 6, 6, 2 + f * 2, this.T * 2, 0.6, 1, 0.62, 0.26, 3, f);
    r.addLight(x, y, 14, 190 * f, 0.95 * f, 0.52 * f, 0.22 * f);
    if (Math.random() < this.dt * 14) {
      /* 火の粉は光の揺れで表す */
    }
    r.addSpr(1, x, y, 14, 26 * f, 26 * f, 0, 1, 0.55, 0.22, 0.3 * f);
  }
  /** 歩く人の列 */
  private walkers(r: Renderer, n: number, x: number, y: number, gap: number, v: number, u: number) {
    for (let i = 0; i < n; i++) {
      const Y = y + i * gap - u * v,
        X = x + Math.sin(i * 1.9) * 15 + Math.sin(Y * 0.02 + i) * 3;
      if (!r.vis(X, Y, 20)) continue;
      person(r, X, Y, 0, -Math.PI / 2, u * 6 + i * 1.7, {
        coat: CLOTH[i % 6],
        hood: CLOTH[(i + 2) % 6],
        pack: i % 2 === 0,
        lamp: i % 3 === 0,
        h: i % 5 === 3 ? 0.75 : 1.2,
        scarf: undefined,
      });
    }
  }
  // ---- 途中: 凍った故郷に着く
  private azuma(): Shot[] {
    const step: [number, () => void][] = [1, 1.9, 2.8, 3.7, 4.6, 5.5].map((q) => [
      q,
      () => this.snd.play("step", 2.4),
    ]);
    return [
      {
        d: 9,
        cue: step,
        text: [
          [1.2, 4.6, "地下門を抜けると、|雪が横から吹いていた。"],
          [5.4, 8.6, "三年前のまま、|だれも片づけていない。"],
        ],
        draw: (u, k, r) => {
          const y = 1010 - u * 34;
          this.cam(r, PX + 30, y - 30 + k * 10, mix(210, 330, ez(k)), 0.92, [0.58, 0.62, 0.7], 1);
          this.m(r, PX, y, -Math.PI / 2, { phase: u * 3.5, dip: 1 });
          this.heap(r, PX, 850, 26, 150, 1.4);
          const P: [number, number, number, boolean][] = [
            [-62, 830, 0.8, true],
            [-50, 842, 2.6, true],
            [70, 760, 2.9, false],
            [84, 772, 3.4, false],
            [-90, 700, 0.3, false],
            [58, 905, -2.6, true],
            [-46, 960, 0.6, false],
          ];
          for (const [x, py, a, sit] of P) {
            const h = x === 84 ? 0.8 : 1.25;
            person(r, PX + x, py, 0, a, 0, {
              coat: [0.64, 0.66, 0.7],
              hood: [0.74, 0.76, 0.8],
              sit,
              h,
            });
            r.addSpr(0, PX + x, py + 1, 0.5, 17, 13, a, 0.78, 0.81, 0.86, 0.7, 0.3);
            r.addBox(PX + x, py, (sit ? 6.2 : 8.4) * h, 2.8, 2.8, 1.2, a, 0.3, 0.88, 0.9, 0.93, 3);
          }
        },
      },
      {
        d: 10,
        cue: [[0.2, () => this.snd.play("quake", 0.5)]],
        text: [
          [1.2, 4.4, "七つめの塔、|アズマ。"],
          [5.4, 9, "十一万の窓が、|一つも|灯っていない。"],
        ],
        draw: (_u, k, r) => {
          this.cam(
            r,
            PX + 20,
            VOID + mix(60, -150, ez(k)),
            mix(620, 2100, ez(k)),
            1,
            [0.4, 0.44, 0.52],
            1,
          );
          tower(r, PX, VOID - 260, () => 0, 1);
          r.addLight(PX, VOID - 60, 200, 700, 0.1, 0.12, 0.16);
        },
      },
      {
        d: 7,
        cue: [[2.2, () => this.snd.play("charge", 0.35)]],
        text: [[1.4, 5.6, "ツグミが、|通信の向こうで言った。<br>「……ただいま」"]],
        draw: (_u, k, r) => {
          this.cam(r, PX, 640 - k * 6, mix(200, 170, ez(k)), 0.95, [0.44, 0.48, 0.56], 1);
          this.m(r, PX, 660, -Math.PI / 2, { dip: 2.4 });
          this.heap(r, PX, 660, 12, 40);
        },
      },
    ];
  }
  // ---- 途中: 雪の広場で二番機が待っている
  private owl(): Shot[] {
    const snow = (r: Renderer, x: number, y: number, f: number) => {
      const S: [number, number, number, number, number, number][] = [
        [0, -5, 30, 10, 7, 2.4],
        [-13, 0, 33, 8, 9, 2.2],
        [19, 1, 41, 14, 12, 2.6],
        [0, 1, 35, 6, 6, 1.8],
        [6, -10, 40, 9, 8, 1.8],
      ];
      S.forEach(([a, b, h, sx, sy, sz], i) => {
        const q = cl(f - i * 0.14) * 1.5,
          z = h - 6 - q * q * 50;
        if (z > 0)
          r.addBox(x + a * (1 + q * 0.7), y + b, z, sx, sy, sz, q, 0.25, 0.8, 0.82, 0.86, 3);
        else if (f < 2.4)
          r.addSpr(
            0,
            x + a * 1.8,
            y + b + 6,
            4,
            10 + f * 9,
            10 + f * 9,
            i,
            0.8,
            0.82,
            0.86,
            0.35 * cl(2.4 - f),
            i * 0.17,
          );
      });
    };
    return [
      {
        d: 8,
        text: [
          [1.4, 4.2, "二番機は、|先に来ていた。"],
          [4.9, 7.7, "肩に、|ひと晩ぶんの雪を|積もらせて。"],
        ],
        draw: (_u, k, r) => {
          this.cam(r, PX + 6, 620 + k * 8, mix(330, 170, ez(k)), 0.96, [0.56, 0.59, 0.68], 0.5);
          this.m(r, PX, 630, Math.PI / 2, { owl: true, lit: 0, dip: 9 });
          snow(r, PX, 630, 0);
          this.heap(r, PX, 630, 14, 40);
        },
      },
      {
        d: 7.5,
        cue: [
          [0.8, () => this.snd.play("step", 2)],
          [1.7, () => this.snd.play("step", 2.3)],
          [2.6, () => this.snd.play("step", 2.6)],
          [3.5, () => this.snd.play("step", 2.9)],
          [4.4, () => this.snd.play("clamp", 0.5)],
        ],
        text: [[1.6, 5.8, "夜鳥隊が|二機並ぶのは、|あの夜以来だった。"]],
        draw: (u, k, r) => {
          const y = 1080 - 40 * Math.min(u, 4.3);
          this.cam(r, PX, 768, mix(660, 600, ez(k)), 0.86, [0.56, 0.59, 0.68], 0.55);
          this.m(r, PX, 630, Math.PI / 2, { owl: true, lit: 0, dip: 9 });
          snow(r, PX, 630, 0);
          this.m(r, PX, y, -Math.PI / 2, { phase: Math.min(u, 4.3) * 3.5 });
        },
      },
      {
        d: 7,
        cue: [
          [0.9, () => this.snd.play("charge", 0.8)],
          [1.9, () => this.snd.play("hydro")],
          [2.5, () => this.snd.play("slab", 0.5)],
          [4.6, () => this.snd.play("clamp", 0.9)],
        ],
        text: [[3.4, 6.4, "どちらも、|通信を|開かなかった。"]],
        draw: (u, k, r) => {
          const e = cl((u - 0.9) * 3) * (u < 1.5 && Math.sin(u * 60) > 0 ? 0.3 : 1),
            up = ez((u - 1.9) / 1.6);
          this.cam(r, PX + 3, 622, mix(150, 128, ez(k)), 0.98, [0.5, 0.53, 0.62], 0.6);
          this.m(r, PX, 630, Math.PI / 2 - 0.12 * up, { owl: true, lit: e, dip: 9 * (1 - up) });
          snow(r, PX, 630, Math.max(0, u - 2.1));
          this.heap(r, PX, 630, 12, 38);
          if (e > 0.05) r.addSpr(1, PX, 636, 33 - 9 * (1 - up), 12, 12, 0, 1, 0.2, 0.1, 0.6 * e);
        },
      },
    ];
  }
  // ---- 結末: 天蓋を墜とす
  private blue(spare: boolean): Shot[] {
    const l: Shot[] = [
      {
        d: 8.5,
        cue: [
          [0.3, () => this.snd.play("quake", 0.9)],
          [3.4, () => this.snd.play("fell", 0.7)],
        ],
        text: [
          [1.4, 5, "白い背が、|奈落へ|沈みきった。"],
          [5.6, 8.2, "空の高いところで、|何かが鳴った。"],
        ],
        draw: (u, k, r) => {
          this.cam(
            r,
            PX + u * 30,
            VOID + (160 + u * u * 30) * 0.72 - 120,
            mix(2300, 2900, ez(k)),
            0.9,
            [mix(1, 0.62, k), mix(1.02, 0.65, k), mix(1.08, 0.72, k)],
            0.2,
          );
          body(
            r,
            PX + u * 40,
            VOID + u * 16,
            0.32,
            (f) => -160 - u * u * 30 + f * 0.06 * k,
            this.T,
            k * 1.25,
            false,
          );
        },
      },
      {
        d: 9.5,
        cue: [
          [0.2, () => this.snd.play("quake")],
          [4, () => this.snd.play("big", 0.35)],
          [6.6, () => this.snd.play("big", 0.3)],
        ],
        text: [
          [1, 3.8, "七日後、|嵐が来た。"],
          [4.6, 9, "塔が二つ、|持ちこたえられずに|灯を消した。"],
        ],
        draw: (u, k, r) => {
          this.cam(r, PX, VOID + 20, mix(1500, 2000, ez(k)), 1, [0.42, 0.45, 0.52], 1);
          const w = (off: number) => (_i: number, j: number, h: number) =>
            u < off + j * 0.05 + h * 0.5 ? 0.5 + h * 0.5 : 0;
          tower(r, PX - 620, VOID - 420, w(4));
          tower(
            r,
            PX + 40,
            VOID - 160,
            (_i, _j, h) => (0.5 + h * 0.5) * (0.86 + 0.14 * Math.sin(this.T * 9 + h * 40)),
          );
          tower(r, PX + 690, VOID - 380, w(6.5));
        },
      },
      {
        d: 9,
        text: [
          [1.2, 4.6, "灯を失くした街から、|人が歩いてきた。"],
          [5.2, 8.6, "地下の人々は|黙って、|毛布を渡した。"],
        ],
        draw: (u, k, r) => {
          this.cam(r, PX, PY + 28, mix(190, 150, ez(k)), 0.92, [0.4, 0.42, 0.48], 0.8);
          this.fire(r, PX, PY);
          for (let i = 0; i < 6; i++) {
            const a = Math.PI + 0.25 + i * 0.52;
            person(r, PX + Math.cos(a) * 34, PY + Math.sin(a) * 26, 0, a + Math.PI, 0, {
              coat: CLOTH[i],
              hood: CLOTH[(i + 3) % 6],
              sit: true,
              h: i === 3 ? 0.8 : 1.2,
            });
          }
          this.walkers(r, 9, PX + 6, PY + 96, 20, 9, Math.min(u, 5.2));
          const q = ez((u - 4.6) / 1.4);
          person(r, PX - 24, PY + 34, 0, 0.3, 0, {
            coat: [0.36, 0.25, 0.19],
            hood: [0.44, 0.42, 0.4],
            h: 1.35,
            gear: "bale",
            arm: 1.5,
          });
          r.addBox(
            PX - 24 + mix(9, 21, q),
            PY + 37 + q * 2,
            5.4,
            3.4,
            2.6,
            1.4,
            0.3,
            0.1,
            0.66,
            0.48,
            0.3,
            3,
          );
        },
      },
    ];
    if (spare)
      l.push({
        d: 7.5,
        cue: [
          [1, () => this.snd.play("weld", 0.8)],
          [3.4, () => this.snd.play("weld", 0.8)],
          [5.4, () => this.snd.play("weld", 0.6)],
        ],
        text: [[1.2, 6.8, "嵐の二年目、|二番機が|塔の壁を|直しているのを、|見た者がいる。"]],
        draw: (u, k, r) => {
          this.cam(r, PX + 60, 230, mix(190, 235, ez(k)), 0.9, [0.6, 0.63, 0.7], 0.9);
          this.m(r, PX + 70, 226, -Math.PI / 2, { owl: true, lit: 0.5, dip: 2, wear: 0.8 });
          const f = u % 2.3 < 1.6 ? Math.random() : 0;
          r.addLight(PX + 92, 182, 24, 130 * f, 1.3 * f, 1.05 * f, 0.75 * f);
          if (f) {
            r.addSpr(1, PX + 92, 180, 24, 20 * f, 20 * f, 0, 1, 0.86, 0.6, 0.8);
            for (let i = 0; i < 3; i++)
              r.addSpr(
                2,
                PX + 92 + (Math.random() - 0.5) * 26,
                184 + Math.random() * 14,
                18 - Math.random() * 14,
                6,
                1.2,
                Math.random() * 3,
                1,
                0.7,
                0.4,
                0.9,
              );
          }
          this.heap(r, PX + 70, 226, 12, 40);
        },
      });
    // この色は、物語の中でここにしか出てこない
    l.push({
      d: 12.5,
      text: [
        [1, 4.4, "三年目の春、|雪に灰が|混じらなくなった。"],
        [5.6, 9, "ある朝、|ツグミが|外へ出てきた。"],
        [9.8, 12, "見上げると、"],
      ],
      draw: (u, k, r) => {
        const d = ez((u - 5) / 7),
          y = PY - 20;
        this.cam(
          r,
          PX + 8,
          y + 26,
          mix(150, 330, ez((u - 3) / 10)),
          mix(0.95, 0.86, k),
          [mix(0.62, 1.1, d), mix(0.65, 1.08, d), mix(0.7, 1.04, d)],
          0.25 * (1 - d),
          cl(1 - (u - 1) / 6),
        );
        this.m(r, PX, y, Math.PI / 2, { dip: 10, lit: 0.25, wear: 0.75 });
        this.heap(r, PX, y, 9, 44);
        person(r, PX + 40, y + 34, 0, 1.9, 0, { ...YODAKA, wind: 0.3 });
        const w = Math.min(cl((u - 5) / 3.4), 1);
        person(
          r,
          PX + 100 - w * 45,
          y + 72 - w * 32,
          0,
          w < 1 ? -2.5 : 1.7,
          w < 1 ? u * 6 : 0,
          TSUGUMI,
        );
        // 溜まった雪どけ水に、空が映る
        for (let i = 0; i < 22; i++) {
          const a = i * 2.399 + 0.9,
            q = 96 + Math.sqrt(i) * 50,
            x = PX + Math.cos(a) * q,
            Y = y + 20 + Math.sin(a) * q * 0.8,
            s = (12 + rnd(i, 7) * 26) * ez((u - 4.4 - i * 0.07) / 5);
          if (s < 1) continue;
          const c: C = [mix(0.4, 0.26, d), mix(0.42, 0.43, d), mix(0.46, 0.66, d)];
          for (let j = -4; j <= 4; j++) {
            const w = Math.sqrt(1 - (j / 4.6) ** 2) * (0.86 + rnd(i, j + 5) * 0.28);
            r.addBox(
              x + (rnd(i, j + 9) - 0.5) * s * 0.3,
              Y + j * s * 0.13,
              0.05,
              s * 2 * w,
              s * 0.135,
              0.2,
              0,
              0,
              ...c,
              3,
              0.08 + 0.2 * d,
            );
          }
          const o = (((this.T * 5 + i * 23) % 60) - 30) / 30;
          r.addSpr(
            0,
            x + o * s * 0.5,
            Y + s * 0.05,
            0.6,
            s * 0.55,
            s * 0.2,
            0.1,
            0.92,
            0.95,
            1,
            0.5 * d * (1 - Math.abs(o)),
            rnd(i, 9),
          );
        }
      },
    });
    l.push({
      d: 12,
      cue: [[0.2, () => this.snd.ambience("wind")]],
      text: [[1.6, 7.6, "誰も色の名を|知らない空が|あった。"]],
      draw: (u, k, r) => {
        const d = ez(u / 3);
        this.cam(
          r,
          PX + u * 26,
          VOID - u * 9,
          mix(1150, 1500, k),
          1,
          [mix(0.8, 0.4, d), mix(0.86, 0.66, d), mix(0.95, 1.1, d)],
          0.05,
          0,
        );
        // 雲の濃淡をやわらげて、晴れた空にする
        this.el.style.background = `rgba(104,164,236,${(0.5 * d * (1 - r.dim)).toFixed(3)})`;
        // 夜鷹が一羽。昼の空を、一度だけ横切る
        const bx = PX - 520 + u * 105,
          by = VOID + 190 - u * 34 + Math.sin(u * 0.9) * 26,
          a = -0.26 + Math.cos(u * 0.9) * 0.16,
          gl = Math.sin(u * 1.3) > 0.2 ? 0.15 : Math.sin(u * 13) * 0.8;
        for (let i = 0; i < 16; i++) {
          const x = PX - 1300 + ((rnd(i, 1) * 2700 + u * (14 + rnd(i, 2) * 16)) % 2700),
            y = VOID - 620 + rnd(i, 3) * 1250,
            z = 260 + rnd(i, 4) * 420;
          for (let j = 0; j < 3; j++)
            r.addSpr(
              0,
              x + (j - 1) * z * 0.5,
              y + Math.sin(i + j) * 30,
              2,
              z * (1 - Math.abs(j - 1) * 0.3),
              z * 0.34,
              0.06,
              1,
              1,
              1,
              0.42 * d,
              rnd(i, j),
            );
        }
        r.hull({
          mesh: "bird",
          x: bx,
          y: by,
          z: 120,
          yaw: a,
          roll: Math.sin(u * 0.9) * 0.22,
          flex: gl * 620,
        });
      },
    });
    return l;
  }
  // ---- 結末: 空いた塔へ
  private rooms(spare: boolean): Shot[] {
    const l: Shot[] = [
      {
        d: 9.5,
        cue: [
          [1.2, () => this.snd.play("charge", 0.7)],
          [4.6, () => this.snd.play("quake", 0.4)],
        ],
        text: [
          [1.2, 4.2, "「休め」と、|送った。"],
          [5, 9, "長い灯は、|尾のほうから消えた。<br>沈みはしなかった。|ただ、|止まった。"],
        ],
        draw: (u, k, r) => {
          this.cam(
            r,
            PX + 20,
            VOID - 40,
            mix(2100, 2700, ez(k)),
            0.9,
            [mix(0.9, 0.62, k), mix(0.92, 0.65, k), mix(1, 0.74, k)],
            0.2,
          );
          body(
            r,
            PX + 40 * (1 - Math.exp(-u * 0.4)),
            VOID,
            0.32,
            (f) => -420 + f * 0.02 * (1 - k),
            this.T * (1 - k * 0.8),
            ez((u - 1.6) / 7) * 1.05,
          );
        },
      },
      {
        d: 10,
        cue: [
          [0.2, () => this.snd.play("quake")],
          [4, () => this.snd.play("big", 0.3)],
          [6.4, () => this.snd.play("big", 0.25)],
        ],
        text: [
          [1, 5, "七日後、|嵐が来た。<br>塔が二つ、|灯を消した。"],
          [5.8, 9.6, "中には、|だれもいなかった。"],
        ],
        draw: (u, k, r) => {
          this.cam(r, PX, VOID + 20, mix(1500, 2000, ez(k)), 1, [0.42, 0.45, 0.52], 1);
          const w = (off: number) => (_i: number, j: number, h: number) =>
            u < off + j * 0.05 + h * 0.5 ? 0.28 + h * 0.2 : 0;
          tower(r, PX - 620, VOID - 420, w(3));
          tower(
            r,
            PX + 40,
            VOID - 160,
            (_i, _j, h) => (0.62 + h * 0.5) * (0.9 + 0.1 * Math.sin(this.T * 7 + h * 40)),
          );
          tower(r, PX + 690, VOID - 380, w(5));
          for (let i = 0; i < 4; i++)
            r.addLight(PX + 40, VOID, -620 + i * 260, 330, 0.4, 0.25, 0.12);
        },
      },
      {
        d: 9,
        cue: [
          [2, () => this.snd.play("chip", 0.5)],
          [2.9, () => this.snd.play("chip", 0.5)],
          [3.6, () => this.snd.play("chip", 0.5)],
          [4.4, () => this.snd.play("chip", 0.5)],
        ],
        text: [[1.4, 8.4, "伏せてあった椀が、|八年ぶりに|表を向いた。"]],
        draw: (u, k, r) => {
          this.cam(r, PX, PY + 10, mix(64, 120, ez(k)), 0.96, [0.44, 0.42, 0.42], 0.06, 0.05);
          r.addBox(PX, PY, 0, 190, 44, 5, 0, 0, 0.34, 0.27, 0.2, 3);
          for (let i = 0; i < 24; i++) {
            const x = PX - 88 + (i % 12) * 16,
              y = PY - 9 + ((i / 12) | 0) * 18,
              q = ez((u - 1.6 - i * 0.11) / 0.5);
            r.addBox(
              x,
              y,
              5 + Math.sin(q * Math.PI) * 4,
              5.4,
              5.4,
              2.6,
              0.4 + i,
              mix(0.45, -0.3, q),
              0.78,
              0.75,
              0.7,
              3,
            );
            if (q > 0.9) {
              r.addBox(x, y, 7.4, 3.6, 3.6, 0.5, 0.4, 0, 0.62, 0.44, 0.26, 3);
              if (i % 5 === 0)
                r.addSpr(
                  0,
                  x + Math.sin(this.T + i) * 1.5,
                  y - 2,
                  11 + ((this.T * 6 + i) % 8),
                  5,
                  5,
                  i,
                  0.9,
                  0.9,
                  0.9,
                  0.16,
                );
            }
          }
          for (let i = 0; i < 10; i++) {
            const e = i % 2 ? 1 : -1;
            person(r, PX - 84 + i * 18.5, PY + e * 32, 0, -e * 1.571, 0, {
              coat: CLOTH[i % 6],
              hood: CLOTH[(i + 2) % 6],
              sit: true,
              h: i === 4 || i === 7 ? 0.8 : 1.2,
              arm: q2(u, i),
            });
          }
          r.addLight(PX, PY, 40, 220, 0.95, 0.62, 0.34);
        },
      },
    ];
    function q2(u: number, i: number) {
      return cl((u - 3 - i * 0.2) / 0.6) * 1.1;
    }
    if (spare)
      l.push({
        d: 6.5,
        cue: [
          [1, () => this.snd.play("weld", 0.7)],
          [3, () => this.snd.play("weld", 0.7)],
        ],
        text: [[1, 6, "外の壁に、|二番機がいた。<br>朝になっても、|いた。"]],
        draw: (u, k, r) => {
          this.cam(
            r,
            PX + 60,
            230,
            mix(190, 235, ez(k)),
            0.9,
            [mix(0.4, 0.62, k), mix(0.44, 0.62, k), mix(0.52, 0.66, k)],
            1 - k * 0.5,
          );
          this.m(r, PX + 70, 226, -Math.PI / 2, { owl: true, lit: 0.7, dip: 2, wear: 0.8 });
          const f = u % 2 < 1.4 ? Math.random() : 0;
          r.addLight(PX + 92, 182, 24, 130 * f, 1.3 * f, 1.05 * f, 0.75 * f);
          this.heap(r, PX + 70, 226, 12, 40);
        },
      });
    l.push({
      d: 13.5,
      cue: [
        [1, () => this.snd.play("radio")],
        [9, () => this.snd.ambience("wind")],
      ],
      text: [
        [1.2, 5.6, "四年目の朝。<br>「第五塔シルベ、|定時連絡。"],
        [6.4, 12.6, "……空が、|晴れています」"],
      ],
      draw: (u, k, r) => {
        const d = ez((u - 5.4) / 5);
        this.cam(
          r,
          PX + u * 8,
          VOID + 40 - u * 6,
          mix(1700, 2300, ez(k)),
          1,
          [mix(0.6, 0.62, d), mix(0.62, 0.8, d), mix(0.68, 1.1, d)],
          0.2 * (1 - d),
          1 - d,
        );
        this.el.style.background = `rgba(104,164,236,${(0.34 * d * (1 - r.dim)).toFixed(3)})`;
        tower(r, PX + 40, VOID - 160, (_i, j, h) =>
          h < 0.8 ? 0.7 + 0.3 * Math.sin(j + h * 9) : 0,
        );
        r.addLight(PX + 40, VOID, 100, 600, 0.4, 0.3, 0.2);
        r.hull({
          mesh: "bird",
          x: PX - 620 + u * 96,
          y: VOID + 260 - u * 30,
          z: 160,
          yaw: -0.24 + Math.cos(u * 0.9) * 0.14,
          roll: Math.sin(u * 0.9) * 0.22,
          flex: (Math.sin(u * 1.3) > 0.2 ? 0.15 : Math.sin(u * 13) * 0.8) * 620,
        });
      },
    });
    return l;
  }
  // ---- 結末: 天蓋を守る
  private seven(spare: boolean): Shot[] {
    return [
      {
        d: 11,
        cue: [
          [2.4, () => this.snd.play("charge", 0.9)],
          [3.2, () => this.snd.play("gate", 0.6)],
          [6, () => this.snd.play("repair", 0.7)],
        ],
        text: [
          [1, 4.4, "約束は守られた。<br>アズマの炉に、|火が入った。"],
          [5.4, 10.4, "最初の夜に、|十二人。<br>次の月に、|四百人。"],
        ],
        draw: (u, k, r) => {
          this.cam(
            r,
            PX + 20,
            VOID + mix(120, -30, ez(k)),
            mix(1000, 1900, ez(k)),
            1,
            [mix(0.36, 0.5, k), mix(0.4, 0.52, k), mix(0.48, 0.58, k)],
            0.7,
          );
          tower(
            r,
            PX,
            VOID - 260,
            (i, j, h) => {
              const at = 2.6 + j * 0.22 + rnd(i, j + 9) * 2.4;
              return h < 0.52 - k * 0.16 || u < at ? 0 : u < at + 0.12 ? 1.4 : 0.5 + h * 0.45;
            },
            1,
          );
          for (let i = 0; i < 4; i++) {
            const g = ez((u - 2.6 - i * 1.5) / 2);
            r.addLight(PX, VOID - 100, -620 + i * 260, 330, 0.4 * g, 0.25 * g, 0.12 * g);
          }
        },
      },
      {
        d: 9,
        text: [
          [
            1.2,
            7.8,
            "灰の雪は、|今日も降っている。<br>空はもう、|誰の代でも|晴れないかもしれない。",
          ],
        ],
        draw: (u, k, r) => {
          this.cam(r, PX, 1010 - u * 15, mix(230, 290, ez(k)), 0.9, [0.5, 0.53, 0.6], 0.6);
          this.walkers(r, 22, PX, 960, 17, 15, u);
          for (let i = 0; i < 7; i++)
            for (const s of [-1, 1]) {
              const y = 1190 - i * 70;
              r.addBox(PX + s * 58, y, 0, 2.4, 2.4, 25, 0, 0, 0.2, 0.2, 0.21, 3);
              r.addBox(PX + s * 55, y, 25, 5, 4, 2, 0, 0.3, 1, 0.76, 0.46, 3, 0.9);
              r.addLight(PX + s * 52, y, 20, 95, 0.55, 0.36, 0.18);
            }
        },
      },
      {
        d: 9.5,
        cue: [
          [1.4, () => this.snd.play("chip", 0.6)],
          [2.5, () => this.snd.play("chip", 0.6)],
          [3.7, () => this.snd.play("chip", 0.5)],
          [5.2, () => this.snd.play("chip", 0.5)],
        ],
        text: [
          [1.2, 4.6, "塔の壁に、|名前を彫る場所を|作った。"],
          [5.4, 9, "十一万の名前には、|とても足りない|壁だった。"],
        ],
        draw: (_u, k, r) => {
          this.cam(r, PX, 196, mix(110, 250, ez(k)), 1, [0.56, 0.58, 0.64], 0.4);
          for (let j = 0; j < 16; j++)
            for (let i = 0; i < 100; i++) {
              const h = rnd(i, j + 31);
              if (h < 0.12 || i % 10 === 9) continue;
              r.addBox(
                PX - 200 + i * 4,
                176.4,
                7 + j * 3,
                1.2 + h * 1.9,
                0.5,
                0.7,
                0,
                0,
                0.92,
                0.91,
                0.88,
                3,
                0.12,
                h,
              );
            }
          for (let i = 0; i < 34; i++) {
            const x = PX - 190 + i * 11.5 + rnd(i) * 5,
              y = 184 + rnd(i, 3) * 9,
              f = 0.75 + 0.25 * Math.sin(this.T * 8 + i * 2);
            r.addBox(x, y, 0, 1.3, 1.3, 2.4, 0, 0, 0.86, 0.84, 0.78, 3);
            r.addBox(x, y, 2.4, 0.7, 0.7, 1.2, 0, 0.5, 1, 0.72, 0.36, 3, f);
            if (i % 3 === 0) r.addLight(x, y, 8, 58, 0.6 * f, 0.36 * f, 0.16 * f);
          }
          person(r, PX - 8, 200, 0, -1.57, 0, { ...TSUGUMI, h: 1.35, arm: 1.5 });
          for (const [x, i] of [
            [-74, 1],
            [-62, 4],
            [66, 2],
            [120, 0],
            [-132, 3],
          ])
            person(r, PX + x, 204 + i, 0, -1.57, 0, {
              coat: CLOTH[i],
              hood: CLOTH[(i + 1) % 6],
              h: x === -62 ? 0.8 : 1.25,
            });
        },
      },
      {
        d: 13,
        cue: [
          [1, () => this.snd.play("clamp", 0.6)],
          [7.4, () => this.snd.play("hydro", 0.8)],
          [8.6, () => this.snd.play("clamp", 0.7)],
        ],
        text: [
          [1.4, 5.8, "ツグミが言う。<br>「夜鳥隊、|全機帰投」"],
          [7.2, 11.8, "三年ぶりに、|機体の灯を|落とした。"],
        ],
        draw: (u, k, r) => {
          const e = u < 7.6 ? 1 : u < 8 ? (Math.sin(u * 60) > 0 ? 0.5 : 0.1) : 0,
            e2 = u < 9 ? 1 : 0,
            dn = 9 * ez((u - 7.4) / 1.8),
            y = PY - 20,
            X = PX - 34;
          this.cam(
            r,
            PX + 4,
            y + 8,
            mix(170, 300, ez(k)),
            0.93,
            [
              mix(0.52, 0.34, ez((u - 7) / 5)),
              mix(0.55, 0.37, ez((u - 7) / 5)),
              mix(0.62, 0.45, ez((u - 7) / 5)),
            ],
            0.35,
          );
          this.m(r, X, y, Math.PI / 2, { lit: e, dip: dn, wear: 0.6 });
          this.heap(r, X, y, 8, 40);
          if (spare)
            this.m(r, PX + 46, y, Math.PI / 2, {
              owl: true,
              lit: e2,
              dip: 9 * ez((u - 9) / 1.6),
              wear: 0.7,
            });
          else {
            r.addBox(PX + 46, y, 0, 54, 54, 0.4, 0, 0, 0.3, 0.31, 0.33, 3);
            r.addBox(PX + 46, y + 6, 0.4, 3, 3, 3, 0.3, 0, 0.2, 0.2, 0.2, 3);
            r.addBox(PX + 46, y + 6, 3.4, 2, 2, 2, 0.3, 0.4, 1, 0.7, 0.35, 3, 0.9);
            r.addLight(PX + 46, y + 8, 10, 80, 0.7, 0.42, 0.2);
          }
          person(r, X + 34, y + 36, 0, -2, 0, { ...YODAKA, wind: 0.5 });
          person(r, X + 48, y + 40, 0, -2.2, 0, TSUGUMI);
        },
      },
    ];
  }
  render(r: Renderer, T: number, dt: number): boolean {
    this.t += dt;
    this.T = T;
    this.dt = dt;
    this.base = Math.sqrt(r.w * r.h) / 1.0;
    if (r.h > r.w) this.base *= 0.84;
    while (this.n < 0 || (this.n < this.shots.length && this.t - this.at >= this.shots[this.n].d)) {
      if (this.n >= 0) this.at += this.shots[this.n].d;
      this.n++;
      this.cue = 0;
    }
    const s = this.shots[this.n];
    this.el.style.background = "";
    if (!s) return true;
    const u = this.t - this.at;
    if (s.cue) while (this.cue < s.cue.length && u > s.cue[this.cue][0]) s.cue[this.cue++][1]();
    const tx = s.text.find((q) => u > q[0] && u < q[1]),
      str = tx ? tr(tx[2]) : "";
    if (str !== this.text) {
      this.text = str;
      if (str)
        this.el.innerHTML = `<p>${str
          .split("<br>")
          .map((l) =>
            l
              .split("|")
              .map((w) => `<span>${w}</span>`)
              .join(""),
          )
          .join("<br>")}</p>`;
      else this.el.firstElementChild?.classList.add("off");
    }
    r.offX = r.offY = r.speed = r.hurt = 0;
    r.cuts = [];
    r.beams = [];
    r.haze = 0;
    r.veil = false;
    const lastS = this.n === this.shots.length - 1,
      f = lastS ? 2 : 0.8;
    r.dim = Math.max(1 - cl(u / 0.8), cl((u - s.d + f) / f));
    s.draw(u, u / s.d, r);
    this.world.render(r, T, dt);
    return false;
  }
}
