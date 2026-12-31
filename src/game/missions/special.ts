import { itemAt } from "../../core/collections";
import { nearest, TAU, clamp, angleDelta, turn } from "../../core/geometry";
import { tr, lang } from "../../i18n/i18n";
import type { Renderer } from "../../render/gl";
import { person } from "../../render/models";
import { fan, loop } from "../../render/telegraphs";
import { squads } from "../ai/squads";
import { damageUnit } from "../combat/damage";
import { moveUnit } from "../combat/mech";
import { dust, flashLight, shockRing } from "../effects";
import type { FoeKind, Unit } from "../entities";
import type { Game } from "../game";
import { spawnAce, spawnEnemy, spawnNearby } from "../units";
import { spawnWave } from "./waves";

type P = [number, number];
interface Soul {
  x: number;
  y: number;
  a: number;
  ph: number;
  c: number;
  h: number;
  out: number;
  pack: boolean;
  lamp: boolean;
  q: number;
}
const { sin, cos, atan2, hypot, abs, min, max, random } = Math;
const T = "ツグミ";
const COAT: [number, number, number][] = [
  [0.52, 0.48, 0.42],
  [0.38, 0.4, 0.44],
  [0.56, 0.42, 0.33],
  [0.36, 0.38, 0.35],
  [0.64, 0.62, 0.57],
  [0.46, 0.36, 0.38],
];
/** 見える範囲 */ const SEE = { walker: 250, turret: 300 } as Record<string, number>,
  HALF = 0.5;
const NOTES: { x: number; y: number; r: number; l: [string, string][] }[] = [
  {
    x: 1200,
    y: 2020,
    r: 170,
    l: [[T, "灯、ぜんぶ点いてる。……でも、足跡がない。私たちのしか。"]],
  },
  {
    x: 900,
    y: 1640,
    r: 180,
    l: [
      ["シルベの放送", "本日の配給は、通常どおりです。"],
      [T, "食堂だ。椀が並べてある。雪が、よそってあるみたいに積もって。"],
    ],
  },
  {
    x: 1500,
    y: 1330,
    r: 180,
    l: [
      [T, "学校。黒板の日付、八年前の冬で止まってる。"],
      [T, "……外套が三十。迎えを待つ順に、掛けたまま。"],
    ],
  },
  {
    x: 900,
    y: 960,
    r: 180,
    l: [[T, "壁に紙がある。最後の一枚。「死者を届け出れば、よその熱が減る。うちは、なしでいい」"]],
  },
  {
    x: 1200,
    y: 700,
    r: 190,
    l: [
      [T, "毎晩、異常なしって。死者なしって。だから、だれも来なかった。"],
      [T, "ミミズクは、一つを消して六つを残した、って言った。……五つだったんだ。ずっと。"],
    ],
  },
];
const NAMES: [string, string][] = [
  ["下の階の女", "名簿では、去年の冬に死にました。熱が、一人ぶん増えたそうです。"],
  ["下の階の男", "死んだことにすると、上の子に毛布が出る。それだけの話だよ。"],
  ["下の階の子供", "わたし、死んでるの? ……じゃあ、寒くないのは変だね。"],
  ["下の階の老人", "二度死んだ。二度とも、書類は立派だった。"],
];
const SEEDS: [string, string][] = [
  ["食堂のトキ", "大麦だね。袋の口を、縛り直しておくれ。湿ると泣くんだ、あれは。"],
  ["食堂のトキ", "蕎麦。寒いところで、一番先に起きる子だよ。"],
  ["食堂のトキ", "豆。……その袋、内側に名前が縫ってあるだろう。わたしの母のだ。"],
  ["食堂のトキ", "最後が菜種。灯にもなる。帰っておいで、もう十分だ。"],
];
export class SpecialMission {
  sus = 0;
  alarms = 0;
  hot = 0;
  warm = 1;
  shots = 0;
  crowd: Soul[] = [];
  path: P[] = [];
  private len: number[] = [];
  private pathLength = 0;
  s = 0;
  total = 0;
  lost = 0;
  cue = 0;
  tape = 6;
  cut = 0;
  read = false;
  rest = 0;
  private route = new Map<Unit, { p: P[]; i: number; w: number }>();
  frozen = new Set<Unit>();
  private notes: typeof NOTES = [];
  private last = 0;
  private lit0: P[] = [];
  constructor(
    public g: Game,
    public kind: string,
  ) {
    if (kind === "sneak") this.sneak();
    else if (kind === "cold") this.cold();
    else if (kind === "march") this.march();
    else this.quiet();
  }
  /** まだ気づいていない相手か。近づいただけでは起きない */
  still(u: Unit) {
    return (this.kind === "sneak" && this.hot <= 0) || this.frozen.has(u);
  }
  /** 計器に出す量 */
  meter(): [string, number, boolean] | null {
    return this.kind === "sneak"
      ? this.hot > 0
        ? ["警戒", clamp(this.hot / 13), true]
        : [
            this.eyes().length
              ? "見られている"
              : this.noise && this.sus > 0.02
                ? "ブーストの音"
                : "気配",
            this.sus,
            this.sus > 0.5,
          ]
      : this.kind === "cold"
        ? ["熱", this.warm, this.warm < 0.3]
        : null;
  }
  /** 輪の中でしていること */ verb() {
    return this.kind === "sneak"
      ? "話を聞いている"
      : this.kind === "cold"
        ? "袋を積んでいる"
        : this.kind === "quiet"
          ? this.read
            ? "止めている"
            : "聞いている"
          : this.g.m.id === "f3"
            ? "送っている"
            : "門を閉めている";
  }
  /** 警戒中は、だれも出てこない */ hide() {
    return this.kind === "sneak" && this.hot > 0;
  }
  get left() {
    return this.total - this.lost;
  }

  // ---- 潜入
  private sneak() {
    const g = this.g,
      w = g.w,
      L: P[][] = [
        [
          [900, 2100],
          [900, 1500],
          [300, 1500],
          [300, 2100],
        ],
        [
          [1500, 2100],
          [2100, 2100],
          [2100, 1500],
          [1500, 1500],
        ],
        [
          [900, 900],
          [900, 300],
          [300, 300],
          [300, 900],
        ],
        [
          [1500, 900],
          [2100, 900],
          [2100, 300],
          [1500, 300],
        ],
        [
          [900, 1500],
          [1500, 1500],
          [1500, 900],
          [900, 900],
        ],
      ];
    const go = (k: FoeKind, l: number, i: number, back = false) => {
      const route = itemAt(L, l);
      const p = back ? route.toReversed() : route;
      const [x, y] = itemAt(p, i);
      const next = (i + 1) % p.length;
      const [nx, ny] = itemAt(p, next);
      const u = spawnEnemy(g, k, x, y, { awake: false });
      this.route.set(u, { p, i: next, w: 0 });
      u.aim = atan2(ny - y, nx - x);
    };
    go("walker", 0, 1);
    go("walker", 1, 1);
    go("walker", 2, 0);
    go("walker", 3, 0);
    go("walker", 4, 0);
    go("walker", 4, 2);
    go("drone", 0, 3, true);
    go("drone", 3, 2, true);
    go("drone", 4, 1, true);
    for (const [x, y] of [
      [560, 1700],
      [1860, 1640],
      [600, 620],
      [1800, 640],
    ] as const) {
      const [a, b] = w.near(x, y, 40, g.R);
      g.spots.push({ x: a, y: b, done: false, p: 0 });
    }
    // 下の階の入口ごとに、立ち番が一人。首を振って見張る
    for (const s of g.spots) {
      const q = (s.x < 1200 ? 0 : Math.PI) + (s.y > 1200 ? -0.7 : 0.7) * (s.x < 1200 ? 1 : -1),
        [a, b] = w.near(s.x + cos(q) * 120, s.y + sin(q) * 120, 20, g.R),
        u = spawnEnemy(g, "walker", a, b, {
          awake: false,
          guard: atan2(s.y - b, s.x - a),
          ox: g.R() * 6,
        });
      u.aim = u.guard;
    }
    go("drone", 1, 0);
    go("drone", 2, 2, true);
    spawnEnemy(g, "turret", 1200, 1500 - 40, { guard: Math.PI / 2, aim: Math.PI / 2 });
    spawnEnemy(g, "turret", 2100, 1200, { guard: -Math.PI / 2, aim: -Math.PI / 2 });
    g.autoFire = false;
  }
  /** 見回り。道の角で立ち止まり、左右を見る */
  patrol(u: Unit, dt: number) {
    const g = this.g,
      r = this.route.get(u);
    if (this.frozen.has(u)) {
      u.vx = u.vy = 0;
      return;
    }
    if (u.stun > 0) return;
    if (!r) {
      if (u.kind === "turret") u.aim = u.guard + sin(g.t * 0.5 + u.ox) * 0.75;
      else if (u.guard) u.aim = u.guard + sin(g.t * 0.55 + u.ox) * 2.3;
      else u.aim += dt * 0.4 * u.sd;
      return;
    }
    const [x, y] = itemAt(r.p, r.i),
      d = hypot(x - u.x, y - u.y),
      a = atan2(y - u.y, x - u.x);
    if (r.w > 0) {
      r.w -= dt;
      u.vx *= 0.8;
      u.vy *= 0.8;
      u.aim = u.leg + sin((1.9 - r.w) * 3.3) * 0.9;
      if (r.w <= 0) {
        u.leg = a;
      }
      return;
    }
    const v = u.kind === "drone" ? 74 : 50;
    u.aim = turn(u.aim, a, dt * 2.6);
    if (abs(angleDelta(u.aim, a)) > 0.7) {
      u.vx *= 0.8;
      u.vy *= 0.8;
      return;
    }
    u.vx = cos(a) * v;
    u.vy = sin(a) * v;
    if (u.kind === "drone") {
      u.x += u.vx * dt;
      u.y += u.vy * dt;
    } else {
      moveUnit(g, u, dt);
      u.leg = turn(u.leg, a, dt * 4);
      u.phase += v * dt * 0.06;
    }
    if (d < 14) {
      r.i = (r.i + 1) % r.p.length;
      r.w = u.kind === "drone" ? 0 : 1.9;
    }
  }
  private spies(u: Unit): boolean {
    const p = this.g.p,
      dx = p.x - u.x,
      dy = p.y - u.y,
      d = hypot(dx, dy);
    if (u.stun > 0 || u.dead) return false;
    if (u.kind === "drone") return d < 78;
    if (d < 44) return true;
    const R = SEE[u.kind] || 230;
    return (
      d < R && abs(angleDelta(u.aim, atan2(dy, dx))) < HALF && this.g.w.los(u.x, u.y, p.x, p.y)
    );
  }
  /** 見つけた機体。だれに見つかったかを、しばらく示す */ caught: { u: Unit; t: number } | null =
    null;
  noise = false;
  /** いま、こちらを見ている機体 */ eyes(): Unit[] {
    return this.kind === "sneak" && this.hot <= 0 ? this.g.foes().filter((u) => this.spies(u)) : [];
  }
  /** その機体が、どうやって気づきかけているか */ how(u: Unit) {
    return u.kind === "drone"
      ? "真上"
      : hypot(u.x - this.g.p.x, u.y - this.g.p.y) < 44
        ? "近すぎる"
        : "視線";
  }
  /** 音を聞いた機体 */ ears(): Unit[] {
    const p = this.g.p;
    return this.kind === "sneak" && this.hot <= 0 && this.noise
      ? this.g.foes().filter((u) => hypot(u.x - p.x, u.y - p.y) < 230 && !this.spies(u))
      : [];
  }
  private alarm(why: string) {
    {
      const g = this.g,
        l = this.eyes(),
        u = nearest(g.p, l.length ? l : g.foes());
      this.caught = u ? { u, t: 3.2 } : null;
    }
    const g = this.g;
    this.sus = 0;
    this.alarms++;
    this.hot = 13;
    g.snd.play("alert");
    g.shake += 4;
    g.cut();
    if (this.alarms >= 3) {
      g.end(false, "見つかりすぎた。名簿は、その場で焼かれた");
      return;
    }
    g.say(
      T,
      tr(why) +
        (lang === "zh" ? "" : " ") +
        tr(this.alarms === 2 ? "次に見つかったら、名簿を焼かれる。" : "建物の陰で、視線を切って。"),
    );
    for (const u of g.u)
      if (u.team === 1 && !u.dead && hypot(u.x - g.p.x, u.y - g.p.y) < 760) {
        u.awake = true;
        u.t = max(u.t, 0.6);
      }
    spawnWave(g, ["walker", "shield"], 0, true);
  }
  private stepSneak(dt: number) {
    if (this.caught && (this.caught.t -= dt) <= 0) this.caught = null;
    const g = this.g,
      p = g.p,
      F = g.foes(),
      fired = g.used.w[0] + g.used.w[2];
    const n = g.spots.filter((s) => s.done).length;
    g.objText =
      n < 4 && this.hot > 0
        ? "視線を切って、警戒が解けるのを待つ"
        : n < 4
          ? `下の階の人を見つける ${n}/4`
          : "帰投地点へ戻る";
    if (this.hot > 0) {
      const eye = F.some(
        (u) =>
          u.awake &&
          hypot(u.x - p.x, u.y - p.y) < 520 &&
          (u.kind === "drone" || g.w.los(u.x, u.y, p.x, p.y)),
      );
      this.hot -= dt * (eye ? 0.35 : 1.5);
      if (this.hot <= 0) {
        g.say(T, "……静かになった。続けよう。");
        for (const u of F) {
          u.awake = false;
          u.st = 0;
          u.look = 0;
          if (!this.route.has(u) && u.kind !== "turret") {
            const c: P[] = [
              [900, 1500],
              [1500, 1500],
              [1500, 900],
              [900, 900],
            ];
            let best = Infinity,
              i = 0;
            for (const [index, [x, y]] of c.entries()) {
              const distance = hypot(x - u.x, y - u.y);
              if (distance < best) {
                best = distance;
                i = index;
              }
            }
            this.route.set(u, { p: c, i, w: 0 });
          }
        }
      }
    } else {
      let near = 0;
      for (const u of F)
        if (this.spies(u)) near = max(near, 2.6 - 1.5 * clamp(hypot(u.x - p.x, u.y - p.y) / 260));
      if (p.boost > 0.85 && F.some((u) => hypot(u.x - p.x, u.y - p.y) < 230)) {
        near = max(near, 0.55);
        this.noise = true;
      } else this.noise = false;
      const o = this.sus;
      this.sus = near
        ? min(1, this.sus + near * dt * (g.easy ? 0.7 : 1))
        : max(0, this.sus - dt * 0.4);
      if (o < 0.5 && this.sus >= 0.5) {
        g.snd.play("measure", 1);
        g.tip = "seen";
      }
      if (fired > this.shots && F.some((u) => hypot(u.x - p.x, u.y - p.y) < 420))
        this.alarm("銃声で気づかれた。");
      else if (this.sus >= 1)
        this.alarm(
          this.g.u.some((u) => u.kind === "drone" && this.spies(u))
            ? "上の飛行機に見つかった!"
            : "見つかった!",
        );
    }
    this.shots = fired;
    if (this.hot <= 0)
      this.collect(dt, 1.8, (k) => {
        const [w, x] = itemAt(NAMES, k);
        g.cut();
        g.say(w, x);
        if (k === 3) {
          g.say("記録番コヨミ", "四人。……生きている名で、書き直します。戻ってください。");
          g.exit = { x: 1200, y: 2270 };
        }
      });
    if (g.exit && hypot(g.exit.x - p.x, g.exit.y - p.y) < 80)
      g.end(
        true,
        this.alarms
          ? "四人の名前を、生きているほうへ戻した"
          : "誰にも気づかれず、四人の名前を取り戻した",
      );
  }
  private collect(dt: number, sec: number, f: (k: number) => void) {
    const g = this.g;
    for (const s of g.spots)
      if (!s.done) {
        if (hypot(s.x - g.p.x, s.y - g.p.y) < 58) {
          s.p += dt / sec;
          if (s.p >= 1) {
            s.done = true;
            g.snd.play("ok");
            shockRing(g, s.x, s.y, 80, 0.9, 0.92, 0.95);
            f(g.spots.filter((q) => q.done).length - 1);
          }
        } else s.p = max(0, s.p - dt * 0.5);
      }
  }

  // ---- 熱が尽きる探索
  private cold() {
    const g = this.g,
      w = g.w;
    w.vents = [{ x: 1200, y: 2150, r: 125 }];
    w.tanks = w.tanks.slice(0, 5);
    for (const [x, y] of [
      [900, 1700],
      [1500, 1500],
      [560, 1180],
      [1840, 1000],
      [1200, 1000],
      [900, 560],
      [1540, 520],
    ] as P[]) {
      let [a, b] = w.near(x, y, 20, g.R);
      for (let i = 0; i < 90 && !w.free(a, b, 62); i++) {
        const q = i * 2.4,
          d = i * 3.2;
        a = x + cos(q) * d;
        b = y + sin(q) * d;
      }
      g.valves.push({ x: a, y: b, p: 0, done: false });
    }
    for (const [x, y] of [
      [420, 1560],
      [1980, 1500],
      [600, 760],
      [1760, 660],
    ] as P[]) {
      const [a, b] = w.near(x, y, 30, g.R);
      g.spots.push({ x: a, y: b, done: false, p: 0 });
    }
    for (const [k, x, y] of [
      ["walker", 980, 1620],
      ["walker", 1420, 1420],
      ["walker", 1560, 1580],
      ["shield", 640, 1240],
      ["walker", 520, 1080],
      ["turret", 1900, 1080],
      ["walker", 1780, 920],
      ["tank", 1200, 860],
      ["shield", 1260, 940],
      ["walker", 960, 480],
      ["walker", 840, 640],
      ["sniper", 1500, 440],
      ["shield", 1600, 600],
    ] as const) {
      const u = spawnNearby(g, k, x, y, 40, { awake: false });
      if (k === "sniper") u.guard = 1;
      this.frozen.add(u);
      u.aim = g.R() * TAU;
    }
  }
  private stepCold(dt: number) {
    const g = this.g,
      p = g.p,
      n = g.spots.filter((s) => s.done).length;
    g.objText =
      this.warm < 0.3
        ? "熱が残り少ない。灯した管のそばへ"
        : n < 4
          ? `種の袋を見つける ${n}/4`
          : "帰投地点へ戻る";
    const hot =
      g.w.vents.some((v) => hypot(v.x - p.x, v.y - p.y) < v.r) ||
      g.smol.some((q) => hypot(q.x - p.x, q.y - p.y) < q.s * 1.5);
    this.warm = clamp(this.warm + dt * (hot ? 0.42 : -1 / (g.easy ? 46 : 34)));
    p.en = min(p.en, g.spec.en * (0.25 + 0.75 * this.warm));
    if (this.warm < 0.3) {
      if (this.last >= 0.3) {
        g.snd.play("alert", 0.8);
        g.tip = "cold";
      }
    }
    this.last = this.warm;
    if (this.warm <= 0 && !p.dead) {
      p.hp -= 130 * dt;
      g.hurtV = max(g.hurtV, 0.3);
      g.killer = "";
      if (p.hp <= 0) {
        p.hp = 0;
        p.dead = true;
        g.end(false, "炉が凍りついた");
        return;
      }
    }
    for (const v of g.valves)
      if (!v.done) {
        if (hypot(v.x - p.x, v.y - p.y) < 58) {
          v.p += dt / 1.3;
          if (v.p >= 1) {
            v.done = true;
            g.w.vents.push({ x: v.x, y: v.y + 24, r: 125 });
            g.snd.play("charge", 0.9);
            g.snd.play("clamp");
            shockRing(g, v.x, v.y, 120, 1, 0.6, 0.3);
            flashLight(g, v.x, v.y, 20, 240, 1, 0.5, 0.25, 0.5);
            let k = 0;
            for (const u of this.frozen)
              if (hypot(u.x - v.x, u.y - v.y) < 330) {
                this.frozen.delete(u);
                k++;
                if (u.dead) continue;
                u.awake = true;
                u.t = 0.8 + random() * 0.6;
                if (u.kind === "sniper") u.guard = 0;
                dust(g, u.x, u.y, 8, 14, 0.7);
              }
            if (k) {
              g.tip = "thaw";
              g.snd.play("crush", 0.7);
              if (!g.said.has("th")) {
                g.said.add("th");
                g.cut();
                g.say(T, "熱が戻ると、凍ってた警備機も起きる。……灯すなら、覚悟してから。");
              }
            }
          }
        } else v.p = max(0, v.p - dt * 0.5);
      }
    this.collect(dt, 1.6, (k) => {
      g.cut();
      g.say(...itemAt(SEEDS, k));
      if (k === 1) spawnWave(g, ["drone"], 0, true);
      if (k === 3) g.exit = { x: 1200, y: 2270 };
    });
    if (g.exit && hypot(g.exit.x - p.x, g.exit.y - p.y) < 80) g.end(true, "種を四袋、持ち帰った");
  }

  // ---- 撤退戦
  private march() {
    const g = this.g,
      big = g.m.id === "f3";
    this.path = big
      ? [
          [300, 40],
          [300, 900],
          [900, 900],
          [900, 300],
          [1500, 300],
          [1500, 900],
          [2100, 900],
          [2100, 1500],
          [1500, 1500],
          [900, 1500],
          [900, 2100],
          [1200, 2100],
          [1200, 2300],
        ]
      : [
          [1500, 40],
          [1500, 900],
          [900, 900],
          [900, 1500],
          [1500, 1500],
          [1500, 2100],
          [1200, 2100],
          [1200, 2300],
        ];
    this.len = [0];
    this.pathLength = 0;
    for (let i = 1; i < this.path.length; i++) {
      const [x, y] = itemAt(this.path, i),
        [px, py] = itemAt(this.path, i - 1);
      this.pathLength += hypot(x - px, y - py);
      this.len.push(this.pathLength);
    }
    this.total = big ? 40 : 24;
    this.s = big ? 360 : 260;
    for (let i = 0; i < this.total; i++)
      this.crowd.push({
        x: 0,
        y: 0,
        a: 0,
        ph: i * 1.7,
        c: i % 6,
        h: i % 5 === 3 ? 0.95 : 1.45,
        out: 0,
        pack: i % 2 === 0,
        lamp: i % 4 === 0,
        q: (random() - 0.5) * 38,
      });
    const [x, y] = this.along(this.s);
    g.core = spawnEnemy(g, "crowd", x, y, {
      team: 0,
      hp: this.total * 100,
      max: this.total * 100,
      awake: true,
    });
    [g.p.x, g.p.y] = this.along(this.s + 90);
    this.place(0);
    g.p.aim = Math.PI / 2;
    g.w.b = g.w.b.filter((b) => !(b.prop && this.dist(b.x, b.y) < 40));
    g.w.navDirty = true;
    g.w.tanks = g.w.tanks.filter((q) => this.dist(q.x, q.y) > 170);
    if (big && g.flags.includes("spare")) {
      const o = spawnAce(
        g,
        "ミミズク",
        g.p.x + 60,
        g.p.y + 30,
        { body: "kagami", legs: "saka", right: "mg", left: "blade", back: "vt8", gen: "ro3" },
        [0.19, 0.18, 0.2],
        2,
        0.55,
      );
      o.team = 0;
      o.awake = true;
    }
  }
  private dist(x: number, y: number) {
    let b = 1e9;
    for (let i = 1; i < this.path.length; i++) {
      const [a, c] = itemAt(this.path, i - 1),
        [e, f] = itemAt(this.path, i),
        l = hypot(e - a, f - c) || 1,
        k = clamp(((x - a) * (e - a) + (y - c) * (f - c)) / l / l);
      b = min(b, hypot(a + (e - a) * k - x, c + (f - c) * k - y));
    }
    return b;
  }
  along(s: number): P {
    s = clamp(s, 0, this.pathLength);
    let i = 1;
    while (i < this.len.length - 1 && itemAt(this.len, i) < s) i++;
    const start = itemAt(this.len, i - 1),
      k = (s - start) / (itemAt(this.len, i) - start),
      [a, b] = itemAt(this.path, i - 1),
      [c, d] = itemAt(this.path, i);
    return [a + (c - a) * k, b + (d - b) * k];
  }
  private place(dt: number) {
    this.crowd.forEach((f, i) => {
      if (f.out) {
        f.out += dt;
        f.x += cos(f.a) * 70 * dt;
        f.y += sin(f.a) * 70 * dt;
        f.ph += dt * 13;
        return;
      }
      const s = this.s - i * 9,
        [x, y] = this.along(s),
        [u, v] = this.along(s + 14),
        a = atan2(v - y, u - x),
        X = x - sin(a) * f.q,
        Y = y + cos(a) * f.q;
      if (!dt) {
        f.x = X;
        f.y = Y;
        f.a = a;
        return;
      }
      const d = hypot(X - f.x, Y - f.y),
        k = min(1, (90 * dt) / (d || 1));
      if (d > 1.5) {
        f.a = turn(f.a, atan2(Y - f.y, X - f.x), dt * 6);
        f.ph += dt * 7;
      }
      f.x += (X - f.x) * k;
      f.y += (Y - f.y) * k;
    });
  }
  private stepMarch(dt: number) {
    const g = this.g,
      p = g.p,
      c = g.objectiveCore,
      big = g.m.id === "f3",
      L = this.pathLength,
      [hx, hy] = this.along(this.s),
      F = g.foes(),
      end = this.s >= L - 6;
    if (c.dead || this.left < this.total * 0.3) {
      g.end(false, "列は、散り散りになった");
      return;
    }
    const near = F.some(
        (u) =>
          (u.kind !== "drone" && hypot(u.x - hx, u.y - hy) < 215) ||
          (u.kind === "plow" && hypot(u.x - c.x, u.y - c.y) < 300),
      ),
      far = hypot(p.x - hx, p.y - hy) > 470 && hypot(p.x - c.x, p.y - c.y) > 470,
      v = end ? 0 : near || far ? 0 : 40;
    if (near && !end) g.tip = "march";
    this.s += v * dt;
    this.place(dt);
    const live = this.crowd.filter((f) => !f.out),
      mid = live[live.length >> 1];
    if (mid) {
      c.x = mid.x;
      c.y = mid.y;
    }
    const gone = this.total - Math.ceil(c.hp / 100);
    while (this.lost < gone) {
      const f = live.pop();
      if (!f) break;
      f.out = 0.01;
      f.a = f.a + (random() < 0.5 ? 1.5 : -1.5);
      this.lost++;
      g.snd.play("hurt", 0.4);
      if (this.lost === 1) g.say(T, "列から、人がはぐれた。……建物に入った。追えない、いまは。");
    }
    g.objText = end
      ? big
        ? "制御核へ「休め」と送る"
        : "門を閉める"
      : `歩く人を守る 残り${this.left}人` + (far ? "(待っている)" : "");
    // 進んだ割合ごとに、後ろと脇から追手が来る
    const k = this.s / L,
      W: [number, FoeKind[], number][] = big
        ? [
            [0.1, ["walker", "walker", "drone"], 0],
            [0.2, ["shield", "walker", "walker", "drone"], 1],
            [0.3, ["sniper", "drone", "drone"], 2],
            [0.4, ["tank", "shield", "drone"], 0],
            [0.5, ["walker", "walker", "walker", "walker", "drone"], 1],
            [0.6, ["plow"], 0],
            [0.7, ["tank", "shield", "sniper", "drone"], 2],
            [0.8, ["walker", "walker", "shield", "drone", "drone"], 0],
            [0.9, ["tank", "tank", "shield", "sniper"], 1],
          ]
        : [
            [0.12, ["walker", "walker", "drone"], 0],
            [0.26, ["shield", "walker", "drone"], 1],
            [0.4, ["walker", "walker", "sniper"], 2],
            [0.54, ["tank", "shield", "drone"], 0],
            [0.68, ["plow"], 0],
            [0.82, ["walker", "walker", "shield", "drone", "drone"], 1],
          ];
    for (let wave = W[this.cue]; wave && k > wave[0]; wave = W[this.cue]) {
      const [, l, side] = wave;
      this.cue++;
      let at = this.along(this.s - this.total * 9 - 330);
      if (side) {
        const [x, y] = this.along(this.s + 60),
          a = atan2(hy - at[1], hx - at[0]) + (side === 1 ? 1.4 : -1.4);
        at = [clamp(x + cos(a) * 420, 60, 2340), clamp(y + sin(a) * 420, 60, 2340)];
      }
      squads(l).forEach((q, i) => {
        for (const kind of q) {
          const u = spawnNearby(g, kind, at[0], at[1], 70, {
            awake: true,
            obj: kind !== "drone" && (kind === "plow" || i % 2 === 0),
          });
          if (kind === "plow") {
            g.boss = u;
            u.t = 3;
            g.snd.play("quake");
            g.tip = "ram2";
          }
        }
      });
      g.snd.play("alert");
      if (g.m.mid[this.cue - 1]) g.mid(this.cue - 1);
      if (this.cue % 3 === 0) {
        g.resupply();
        p.kits = min(3, p.kits + 1);
        g.tip = "supply";
      }
    }
    if (!end) return;
    if (F.length > 3 && !this.rest) {
      g.objText = `門の前の追手を退ける 残り${F.length}機`;
      return;
    }
    if (!g.spots.length) {
      this.rest = 1;
      const [x, y] = g.w.near(big ? 1200 : 1290, 2200, 20, g.R);
      g.spots.push({ x, y, done: false, p: 0 });
      g.mid(W.length);
    }
    this.collect(dt, big ? 3.6 : 2, () => {
      g.snd.play(big ? "charge" : "gate");
      for (const u of g.foes()) damageUnit(g, u, 1e5, 0, u.x + 5, u.y, p);
      const m = this.lost <= this.total * 0.1,
        few = this.left < this.total * 0.6;
      g.end(
        true,
        this.lost
          ? `${this.left}人が着いた。${this.lost}人は、まだ戻らない`
          : `${this.total}人、全員が着いた`,
      );
      if (g.result) {
        g.result.flag = big ? "" : m ? "whole" : "part";
        g.result.share = this.left / this.total;
        if (!big && !m)
          g.result.after = few
            ? [
                "椀は、余った。トキは余ったぶんも温めて、朝まで火を落とさなかった。",
                "組合の男は、はぐれた人を探しに出た。だれにも頼まずに、灯を一つだけ持って。",
              ]
            : [
                "椀が足りなかった。着いた人たちは順番に使い、来ていない人の番も飛ばさずに数えた。",
                "組合の男は、取り分の板に一行足した。「地下」。その下に、まだ来ていない人の数を、小さく書いた。",
              ];
      }
    });
  }

  // ---- 戦わずに歩く
  private quiet() {
    const g = this.g;
    this.notes = [...NOTES];
    g.autoFire = false;
    g.w.tanks = [];
    g.w.vents = [];
    for (const x of [856, 1456])
      for (let y = 2060; y > 380; y -= 170) g.posts.push({ x, y, on: 1 });
    for (const y of [856, 1456])
      for (let x = 200; x < 2300; x += 170)
        if (abs(x - 900) > 70 && abs(x - 1500) > 70) g.posts.push({ x, y, on: 1 });
    const [a, b] = g.w.near(1200, 430, 20, g.R);
    g.spots.push({ x: a, y: b, done: false, p: 0 });
    for (const [x, y, n] of [
      [820, 1650, 8],
      [1570, 1330, 6],
      [820, 960, 4],
    ] as [number, number, number][])
      for (let i = 0; i < n; i++) this.lit0.push([x + (i % 4) * 22, y + ((i / 4) | 0) * 26]);
  }
  private stepQuiet(dt: number) {
    const g = this.g,
      p = g.p;
    g.objText = !this.read
      ? "放送の出どころを探す"
      : this.cut
        ? "帰投地点へ戻る"
        : "放送を止めるか、そのまま帰るか";
    const q = this.notes.find((n) => hypot(n.x - p.x, n.y - p.y) < n.r);
    if (q && !g.radio.length) {
      this.notes = this.notes.filter((n) => n !== q);
      q.l.forEach((l) => g.say(...l));
    }
    if (!this.cut && !g.radio.length && (this.tape -= dt) <= 0) {
      this.tape = 21;
      g.say(
        "シルベの放送",
        this.last++ % 2 === 0 ? "第五塔シルベ、定時連絡。" : "異常なし。死者なし。",
      );
      g.snd.play("radio", 0.6);
    }
    const tower = itemAt(g.spots, 0);
    this.collect(dt, this.read ? 3.4 : 2.2, () => {
      g.cut();
      if (!this.read) {
        this.read = true;
        tower.done = false;
        tower.p = 0;
        g.mid(0);
        g.mid(1);
        g.mid(2);
        g.exit = { x: 1200, y: 2270 };
      } else {
        this.cut = 1;
        g.posts.forEach((o, i) => {
          if (i % 3) o.on = 0;
        });
        g.snd.play("gate", 0.8);
        g.mid(3);
      }
    });
    if (this.read && !this.cut && hypot(tower.x - p.x, tower.y - p.y) > 60) tower.p = 0;
    if (g.exit && hypot(g.exit.x - p.x, g.exit.y - p.y) < 80) {
      g.end(true, this.cut ? "第五塔の声は、止まった" : "第五塔の声は、今夜も流れている");
      if (g.result) g.result.flag = this.cut ? "mute" : "voice";
    }
  }

  step(dt: number) {
    if (this.kind === "sneak") this.stepSneak(dt);
    else if (this.kind === "cold") this.stepCold(dt);
    else if (this.kind === "march") this.stepMarch(dt);
    else this.stepQuiet(dt);
  }
  draw(r: Renderer) {
    const g = this.g,
      t = g.t;
    if (this.kind === "sneak") {
      for (const u of g.u) {
        if (u.dead || u.team !== 1 || u.awake || !r.vis(u.x, u.y, 320)) continue;
        const on = this.hot <= 0 && this.spies(u),
          C: [number, number, number] = on ? [1, 0.15, 0.08] : [1, 0.72, 0.42];
        if (u.kind === "drone") {
          loop(r, u.x, u.y, 78, 1.6, on ? 1 : 0.6, C);
          r.addLight(u.x, u.y, 14, 110, 0.5, 0.32, 0.2);
        } else if (u.stun <= 0) {
          fan(r, u.x, u.y, u.aim, HALF, SEE[u.kind] || 230, on ? 1 : 0.55, C);
          r.addLight(u.x + cos(u.aim) * 110, u.y + sin(u.aim) * 110, 10, 150, 0.34, 0.22, 0.13);
        }
      }
      for (const s of g.spots)
        if (!s.done && r.vis(s.x, s.y, 40))
          person(r, s.x, s.y + 2, 0, 1.57, 0, {
            coat: itemAt(COAT, (s.x | 0) % 6),
            hood: [0.3, 0.3, 0.31],
            h: 1.35,
            sit: true,
            lamp: true,
          });
    }
    if (this.kind === "cold") {
      for (const u of this.frozen)
        if (!u.dead && r.vis(u.x, u.y, 60)) {
          r.addBox(u.x, u.y, 0, u.r * 2.4, u.r * 2, 7, u.aim, 0.4, 0.76, 0.8, 0.86, 3);
          r.addBox(
            u.x,
            u.y,
            u.kind === "tank" ? 19 : u.kind === "sniper" ? 29 : 40,
            u.r * 1.3,
            u.r * 1.1,
            4,
            u.aim,
            0.4,
            0.82,
            0.86,
            0.92,
            3,
          );
        }
      for (const s of g.spots)
        if (!s.done) {
          for (const [a, b, z, q] of [
            [-9, 3, 0, 0.3],
            [9, 2, 0, -0.2],
            [0, -3, 11, 0.9],
          ] as const) {
            r.addBox(s.x + a, s.y + b, z, 19, 13, 11, q, 0.16, 0.62, 0.52, 0.36, 3);
            r.addBox(s.x + a, s.y + b, z + 4, 19.6, 13.6, 2, q, 0.1, 0.36, 0.27, 0.17, 3);
          }
          r.addLight(s.x, s.y, 16, 90, 0.5, 0.42, 0.3);
        }
    }
    if (this.kind === "march") {
      for (let i = 0; i < 9; i++) {
        const s = this.s + 60 + i * 62 + ((t * 34) % 62),
          [x, y] = this.along(s),
          [u, v] = this.along(s + 10),
          a = atan2(v - y, u - x);
        if (s > this.pathLength - 30 || !r.vis(x, y, 30)) continue;
        for (const e of [-1, 1]) {
          r.addSpr(
            4,
            x - sin(a) * e * 7,
            y + cos(a) * e * 7,
            1.2,
            11,
            3.4,
            a - e * 0.72,
            0.1,
            0.09,
            0.08,
            0.5,
          );
          r.addSpr(
            5,
            x - sin(a) * e * 7,
            y + cos(a) * e * 7,
            1.6,
            10,
            2,
            a - e * 0.72,
            1,
            0.78,
            0.5,
            0.55 * (1 - i / 10),
          );
        }
      }
      for (const f of this.crowd)
        if (f.out < 1.6 && r.vis(f.x, f.y, 20))
          person(r, f.x, f.y, 0, f.a, f.ph, {
            coat: itemAt(COAT, f.c),
            hood: itemAt(COAT, (f.c + 2) % 6),
            h: f.h,
            pack: f.pack,
            lamp: f.lamp,
          });
      const [x, y] = itemAt(this.path, this.path.length - 1);
      if (r.vis(x, y, 200)) {
        for (const s of [-1, 1])
          r.addBox(x + s * 74, y + 6, 0, 26, 34, 62, 0, 0.06, 0.34, 0.34, 0.35, 1);
        r.addBox(x, y + 10, 50, 124, 16, 14, 0, 0, 0.32, 0.32, 0.33, 1);
        r.addBox(x, y + 1.6, 53, 60, 1, 4, 0, 0, 1, 0.74, 0.44, 3, 0.8);
        r.addLight(x, y - 10, 30, 190, 0.8, 0.54, 0.28);
      }
    }
    if (this.kind === "quiet") {
      for (const [x, y] of this.lit0)
        if (r.vis(x, y, 20)) {
          r.addBox(x, y, 0, 15, 12, 5, 0, 0, 0.34, 0.28, 0.22, 3);
          r.addBox(x, y, 5, 5, 5, 2.4, 0.4, -0.2, 0.72, 0.7, 0.66, 3);
          r.addBox(x, y, 7.2, 4, 4, 1.4, 0.4, 0.4, 0.9, 0.92, 0.95, 3);
        }
      const s = g.spots[0];
      if (s && r.vis(s.x, s.y, 60)) {
        r.addBox(s.x, s.y - 14, 0, 40, 14, 20, 0, 0, 0.3, 0.3, 0.31, 3);
        for (const e of [-1, 1])
          for (let i = 0; i < 3; i++) {
            r.addBox(s.x + e * 9, s.y - 6.4, 11, 11, 1, 3, 0, 0, 0.7, 0.68, 0.62, 3, 0, 0.2, 0);
            r.addBox(
              s.x + e * 9 + cos(t * (this.cut ? 0 : 1.6) + i * 2.1) * 3,
              s.y - 5.8,
              12 + sin(t * (this.cut ? 0 : 1.6) + i * 2.1) * 3,
              1.6,
              0.5,
              1.6,
              0,
              0,
              0.1,
              0.1,
              0.1,
              3,
            );
          }
        r.addLight(s.x, s.y, 16, 120, 0.8, 0.55, 0.3);
      }
    }
  }
}
