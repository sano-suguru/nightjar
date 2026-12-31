import { itemAt } from "../../core/collections";
import { nearest, TAU, clamp, angleDelta } from "../../core/geometry";
import type { Renderer } from "../../render/gl";
import {
  body,
  bite,
  fluke,
  gun,
  gill,
  block,
  HALF,
  SIDE,
  BAY,
  TOP,
  POST,
} from "../../render/whale";
import type { Rect } from "../../world/shaftmap";
import { World, type Building } from "../../world/world";
import { damageUnit } from "../combat/damage";
import { damageBuilding, debris, hitTank } from "../combat/terrain";
import { dust, explosion, flashLight, particle, shockRing, volumeAt } from "../effects";
import type { Unit } from "../entities";
import type { Game } from "../game";
import { spawnEnemy, spawnNearby } from "../units";

const T = "ツグミ",
  K = "組合の男";
const ease = (k: number) => k * k * (3 - 2 * k);
export type State =
  | "under"
  | "seek"
  | "snap"
  | "warn"
  | "rise"
  | "up"
  | "belly"
  | "tail"
  | "still"
  | "end";
/** 浮いてくる道 [縦か, 位置] */
const LANES: [boolean, number][] = [
  [true, 900],
  [false, 900],
  [true, 1500],
];
const HIT = 158;
const mapCell = (v: number, m: number) => clamp((v / 40) | 0, 0, m - 1);
export class Hunt {
  st: State = "under";
  t = 0;
  n = 0;
  k = 0;
  dir = 1;
  c = -4600;
  z = -760;
  out = 0;
  front = -1300;
  roll = 0;
  private rt = 7;
  private rs = 1;
  /** 1頭 2背 3腹 4尾 5静か。負けたら、この場面の始めから */ stage = 1;
  static from = 1;
  maw: { x: number; y: number; z: number; gape: number; a: number; fed: boolean; stuck: number } = {
    x: 1200,
    y: 1500,
    z: -900,
    gape: 0,
    a: 0,
    fed: false,
    stuck: 0,
  };
  private bites = 0;
  private jaw = true;
  hole: { x: number; y: number }[] = [];
  parts: { u: Unit; o: number; q: number; gill: boolean; ph: number; open: number }[] = [];
  private ribs: { b: Building; o: number; q: number; k: string; l: number; w: number }[] = [];
  private deck: Rect | null = null;
  private cut = [false, false, false];
  private jt = 2;
  private rent: { x: number; y: number; o: number } | null = null;
  private owl = false;
  private town: World | null = null;
  private wave = -1;
  private waveT = 6;
  private shut = 0;
  tail: {
    x: number;
    y: number;
    a: number;
    p: number;
    ph: number;
    t: number;
    hit: boolean;
    twice: boolean;
  } = { x: 0, y: 0, a: 0, p: 1.2, ph: 0, t: 0, hit: false, twice: false };
  send = 0;
  private tx: [number, number] = [1200, 1200];
  jets: { x: number; y: number; t: number }[] = [];
  private burnt = 0;
  constructor(private g: Game) {
    if (Hunt.from > 1) {
      this.n = 1;
      this.stage = Hunt.from;
    } else {
      spawnNearby(g, "drone", 1000, 1650, 90);
      spawnNearby(g, "drone", 1400, 1650, 90);
      spawnNearby(g, "walker", 1200, 1500, 60);
    }
  }
  private go(s: State) {
    this.st = s;
    this.t = 0;
    this.pause = false;
  }
  /** 噛ませに行く熱槽 */ lure() {
    if (this.st !== "seek" || this.t > (this.bites ? 2.5 : 4)) return null;
    return nearest(this.g.p, this.g.w.tanks, (tank) => tank.hp > 0, 900);
  }
  inRing() {
    return this.st === "still" && Math.hypot(this.g.p.x - this.tx[0], this.g.p.y - this.tx[1]) < 62;
  }
  private mark(n: number) {
    this.stage = n;
    Hunt.from = Math.max(Hunt.from, n);
    const p = this.g.p;
    p.hp = Math.min(p.max, p.hp + p.max * 0.22);
    if (n % 2 && !this.g.cond.includes("nokit")) p.kits = Math.min(3, p.kits + 1);
    this.g.resupply();
  }
  lane() {
    return itemAt(LANES, this.k);
  }
  /** 道に沿った位置と横のずれを、地図の座標へ */
  along(o: number, q: number): [number, number] {
    const [v, p] = this.lane();
    return v ? [p + q, 1200 + o] : [1200 + o, p + q];
  }
  private local(x: number, y: number): [number, number] {
    const [v, p] = this.lane();
    return v ? [y - 1200, x - p] : [x - 1200, y - p];
  }
  onBack(u: { x: number; y: number }) {
    const d = this.deck;
    return !!d && this.st !== "belly" && u.x > d.x0 && u.x < d.x1 && u.y > d.y0 && u.y < d.y1;
  }
  unsafe(u: { x: number; y: number }) {
    return this.st === "belly"
      ? false
      : this.onBack(u) ||
          LANES.some(([v, q]) => Math.abs((v ? u.x : u.y) - q) < SIDE + 36) ||
          this.hole.some((h) => Math.hypot(h.x - u.x, h.y - u.y) < 210);
  }
  nearSafe(x: number, y: number): [number, number] {
    if (this.deck && this.st === "up") {
      const [o] = this.local(x, y);
      return this.along(clamp(o, -1080, 1080), 0);
    }
    for (let r = 30; r < 1200; r += 30)
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU,
          X = x + Math.cos(a) * r,
          Y = y + Math.sin(a) * r;
        if (X > 40 && Y > 40 && X < 2360 && Y < 2360 && this.g.w.free(X, Y, 30)) return [X, Y];
      }
    return this.g.safe;
  }
  /** 自機のいる床から、歩いて行けるか。噛み跡で切り離されることがある */
  private walk: Int16Array | null = null;
  private reach(x: number, y: number) {
    const w = this.g.w,
      p = this.g.p;
    if (!this.walk || this.walk.length !== w.N * w.M) this.walk = w.field();
    w.flow(p.x, p.y, this.walk);
    for (const [a, b] of [
      [0, 0],
      [40, 0],
      [-40, 0],
      [0, 40],
      [0, -40],
    ] as const)
      if (itemAt(this.walk, mapCell(y + b, w.M) * w.N + mapCell(x + a, w.N)) >= 0) return true;
    return false;
  }
  private bridge() {
    const g = this.g,
      p = g.p;
    if (this.onBack(p) || g.hop || g.fall || p.dead) return;
    const [o] = this.local(p.x, p.y),
      [x, y] = this.along(clamp(o, -1050, this.st === "still" ? 200 : 1050), 0);
    if (this.reach(x, y)) return;
    g.once("leap", () => g.say(T, "道が切れてる。背中まで、跳んで。"));
    this.hop(x, y);
  }
  private hop(x: number, y: number) {
    const p = this.g.p;
    p.mel = null;
    this.g.fall = 0;
    this.g.hop = { t: 0, x0: p.x, y0: p.y, x, y };
  }
  private near(): number {
    const p = this.g.p,
      d = LANES.map(([v, q]) => Math.abs((v ? p.x : p.y) - q));
    const f = d.map((v) => (v < 262 ? 1500 + v : v));
    return f.indexOf(Math.min(...f));
  }
  step(dt: number) {
    const g = this.g;
    this.t += dt;
    const S = this.st;
    if (S === "under") {
      // 街の下を、長いあいだ通りすぎる
      const D = 11;
      if (this.n) {
        this.resume();
        return;
      }
      g.objText = "下を何かが通る。過ぎるのを待つ";
      this.c = -4600 + (this.t / D) * 9200;
      this.z = -470 - Math.sin((this.t / D) * 3.14) * 160;
      if (this.t < dt * 1.5) g.snd.play("quake", 0.8);
      g.shake = Math.max(g.shake, 1.2);
      if (this.t > D) {
        this.n = 1;
        g.cut();
        g.say(T, "戻ってくる。今度は、上を向いてる。");
        this.feed(6);
        this.go("seek");
      }
    } else if (S === "seek") this.seek(dt);
    else if (S === "snap") this.snap(dt);
    else if (S === "warn") {
      g.objText = "赤い線の間から離れる";
      g.shake = Math.max(g.shake, 2.4);
      if (Math.random() < dt * 40) {
        const [x, y] = this.along((Math.random() - 0.5) * 2400, (Math.random() - 0.5) * 390);
        dust(g, x, y, 1, 22, 0.6);
        if (Math.random() < 0.3)
          g.w.scar.line(x, y, Math.random() - 0.5, Math.random() - 0.5, 90, 4, 200, 1);
      }
      if (this.t > 3.1) {
        this.front = -1320;
        g.snd.play("fell");
        g.snd.play("big");
        this.go("rise");
      }
    } else if (S === "rise") this.rise(dt);
    else if (S === "up") this.back(dt);
    else if (S === "belly") this.gut(dt);
    else if (S === "tail") this.thrash(dt);
    else if (S === "still") this.rest(dt);
    else this.sink(dt);
    if (this.jets.length) this.stepJets(dt);
  }
  /** やり直し。前に着いた場面から */
  private resume() {
    const s = this.stage;
    this.jaw = s < 2;
    if (s === 1) this.go("seek");
    else if (s === 2) {
      this.k = this.near();
      this.go("warn");
    } else if (s === 3) this.swallow();
    else if (s === 4) this.whip();
    else this.calm();
  }
  // ---- 頭: 下から街ごと噛みに来る。熱槽を噛ませる
  /** 食わせるための熱槽を、街に落としておく */
  private feed(n: number) {
    const g = this.g,
      p = g.p;
    for (let i = 0, k = 0; i < 90 && k < n; i++) {
      const a = Math.random() * TAU,
        d = 170 + Math.random() * 520,
        x = clamp(p.x + Math.cos(a) * d, 90, 2310),
        y = clamp(p.y + Math.sin(a) * d, 90, 2310);
      if (
        g.w.free(x, y, 24) &&
        this.reach(x, y) &&
        !g.w.tanks.some((q) => q.hp > 0 && Math.hypot(q.x - x, q.y - y) < 230)
      ) {
        g.w.tanks.push({ x, y, hp: 60, t: -1 });
        dust(g, x, y, 6, 18);
        g.snd.play("slab", 0.5);
        k++;
      }
    }
  }
  private seek(dt: number) {
    const g = this.g,
      p = g.p,
      m = this.maw;
    if (this.t < dt * 1.5) {
      const a = Math.random() * TAU;
      m.x = clamp(p.x + Math.cos(a) * 420, 200, 2200);
      m.y = clamp(p.y + Math.sin(a) * 420, 200, 2200);
      m.a = (Math.random() - 0.5) * 0.7;
      if (!g.w.tanks.some((q) => q.hp > 0 && Math.hypot(q.x - p.x, q.y - p.y) < 400)) {
        this.feed(3);
        g.once("feed", () => g.say(K, "熱槽を落とす! 惜しいが、食わせてやれ!"));
      }
    }
    if (!g.boss) {
      g.boss = spawnEnemy(g, "whale", m.x, m.y, {
        awake: true,
        drop: 400,
        name: "ハクゲイの顎",
        hp: 10500,
        max: 10500,
        r: 74,
      });
    }
    g.objText = "熱槽のそばへ誘い、噛ませる";
    g.tip = "bait";
    const L = this.bites ? 2.5 : 4,
      lock = this.t > L,
      d = Math.hypot(p.x - m.x, p.y - m.y),
      v = Math.min(d / dt, 300 + this.t * 60);
    if (!lock && d > 1) {
      m.x += ((p.x - m.x) / d) * v * dt;
      m.y += ((p.y - m.y) / d) * v * dt;
    }
    m.x = clamp(m.x, 175, 2225);
    m.y = clamp(m.y, 175, 2225);
    m.z = -900 + 420 * clamp(this.t / (L + 1), 0, 1);
    m.gape = clamp((this.t - L) * 1.4, 0.15, 1);
    g.shake = Math.max(g.shake, lock ? 3 : 1);
    if (lock && this.t - dt <= L) {
      g.snd.play("alert");
      g.snd.play("quake");
    }
    if (lock && Math.random() < dt * 30) {
      const a = Math.random() * TAU;
      dust(g, m.x + Math.cos(a) * HIT, m.y + Math.sin(a) * HIT, 1, 16, 0.6);
    }
    if (this.t > L + 1.25) {
      m.fed = false;
      m.stuck = 0;
      this.go("snap");
    }
  }
  private snap(dt: number) {
    const g = this.g,
      p = g.p,
      m = this.maw,
      t = this.t,
      S = m.stuck;
    if (this.over) {
      g.objText = "潜っていく";
      m.gape = 0.5 + 0.3 * Math.sin(t * 20);
      m.z -= dt * (60 + t * 160);
      return;
    }
    const b = g.activeBoss;
    b.x = m.x;
    b.y = m.y;
    if (t < 0.3) {
      m.z = -480 + 560 * ease(t / 0.3);
      m.gape = 1;
      if (t + dt >= 0.16 && t < 0.16) this.chew();
    }
    const shut = 1.5 + S,
      close = clamp((t - shut) / 0.22, 0, 1);
    b.drop = t > 0.2 && t < shut + 0.5 ? 0 : 400;
    g.objText = m.fed ? "口が壊れた。喉を撃つ" : "開いた喉を撃つ";
    if (t > 0.3 && t < shut) {
      m.z = 80 + Math.sin(t * 9) * 5 * (m.fed ? 1 : 0.4);
      m.gape = m.fed ? 0.8 + Math.sin(t * 14) * 0.12 : 1;
    }
    if (t > shut) {
      m.gape = 1 - close;
      if (close === 1 && t - dt < shut + 0.22) {
        g.snd.play("slab", 1.2);
        g.shake = 8;
      }
    }
    if (t > shut + 0.5) {
      const u = t - shut - 0.5;
      m.z = 80 - u * u * 900;
    }
    if (
      t > 0.28 &&
      t < shut + 0.3 &&
      !g.hop &&
      !p.dead &&
      Math.hypot(p.x - m.x, p.y - m.y) < HIT * 0.72 &&
      g.t > this.burnt
    ) {
      this.burnt = g.t + 1.2;
      g.cause = "ハクゲイの顎";
      damageUnit(g, p, 520, 200, m.x, m.y, null);
      const a = Math.atan2(p.y - m.y, p.x - m.x) || 0;
      this.hop(...this.nearSafe(m.x + Math.cos(a) * 250, m.y + Math.sin(a) * 250));
    }
    if (b.dead || b.hp <= 0) {
      this.jaw = false;
      g.cut();
      g.say(T, "顎が落ちた。……潜る。今度は、体ごと来るよ。");
      if (m.z > -100)
        for (let i = 0; i < 6; i++)
          g.late.push([
            i * 0.22,
            m.x + (Math.random() - 0.5) * 220,
            m.y + (Math.random() - 0.5) * 220,
            50,
          ]);
      this.mark(2);
      this.c = 0;
      g.wait(2.4, () => {
        if (this.st === "snap") {
          this.k = this.near();
          this.go("warn");
          g.snd.play("alert");
        }
      });
      this.t = 0;
      b.hp = 1e9;
      b.dead = true;
      g.boss = null;
      g.u = g.u.filter((u) => u !== b);
      this.over = true;
      return;
    }
    if (t > shut + 1.7) {
      this.bites++;
      this.go("seek");
    }
  }
  private over = false;
  /** 円く街を噛みちぎる */
  private chew() {
    const g = this.g,
      w = g.w,
      m = this.maw,
      p = g.p,
      R = HIT;
    const fed = w.tanks.filter((k) => k.hp > 0 && Math.hypot(k.x - m.x, k.y - m.y) < R + 34);
    g.snd.play("fell");
    g.snd.play("big");
    g.shake = 16;
    this.hole.push({ x: m.x, y: m.y });
    for (const [a, b] of [
      [1, 0.42],
      [0.42, 1],
      [0.76, 0.76],
      [0.92, 0.62],
      [0.62, 0.92],
    ] as const) {
      const r = { x0: m.x - R * a, x1: m.x + R * a, y0: m.y - R * b, y1: m.y + R * b };
      w.cutDeck(r);
      w.dropCurb(r);
    }
    w.holes++;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU,
        d = Math.sqrt(Math.random()) * R * 1.1;
      w.chunks.push({
        x: m.x + Math.cos(a) * d,
        y: m.y + Math.sin(a) * d,
        z: 0,
        vz: 120 + Math.random() * 480,
        w: 14 + Math.random() ** 2 * 62,
        d: 12 + Math.random() ** 2 * 50,
        yaw: Math.random(),
        sp: (Math.random() - 0.5) * 5,
        s: Math.random(),
      });
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      dust(g, m.x + Math.cos(a) * R, m.y + Math.sin(a) * R, 2, 40, 0.8);
      debris(g, m.x + Math.cos(a) * R, m.y + Math.sin(a) * R, 10, 3, 260);
    }
    for (const b of w.b) {
      if (b.dead) continue;
      const dx = Math.max(0, Math.abs(b.x - m.x) - b.w / 2),
        dy = Math.max(0, Math.abs(b.y - m.y) - b.d / 2),
        d = Math.hypot(dx, dy);
      if (d > R * 0.95) continue;
      if (b.prop === 0 && b.h > 58 && !b.ruin && b.hp < 1e7 && d > R * 0.5) {
        g.hv = [b.x - m.x, b.y - m.y];
        b.hp = 0;
        damageBuilding(g, b, 1);
      } else {
        b.dead = true;
        b.sink = 1;
        b.prop = 7;
      }
    }
    w.tanks = w.tanks.filter((k) => Math.hypot(k.x - m.x, k.y - m.y) > R + 34);
    w.debris = w.debris.filter((k) => Math.hypot(k.x - m.x, k.y - m.y) > R);
    w.vents = w.vents.filter((k) => Math.hypot(k.x - m.x, k.y - m.y) > R);
    w.navDirty = true;
    g.fires = g.fires.filter((f) => Math.hypot(f[0] - m.x, f[1] - m.y) > R);
    for (const f of g.folk) if (Math.hypot(f.x - m.x, f.y - m.y) < R) f.gone = true;
    for (const u of g.u)
      if (
        u !== p &&
        u !== g.boss &&
        !u.dead &&
        u.kind !== "drone" &&
        Math.hypot(u.x - m.x, u.y - m.y) < R
      ) {
        explosion(g, u.x, u.y, 20, 40);
        u.dead = true;
        g.kills++;
      }
    if (!p.dead && !g.hop && Math.hypot(p.x - m.x, p.y - m.y) < R + 4) {
      g.cause = "ハクゲイの顎";
      this.burnt = g.t + 1.4;
      damageUnit(g, p, 640, 300, m.x, m.y, null);
      const a = Math.atan2(p.y - m.y, p.x - m.x);
      this.hop(...this.nearSafe(m.x + Math.cos(a) * 260, m.y + Math.sin(a) * 260));
    }
    if (fed.length) {
      m.fed = true;
      m.stuck = 3.1;
      g.once("fed", () => {
        g.cut();
        g.say(T, "噛んだ! 口の中で割れてる。今のうちに、喉を。");
      });
      g.wait(0.22, () => {
        explosion(g, m.x, m.y, 40, 110, "tank");
        g.stop = 0.07;
        for (let i = 0; i < 6; i++)
          g.late.push([
            0.15 + i * 0.3,
            m.x + (Math.random() - 0.5) * 160,
            m.y + (Math.random() - 0.5) * 160,
            44,
          ]);
        if (g.boss) damageUnit(g, g.boss, 3300, 0, m.x, m.y, null);
      });
    }
  }
  // ---- 背: 道を割って浮く
  private strip(a: number, b: number, h: number): Rect {
    const [v, p] = this.lane(),
      lo = clamp(1200 + Math.min(a, b), 0, 2400),
      hi = clamp(1200 + Math.max(a, b), 0, 2400);
    return v ? { x0: p - h, x1: p + h, y0: lo, y1: hi } : { x0: lo, x1: hi, y0: p - h, y1: p + h };
  }
  private rise(dt: number) {
    const g = this.g,
      w = g.w,
      p = g.p,
      quiet = this.stage === 5,
      H = SIDE,
      o = this.front,
      far = quiet ? 640 : 1200;
    this.over = false;
    this.front += dt * (quiet ? 520 : 1650);
    const a = Math.max(-1200, o),
      b = Math.min(1200, this.front);
    this.c = this.dir * ((quiet ? -HALF + 675 : 0) + Math.min(0, this.front - 1330) * 0.4);
    g.shake = quiet ? 2.5 : 13;
    if (b > a)
      this.breach(this.strip(this.dir * a, this.dir * b, H), itemAt(this.cut, this.k), quiet);
    if (quiet && b > 340 && !p.dead && !g.hop && this.inHead(p)) {
      let to: [number, number] = [1200, 2270];
      for (const [offset, q] of [
        [150, 240],
        [150, -240],
        [60, 300],
        [60, -300],
        [-60, 360],
        [-60, -360],
      ] as const) {
        const [x, y] = this.along(this.dir * offset, q);
        if (g.w.free(x, y, 24)) {
          to = [x, y];
          break;
        }
      }
      this.hop(...to);
    }
    if (quiet && b > 340)
      this.breach(this.strip(this.dir * Math.max(a, 300), this.dir * b, 380), false, true);
    const s = this.strip(this.dir * -1200, this.dir * Math.min(far, this.front - 130), H + 5);
    w.decks = w.decks.filter((d) => !d.own);
    if (this.front > -1000) {
      this.deck = { ...s, own: true };
      w.decks.push(this.deck);
    }
    if (this.front > 1330) {
      this.cut[this.k] = true;
      const [v, q] = this.lane();
      w.lost.add((v ? "x" : "y") + q);
      g.refar = true;
      w.navDirty = true;
      w.holes++;
      this.z = 0;
      if (quiet) {
        this.go("still");
        return;
      }
      this.surface();
      this.go("up");
      g.once("back", () => {
        g.cut();
        g.mid(1);
      });
    }
  }
  private inHead(p: { x: number; y: number }) {
    const [o, q] = this.local(p.x, p.y);
    return o * this.dir > 270 && Math.abs(q) < 400;
  }
  private surface() {
    const g = this.g,
      V = this.lane()[0];
    this.jt = 2.5;
    this.rt = 8;
    this.roll = 0;
    if (!this.parts.length)
      this.parts = POST.map(([o, q, gl], i) => ({
        u: spawnEnemy(g, gl ? "gill" : "wturret", 0, 0, { awake: true, t: 1.2 + i * 0.3 }),
        o,
        q,
        gill: gl,
        ph: i * 0.9,
        open: 0,
      }));
    for (const s of this.parts) {
      if (!s.u.dead) s.u.drop = 0;
      [s.u.x, s.u.y] = this.along(s.o, s.q);
    }
    this.ribs = TOP.map(([o, q, l, w, h, k], i) => {
      const b: Building = {
        x: 0,
        y: 0,
        w: V ? w : l,
        d: V ? l : w,
        h,
        hp: 1e9,
        max: 1e9,
        ruin: false,
        seed: 0.1 * i,
        tone: 0.5,
        sink: 0,
        dead: false,
        prop: 8,
      };
      g.w.b.push(b);
      [b.x, b.y] = this.along(o, q);
      return { b, o, q, k, l, w };
    });
    // 肋骨の区画は、両脇の床が抜けている
    for (const e of [-1, 1]) {
      const [x0, y0] = this.along(BAY[0], e * BAY[2]),
        [x1, y1] = this.along(BAY[1], e * BAY[3]);
      g.w.cutDeck({
        x0: Math.min(x0, x1),
        x1: Math.max(x0, x1),
        y0: Math.min(y0, y1),
        y1: Math.max(y0, y1),
      });
    }
    g.shake = 16;
    if (g.flags.includes("spare") && !this.owl) {
      this.owl = true;
      g.wait(9, () => {
        if (this.st !== "up") return;
        g.say("ミミズク", "一門もらう。……礼はいらん。");
        g.wait(1.6, () => {
          const q = this.parts.find((s) => !s.u.dead && !s.gill);
          if (q) {
            damageUnit(g, q.u, 1e5, 0, q.u.x, q.u.y, null);
            g.snd.play("snipe", 0.8);
          }
        });
      });
    }
  }
  private back(dt: number) {
    const g = this.g,
      p = g.p,
      left = this.parts.filter((s) => !s.u.dead).length,
      guns = this.parts.filter((s) => !s.u.dead && !s.gill).length,
      gl = left - guns,
      V = this.lane()[0],
      on = this.onBack(p) && !g.fall,
      LONG = 64;
    g.shake = Math.max(g.shake, 0.5);
    if (this.t > 1.4 && this.t % 2.5 < dt) this.bridge();
    // 傾けて、振り落とそうとする
    this.rt -= dt;
    const W = 1.5,
      D = 2.6;
    let r = 0;
    if (this.rt < W && this.rt + dt >= W) {
      const [, q] = this.local(p.x, p.y);
      this.rs = q > 0 ? 1 : -1;
      g.snd.play("hydro", 1);
      g.snd.play("alert", 0.6);
      g.tip = "roll";
    }
    if (this.rt < 0) {
      r = Math.sin(clamp(-this.rt / D, 0, 1) * Math.PI) ** 0.6;
      if (on && !g.hop && p.dashT <= 0) {
        const a = 250 * r * this.rs * dt;
        const x = p.x + (V ? a : 0),
          y = p.y + (V ? 0 : a);
        const b = g.w.at(x, y, 10);
        if (!b || b.prop !== 8) {
          p.x = x;
          p.y = y;
        }
        g.w.push(p, () => {});
      }
      if (-this.rt > D) this.rt = 3.6 + guns * 1.4 + Math.random() * 2;
    }
    this.roll = r * this.rs * 0.15;
    for (const s of this.parts) {
      if (!s.gill) continue;
      const c = (this.t + s.ph) % 5.6,
        o = c < 3.8 ? 1 : 0;
      s.open += (o - s.open) * Math.min(1, dt * 9);
      s.u.st = s.open > 0.5 ? 1 : 0;
      if (!s.u.dead && s.open > 0.5 && Math.random() < dt * 16)
        particle(g, 7, s.u.x, s.u.y, 12, {
          vx: 20,
          vy: -8,
          vz: 90,
          len: 12,
          wid: 12,
          grow: 40,
          max: 1.1,
          r: 0.8,
          g: 0.78,
          b: 0.75,
          a: 0.4,
        });
    }
    if (left) g.objText = `背の砲 残り${guns}門 排熱口 残り${gl}つ`;
    if (on && gl)
      g.once("gilltip", () => {
        g.tip = "gill";
      });
    this.jt -= dt;
    if (this.jt < 0 && on && left) {
      this.jt = 2.4;
      const [o, q] = this.local(p.x, p.y),
        v = V ? p.vy : p.vx;
      for (let i = 0; i < 1 + gl; i++) {
        const [x, y] = this.along(
          o + (i ? (Math.random() - 0.5) * 420 : v * 0.5),
          i ? (Math.random() - 0.5) * 300 : q,
        );
        if (g.w.onDeck(x, y)) this.jets.push({ x, y, t: 1.05 + i * 0.12 });
      }
    }
    if (!left) {
      if (!this.rent) {
        const c = (BAY[0] + BAY[1]) / 2,
          [x, y] = this.along(c, 0);
        this.rent = { x, y, o: c };
        g.exit = { x, y };
        g.cut();
        g.say(T, "背骨の継ぎ目が外れた。……肋骨のあいだから、入れる。");
        g.snd.play("gate");
        for (let i = 0; i < 5; i++)
          g.late.push([
            i * 0.2,
            x + (Math.random() - 0.5) * 90,
            y + (Math.random() - 0.5) * 60,
            40,
          ]);
        this.jets = [];
      }
      g.objText = "肋骨のあいだから、中へ入る";
      if (Math.hypot(p.x - this.rent.x, p.y - this.rent.y) < 46 && !g.hop) {
        g.exit = null;
        this.mark(3);
        this.swallow();
      }
      return;
    }
    if (this.t > LONG - 3.2) {
      g.objText = "潜る。街へ跳ぶ";
      g.shake = Math.max(g.shake, 2.5);
      if (this.t - dt <= LONG - 3.2) {
        g.cut();
        g.mid(2);
        g.snd.play("alert");
      }
    }
    if (this.t > LONG) {
      this.dropBack();
      this.jets = [];
      for (const s of this.parts) s.u.drop = 400;
      if (on) this.hop(...this.nearSafe(p.x, p.y));
      g.resupply();
      g.wait(2.2, () => {
        this.k = this.near();
        this.go("warn");
      });
      this.go("end");
      this.pause = true;
    }
  }
  private pause = false;
  private dropBack() {
    const g = this.g;
    g.w.decks = g.w.decks.filter((d) => !d.own);
    this.deck = null;
    g.w.navDirty = true;
    for (const r of this.ribs) r.b.dead = true;
    g.w.b = g.w.b.filter((b) => !(b.prop === 8 && b.dead));
    this.ribs = [];
  }
  /** 道を割って浮く。上にあった物は吹き上がる */
  private breach(r: Rect, again: boolean, quiet: boolean) {
    const g = this.g,
      p = g.p,
      V = this.lane()[0],
      cx = (r.x0 + r.x1) / 2,
      cy = (r.y0 + r.y1) / 2;
    for (const u of g.u)
      if (
        !u.dead &&
        u.kind !== "whale" &&
        u.kind !== "wturret" &&
        u.kind !== "gill" &&
        u.x > r.x0 - 12 &&
        u.x < r.x1 + 12 &&
        u.y > r.y0 &&
        u.y <= r.y1
      ) {
        if (u === p) {
          if (!g.fall && !quiet) {
            g.cause = "ハクゲイの浮上";
            damageUnit(g, p, 520, 300, cx, cy, null);
            g.shake = 16;
          }
        } else if (u.kind !== "drone") {
          explosion(g, u.x, u.y, 20, 40);
          u.dead = true;
          g.kills++;
        }
      }
    const n = again ? 1 : 5;
    for (let i = 0; i < n; i++) {
      const x = r.x0 + Math.random() * (r.x1 - r.x0),
        y = r.y0 + Math.random() * (r.y1 - r.y0);
      dust(g, x, y, 2, 44, 0.8);
      debris(g, x, y, 10, 3, 260);
    }
    if (again) return;
    g.w.cutDeck(r);
    g.w.dropCurb(r);
    for (let k = 0; k < (Math.random() < (quiet ? 0.4 : 0.8) ? 1 : 0); k++) {
      const x = r.x0 + Math.random() * (r.x1 - r.x0),
        y = r.y0 + Math.random() * (r.y1 - r.y0);
      g.w.chunks.push({
        x,
        y,
        z: 0,
        vz: 160 + Math.random() * 420,
        w: 14 + Math.random() ** 2 * 62,
        d: 12 + Math.random() ** 2 * 50,
        yaw: Math.random(),
        sp: (Math.random() - 0.5) * 5,
        s: Math.random(),
      });
    }
    for (const b of g.w.b)
      if (
        !b.dead &&
        b.prop !== 8 &&
        b.x + b.w / 2 > r.x0 &&
        b.x - b.w / 2 < r.x1 &&
        b.y + b.d / 2 > r.y0 &&
        b.y - b.d / 2 < r.y1
      ) {
        if (b.prop === 0 && b.h > 58 && !b.ruin && b.hp < 1e7) {
          g.hv = V ? [b.x - cx, 0] : [0, b.y - cy];
          b.hp = 0;
          damageBuilding(g, b, 1);
        } else {
          b.dead = true;
          b.sink = 1;
          b.prop = 7;
        }
      }
    const w = g.w,
      inn = (k: { x: number; y: number }, m: number) =>
        k.x > r.x0 - m && k.x < r.x1 + m && k.y > r.y0 - m && k.y < r.y1 + m;
    w.tanks = w.tanks.filter((k) => !inn(k, 16));
    w.debris = w.debris.filter((k) => !inn(k, 0));
  }
  private stepJets(dt: number) {
    const g = this.g,
      p = g.p;
    for (const j of this.jets) {
      j.t -= dt;
      if (j.t > 0) continue;
      g.snd.play("ms", volumeAt(g, j.x, j.y));
      flashLight(g, j.x, j.y, 20, 150, 1, 0.6, 0.4, 0.25);
      for (let i = 0; i < 9; i++)
        particle(
          g,
          i % 3 ? 7 : 6,
          j.x + (Math.random() - 0.5) * 26,
          j.y + (Math.random() - 0.5) * 26,
          4,
          {
            vz: 170 + Math.random() * 190,
            vx: (Math.random() - 0.5) * 50,
            vy: (Math.random() - 0.5) * 50,
            len: 15,
            wid: 15,
            grow: 40,
            max: 0.6 + Math.random() * 0.5,
            rot: Math.random() * 6,
            r: 0.85,
            g: i % 3 ? 0.84 : 1,
            b: 0.82,
            a: 0.7,
          },
        );
      if (!p.dead && p.dashT <= 0 && g.t > this.burnt && Math.hypot(p.x - j.x, p.y - j.y) < 46) {
        this.burnt = g.t + 1.6;
        g.tip = "jet";
        g.cause = "ハクゲイの熱風";
        damageUnit(g, p, 260, 90, j.x, j.y, null);
      }
    }
    this.jets = this.jets.filter((j) => j.t > 0);
  }
  // ---- 腹の中: 運ばれている熱を見る
  private swallow() {
    const g = this.g,
      p = g.p;
    this.dropBack();
    this.jets = [];
    for (const s of this.parts) s.u.dead = true;
    this.parts = [];
    this.rent = null;
    g.exit = null;
    this.roll = 0;
    this.town = g.w;
    const w = new World(91, "belly");
    g.enter(w);
    g.u = g.u.filter((u) => u === p);
    g.fall = 0;
    g.hop = null;
    p.x = w.start[0];
    p.y = w.start[1];
    p.z = 260;
    p.vx = p.vy = 0;
    g.safe = [p.x, p.y];
    this.shut = 0;
    this.wave = -1;
    this.waveT = 7;
    this.go("belly");
    g.cut();
    g.tip = "valve";
    g.valves = w.alcove.map(([x, y]) => ({ x, y, p: 0, done: false }));
    spawnNearby(g, "drone", 1000, 1900, 40, { awake: true });
    spawnNearby(g, "drone", 1400, 1860, 40, { awake: true });
    g.snd.play("fell", 0.6);
    g.say(T, "……熱槽だ。ぜんぶ、塔の番号がついてる。");
    g.say(T, "一、二、三。……いちばん多いのは、七。うちの塔だね。");
  }
  private gut(dt: number) {
    const g = this.g,
      p = g.p,
      w = g.w;
    if (p.z > 0) {
      p.z = Math.max(0, p.z - 640 * dt);
      if (!p.z) {
        g.shake = 7;
        g.snd.play("slab", 0.7);
        dust(g, p.x, p.y, 10, 20);
      }
    }
    const left = g.valves.filter((v) => !v.done).length;
    g.shake = Math.max(g.shake, left ? 0.6 : 0.2);
    if (left) {
      g.objText = `熱を送る弁を閉める 残り${left}か所`;
      for (const v of g.valves) {
        if (v.done) continue;
        if (Math.hypot(v.x - p.x, v.y - p.y) < 58) {
          v.p += dt / 2.8;
          if (v.p >= 1) {
            v.done = true;
            this.shut++;
            g.snd.play("clamp", 1.2);
            shockRing(g, v.x, v.y, 80, 0.9, 0.92, 0.95);
            g.shake = 7;
            w.run = 1 - this.shut * 0.3;
            if (this.shut === 1) {
              g.cut();
              g.say(K, "「損耗」って欄だ。……帳簿の。どこの塔も、毎年そう書いてた。");
              g.say(K, "減ったんじゃねえ。ここが、食ってたのか。");
              for (const [k, x, y] of [
                ["drone", 1000, 1300],
                ["drone", 1400, 1240],
                ["walker", 1300, 1420],
              ] as const)
                spawnNearby(g, k, x, y, 40, { awake: true });
            } else if (this.shut === 2) {
              g.cut();
              g.say(T, "五番の箱だけ、空っぽ。……まあ、いいか。先に進もう。");
              for (const [k, x, y] of [
                ["drone", 1000, 800],
                ["drone", 1400, 860],
                ["walker", 1060, 900],
                ["drone", 1200, 700],
              ] as const)
                spawnNearby(g, k, x, y, 40, { awake: true });
            }
          }
        } else v.p = Math.max(0, v.p - dt * 0.4);
      }
      this.waveT -= dt;
      if (this.waveT < 1.6 && this.waveT + dt >= 1.6) {
        g.snd.play("alert", 0.7);
        g.tip = "pulse";
      }
      if (this.waveT < 0) {
        this.waveT = 7.2;
        this.wave = 2330;
        g.snd.play("fell", 0.8);
      }
      if (this.wave > 0) {
        this.wave -= 440 * dt;
        g.shake = Math.max(g.shake, 2.4 * clamp(1 - Math.abs(this.wave - p.y) / 700, 0, 1));
        if (
          !p.dead &&
          Math.abs(p.y - this.wave) < 20 &&
          p.dashT <= 0 &&
          g.t > this.burnt &&
          p.x > 850 &&
          p.x < 1550 &&
          !this.shade(p.x, p.y)
        ) {
          this.burnt = g.t + 1.5;
          g.cause = "ハクゲイの熱波";
          damageUnit(g, p, 420, 160, p.x, p.y + 30, null);
          p.vy -= 240;
        }
        if (this.wave < 240) this.wave = -1;
      }
      if (!g.valves.some((v) => !v.done)) {
        this.wave = -1;
        w.run = 0;
        g.cut();
        g.say(T, "止まった。……中、広いね。椅子が、一つもない。");
        g.exit = { x: 1200, y: 340 };
        g.snd.play("gate");
        for (const u of g.u) if (u !== p) u.stun = 9;
      }
    } else {
      g.objText = "前の裂け目から出る";
      if (g.exit && Math.hypot(g.exit.x - p.x, g.exit.y - p.y) < 56) {
        g.exit = null;
        this.mark(4);
        this.whip();
      }
    }
  }
  /** 熱波をさえぎる物が、すぐ後ろにあるか */
  shade(x: number, y: number) {
    return this.g.w.b.some(
      (b) =>
        !b.dead &&
        b.h > 30 &&
        b.h < 150 &&
        Math.abs(b.x - x) < b.w / 2 + 4 &&
        b.y - b.d / 2 > y - 6 &&
        b.y - b.d / 2 < y + 96,
    );
  }
  // ---- 尾: 建物ごとなぎ払う
  private whip() {
    const g = this.g,
      p = g.p;
    if (this.town) {
      g.enter(this.town);
      this.town = null;
    }
    g.valves = [];
    g.u = g.u.filter((u) => u === p);
    g.fall = 0;
    const [x, y] = this.spot(p.x < 100 ? 1200 : 1200, 1500);
    p.x = x;
    p.y = y;
    p.z = 0;
    p.vx = p.vy = 0;
    g.safe = [x, y];
    g.refar = true;
    dust(g, x, y, 14, 26);
    g.shake = 12;
    g.cut();
    g.say(T, "出た! 尾が来るよ。影の形を見て、横へ。");
    g.boss = spawnEnemy(g, "whale", x, y, {
      awake: true,
      drop: 400,
      name: "ハクゲイの尾",
      hp: 13500,
      max: 13500,
      r: 66,
    });
    this.tail.ph = 0;
    this.tail.t = -1.2;
    this.go("tail");
  }
  private spot(x: number, y: number): [number, number] {
    const g = this.g;
    for (let r = 0; r < 1200; r += 40)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU,
          X = x + Math.cos(a) * r,
          Y = y + Math.sin(a) * r;
        if (X > 200 && Y > 200 && X < 2200 && Y < 2200 && g.w.free(X, Y, 60)) return [X, Y];
      }
    return [1200, 2270];
  }
  private thrash(dt: number) {
    const g = this.g,
      p = g.p,
      q = this.tail,
      b = g.activeBoss;
    q.t += dt;
    g.shake = Math.max(g.shake, 0.8);
    if (g.foes().length < 1 && q.ph === 0 && q.t > 0 && Math.random() < dt * 0.3)
      for (let i = 0; i < 2; i++)
        spawnNearby(
          g,
          "drone",
          p.x + (Math.random() - 0.5) * 500,
          p.y + (Math.random() - 0.5) * 500,
          200,
          {
            awake: true,
          },
        );
    if (b.dead || b.hp <= 0) {
      g.u = g.u.filter((u) => u !== b);
      g.boss = null;
      g.cut();
      g.say(T, "尾が落ちた。……もう、逃げないみたい。");
      for (const u of g.foes()) u.stun = 9;
      this.mark(5);
      g.wait(3.4, () => this.calm());
      this.go("end");
      this.pause = true;
      g.objText = "";
      return;
    }
    if (b.hp < b.max * 0.55)
      g.once("half", () => {
        g.cut();
        g.mid(4);
      });
    if (q.ph === 0) {
      b.drop = 400;
      g.objText = "尾の影から離れる";
      if (q.t > 1.1) {
        let best = 1e9,
          bx = 0,
          by = 0;
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * TAU,
            X = p.x + Math.cos(a) * 520,
            Y = p.y + Math.sin(a) * 520;
          const s =
            (g.w.onDeck(X, Y) ? 260 : 0) +
            (g.w.onDeck(p.x + Math.cos(a) * 440, p.y + Math.sin(a) * 440) ? 80 : 0) +
            Math.random() * 160 +
            (Math.sin(a) < -0.3 ? 120 : 0);
          if (s < best) {
            best = s;
            bx = X;
            by = Y;
          }
        }
        q.x = bx;
        q.y = by;
        q.a = Math.atan2(p.y - by, p.x - bx);
        q.hit = false;
        q.ph = 1;
        q.t = 0;
        g.snd.play("fell", 0.7);
        g.snd.play("quake");
      }
    } else if (q.ph === 1) {
      // 立ち上がり、狙いを決めて、落ちる
      const up = q.twice ? 1.0 : 1.7,
        fix = up - 0.55;
      q.p = 0.1 + 0.92 * ease(clamp(q.t / up, 0, 1));
      if (q.t < fix) {
        const a = Math.atan2(p.y - q.y, p.x - q.x);
        q.a += clamp(angleDelta(q.a, a), -dt * 1.3, dt * 1.3);
      }
      if (q.t > fix && q.t - dt <= fix) g.snd.play("alert", 0.7);
      g.objText = "尾の影から離れる";
      if (q.t > up + 0.32) {
        q.ph = 2;
        q.t = 0;
      }
    } else if (q.ph === 2) {
      q.p = 0.12 + 0.9 * (1 - (q.t / 0.2) ** 2);
      if (q.t >= 0.2) {
        q.p = 0.12;
        q.ph = 3;
        q.t = 0;
        this.slam();
      }
    } else if (q.ph === 3) {
      q.p = 0.12 + 0.015 * Math.sin(q.t * 30) * Math.exp(-q.t * 5);
      const c = Math.cos(q.a),
        s = Math.sin(q.a),
        hold = q.twice ? 3.6 : 3.4;
      b.x = q.x + c * 440;
      b.y = q.y + s * 440;
      b.drop = 0;
      g.objText = "食い込んだ尾を斬る";
      const skip = b.hp < b.max * 0.55 && !q.twice;
      if (q.t > (skip ? 0.9 : hold)) {
        b.drop = 400;
        q.twice = skip;
        q.ph = skip ? 0 : 4;
        q.t = skip ? 0.5 : 0;
      }
    } else {
      q.p = 0.12 - 0.8 * ease(clamp(q.t / 1.1, 0, 1));
      b.drop = 400;
      if (q.t > 1.1) {
        q.ph = 0;
        q.t = 0;
      }
    }
  }
  /** 尾が落ちる範囲か。fが柄の向き */
  private under(x: number, y: number, m = 0) {
    const q = this.tail,
      c = Math.cos(q.a),
      s = Math.sin(q.a),
      dx = x - q.x,
      dy = y - q.y,
      f = dx * c + dy * s,
      w = -dx * s + dy * c;
    return (
      (f > 60 && f < 470 && Math.abs(w) < 58 + m) ||
      (f > 400 - m &&
        f < 690 + m &&
        Math.abs(w) < 392 + m &&
        Math.abs(w) < 392 * (1 - ((f - 470) / 300) ** 2 * 0.3) + m)
    );
  }
  private slam() {
    const g = this.g,
      p = g.p,
      q = this.tail,
      c = Math.cos(q.a),
      s = Math.sin(q.a);
    g.shake = 16;
    g.snd.play("fell");
    g.snd.play("big");
    g.snd.play("slab", 1.3);
    g.stop = 0.06;
    const at = (f: number, w: number): [number, number] => [
      q.x + c * f - s * w,
      q.y + s * f + c * w,
    ];
    for (let i = 0; i < 46; i++) {
      const [x, y] = at(420 + Math.random() * 270, (Math.random() - 0.5) * 800),
        a = Math.random() * TAU;
      particle(g, 7, x, y, 4, {
        vx: Math.cos(a) * 220,
        vy: Math.sin(a) * 220,
        vz: 40,
        drag: 2.4,
        len: 26,
        wid: 26,
        grow: 60,
        max: 1 + Math.random(),
        rot: a,
        r: 0.8,
        g: 0.81,
        b: 0.83,
        a: 0.6,
      });
      if (i % 4 === 0) debris(g, x, y, 10, 4, 240);
    }
    if (!p.dead && !g.hop && p.dashT <= 0 && this.under(p.x, p.y, 2)) {
      g.cause = "ハクゲイの尾";
      damageUnit(g, p, 1250, 900, q.x, q.y, null);
      const [fx, fy] = [p.x - q.x, p.y - q.y],
        w = -fx * s + fy * c,
        k = Math.sign(w) || 1;
      p.vx = -s * k * 640;
      p.vy = c * k * 640;
      p.dashT = 0.2;
    }
    for (const u of g.foes())
      if (u.kind !== "drone" && this.under(u.x, u.y)) damageUnit(g, u, 2000, 0, q.x, q.y, null);
    for (const b of g.w.b)
      if (!b.dead && b.prop !== 8 && b.prop !== 9 && b.hp < 1e7 && this.under(b.x, b.y, 20)) {
        if (b.prop) g.crush(b);
        else {
          b.dead = true;
          g.w.navDirty = true;
          for (let i = 0; i < 6; i++)
            dust(
              g,
              b.x + (Math.random() - 0.5) * b.w,
              b.y + (Math.random() - 0.5) * b.d,
              1,
              34,
              0.7,
            );
          for (const o of g.w.b)
            if (o.prop === 9 && Math.abs(o.x - b.x) < b.w / 2 && Math.abs(o.y - b.y) < b.d / 2)
              o.dead = true;
        }
      }
    for (const k of g.w.tanks) if (this.under(k.x, k.y)) hitTank(k, 99);
  }
  // ---- 静かに浮いて、待っている
  private calm() {
    const g = this.g;
    if (this.town) {
      g.enter(this.town);
      this.town = null;
      const [x, y] = this.spot(1200, 1500);
      g.p.x = x;
      g.p.y = y;
    }
    this.pause = false;
    this.stage = 5;
    g.u = g.u.filter((u) => u === g.p);
    g.boss = null;
    let closest = Infinity;
    for (const [i, cut] of this.cut.entries()) {
      if (!cut) continue;
      const gap = this.gap(i);
      if (gap < closest) {
        closest = gap;
        this.k = i;
      }
    }
    if (closest === Infinity) this.k = this.near();
    this.dir = 1;
    this.front = -1320;
    g.snd.play("quake", 0.6);
    this.go("rise");
  }
  private gap(i: number) {
    const [v, q] = itemAt(LANES, i),
      p = this.g.p;
    return Math.abs((v ? p.x : p.y) - q);
  }
  private rest(dt: number) {
    const g = this.g,
      p = g.p;
    this.c = (-HALF + 675) * this.dir;
    if (this.t < dt * 1.5) {
      g.cut();
      g.say(T, "……撃ってこない。待ってるみたい。");
      this.tx = this.along(this.dir * 470, 0);
      g.exit = { x: this.tx[0], y: this.tx[1] };
    }
    g.objText = "頭のほうへ歩く";
    if (this.t > 1.4 && this.t % 2.5 < dt) this.bridge();
    const d = Math.hypot(p.x - this.tx[0], p.y - this.tx[1]);
    if (d < 330)
      g.once("sig", () => {
        g.cut();
        g.say(T, "塔長の記録に、短い信号が一つあった。止め方、って。");
        g.say(T, "送る相手は、これだったんだ。三十年、誰も送ってない。");
      });
    if (d < 62 && !g.hop) {
      const I = g.inp,
        held = I.r || I.l || I.b || I.dash || I.hold.dash || I.hold.r || I.hold.l || I.hold.b;
      g.objText = "攻撃かブーストを押し続けて、「休め」と送る";
      if (!held) {
        this.send = Math.max(0, this.send - dt * 0.3);
        return;
      }
      p.vx *= 0.8;
      p.vy *= 0.8;
      if (((this.send * 4) | 0) !== (((this.send + dt / 3.4) * 4) | 0)) g.snd.play("measure", 0.5);
      this.send += dt / 3.4;
      if (this.send >= 1) {
        g.exit = null;
        g.cut();
        g.say(T, "……届いた。灯りが、尾のほうから消えていく。");
        g.snd.play("gate");
        this.pause = false;
        this.go("end");
        g.wait(5.6, () => {
          if (this.onBack(p)) this.hop(...this.nearSafe(...this.along(this.dir * 200, 320)));
        });
      }
    } else this.send = Math.max(0, this.send - dt * 0.5);
  }
  private sink(dt: number) {
    // 尾から順に灯が消え、沈む
    const g = this.g;
    if (this.pause) return;
    this.out = Math.min(1, this.t / 6.4);
    g.objText = "";
    if (Math.floor(this.t * 2.4) !== Math.floor((this.t - dt) * 2.4) && this.t < 6.6)
      g.snd.play("clamp", 0.5);
    if (this.t > 7.4) {
      if (this.deck) this.dropBack();
      if (this.t - dt <= 7.4) g.snd.play("quake", 0.7);
      this.z = -((this.t - 7.4) ** 2) * 60;
      g.shake = Math.max(g.shake, 1.4);
    }
    if (this.t > 12.6) {
      Hunt.from = 1;
      g.end(true, "ハクゲイは、三十年ぶりに休んだ");
    }
  }
  /** 寄り引き・傾き・縦のずれ・見る場所 */
  cam(): { z: number; tl: number; ly: number; at?: [number, number] } {
    const s = this.st;
    if (s === "under") return { z: 0.6, tl: 0.42, ly: -230 };
    if (s === "seek") return { z: 0.8, tl: 0.6, ly: 0 };
    if (s === "snap") return { z: 0.78, tl: 0.5, ly: 0 };
    if (s === "warn" || s === "rise") return { z: this.stage === 5 ? 0.62 : 0.74, tl: 0.62, ly: 0 };
    if (s === "up") return { z: 0.86, tl: 0.62, ly: 0 };
    if (s === "belly") return { z: 0.92, tl: 0.42, ly: -30 };
    if (s === "tail") return { z: 0.7, tl: 0.5, ly: 0 };
    if (s === "still") return { z: 0.66, tl: 0.55, ly: 0 };
    if (this.pause) return { z: 0.74, tl: 0.6, ly: 0 };
    const k = clamp(this.t / 6.4, 0, 1);
    return { z: 0.52, tl: 0.6, ly: 0, at: this.along(this.dir * (-1000 + k * 1700), 0) };
  }
  mood(): [number, number, number, number, number] | null {
    return this.st === "belly" ? [0.64, 0.56, 0.52, 0, 0] : null;
  }
  boss() {
    return (
      this.n > 0 &&
      this.st !== "still" &&
      !(this.st === "end" && !this.pause) &&
      !(this.st === "rise" && this.stage === 5)
    );
  }
  /** 噛まれた縁。割れて傾いた床板が、ぐるりと残る */
  private rim(r: Renderer) {
    for (const h of this.hole) {
      if (!r.vis(h.x, h.y, HIT + 60)) continue;
      for (let i = 0; i < 30; i++) {
        const q = ((i + 0.5) / 30) * TAU,
          u = Math.abs(Math.sin(i * 12.9 + h.x) * 43758) % 1,
          v = Math.abs(Math.sin(i * 78.2 + h.y) * 9973) % 1,
          d = HIT * (0.93 + v * 0.16),
          x = h.x + Math.cos(q) * d,
          y = h.y + Math.sin(q) * d;
        r.addBox(
          x,
          y,
          -30 + u * 8,
          44 + u * 30,
          30 + v * 26,
          27 + v * 12,
          q + (u - 0.5) * 0.9,
          0.12,
          0.33 + u * 0.12,
          0.335 + u * 0.12,
          0.35 + u * 0.12,
          3,
          0,
          u,
          -6 - v * 8,
        );
        if (i % 3 === 0)
          r.addBox(
            x - Math.cos(q) * 26,
            y - Math.sin(q) * 26,
            -8,
            46 + v * 30,
            2.4,
            2.4,
            q + (v - 0.5),
            0,
            0.22,
            0.17,
            0.14,
            3,
          );
      }
    }
  }
  draw(r: Renderer) {
    const g = this.g,
      t = g.t,
      [V] = this.lane(),
      a = V ? (this.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : this.dir > 0 ? 0 : Math.PI,
      S = this.st;
    if (S === "belly") {
      this.drawGut(r);
      return;
    }
    this.rim(r);
    if (S === "under") {
      body(
        r,
        1200 + Math.sin(t * 0.3) * 30,
        1200 + this.c,
        Math.PI / 2,
        (f) => this.z + Math.sin(f * 0.0019 - t * 1.3) * 60,
        t,
        0,
      );
      return;
    }
    if (S === "seek" || S === "snap") {
      const m = this.maw;
      bite(r, m.x, m.y, m.z, m.a, m.gape, g.boss ? g.boss.flash * 0.5 : 0, !this.jaw, t);
      if (S === "seek") {
        const L = this.bites ? 2.5 : 4,
          k = clamp(this.t / L, 0, 1),
          lock = this.t > L,
          b = lock ? 0.6 + 0.4 * Math.sin(t * 26) : 0.35 + 0.3 * k;
        for (let i = 0; i < 40; i++) {
          const q = (i / 40) * TAU;
          r.addSpr(
            5,
            m.x + Math.cos(q) * HIT,
            m.y + Math.sin(q) * HIT,
            2,
            13,
            lock ? 3.6 : 1.8,
            q + 1.571,
            1,
            lock ? 0.12 : 0.55,
            lock ? 0.06 : 0.25,
            b,
          );
        }
        if (lock)
          for (let i = 0; i < 40; i++) {
            const q = (i / 40) * TAU,
              u = HIT * (1.75 - 0.75 * clamp((this.t - L) / 1.25, 0, 1));
            r.addSpr(
              5,
              m.x + Math.cos(q) * u,
              m.y + Math.sin(q) * u,
              2,
              u * 0.08,
              4,
              q + 1.571,
              1,
              0.9,
              0.8,
              0.85,
            );
          }
        r.addLight(m.x, m.y, 8, 260, 0.75 * b, 0.2 * b, 0.06 * b);
        for (let i = 0; i < 9; i++) {
          const q = i * 2.4 + m.x * 0.01,
            u = 30 + ((i * 37) % 110);
          r.addSpr(
            5,
            m.x + Math.cos(q) * u,
            m.y + Math.sin(q) * u,
            1.5,
            16 + i * 2,
            1.4 + k * 1.6,
            q * 3,
            1,
            0.5,
            0.2,
            0.5 * k,
          );
        }
      }
      return;
    }
    if (S === "warn") {
      const k = 0.5 + 0.5 * Math.sin(t * 14);
      for (const q of [-SIDE, SIDE])
        for (let i = -6; i <= 6; i++) {
          const [x, y] = this.along(i * 200, q);
          r.addSpr(5, x, y, 3, 104, 3.4, V ? 1.571 : 0, 1, 0.16, 0.08, 0.5 + 0.5 * k);
          if (i % 2) r.addLight(x, y, 8, 120, 0.6 * k, 0.08 * k, 0.04 * k);
        }
      for (let i = 0; i < 9; i++) {
        const o = (((i / 9 + t * 0.7) % 1) - 0.5) * 2400 * this.dir,
          [x, y] = this.along(o, 0);
        r.addSpr(2, x, y, 3, 60, 14, a, 1, 0.2, 0.1, 0.6);
      }
      return;
    }
    if (S === "tail" || (S === "end" && this.pause && this.stage === 5)) {
      const q = this.tail;
      if (S === "tail" && q.ph >= 1) {
        fluke(
          r,
          q.x,
          q.y,
          -46,
          q.a,
          q.p,
          q.ph === 1 ? 60 : q.ph === 2 ? -130 : 0,
          false,
          g.boss ? g.boss.flash * 0.16 : 0,
        );
        if (q.ph === 1 || q.ph === 2) this.outline(r, q.t, t);
      } else if (S === "end")
        fluke(r, q.x, q.y, -46 - this.t * this.t * 60, q.a, -this.t * 0.16, 0, true);
      return;
    }
    if (this.pause) return;
    const [cx, cy] = this.along(this.c, 0);
    const z = (f: number) =>
      S === "rise"
        ? -620 * (1 - clamp((this.front + 1500 - (HALF - f) * 0.32) / 700, 0, 1))
        : S === "end"
          ? this.z * (1 - (f / HALF) * 0.3)
          : 0;
    body(r, cx, cy, a, z, t, this.out, true, this.roll * (V ? 1 : -1));
    if (S === "rise") return;
    const tilt = (x: number, y: number) => {
      const [, q] = this.local(x, y);
      return q * -this.roll;
    };
    for (const q of this.ribs) block(r, q.b.x, q.b.y, a, q.k, q.l, q.w, q.b.h, t);
    for (const s of this.parts) {
      const u = s.u;
      if (s.gill) gill(r, u.x, u.y, a, s.open, t + s.ph, u.flash * 0.6, u.dead);
      else {
        gun(r, u.x, u.y, a, u.aim, u.rec[0], u.flash * 0.7, u.dead);
        if (u.dead && Math.random() < 0.1)
          particle(g, 7, u.x, u.y, 10, {
            vz: 40,
            vx: 14,
            len: 9,
            wid: 9,
            grow: 20,
            max: 1.2,
            r: 0.12,
            g: 0.12,
            b: 0.13,
            a: 0.5,
          });
      }
    }
    if (this.rt < 1.5 && S === "up") {
      const k = this.rt > 0 ? 0.5 + 0.5 * Math.sin(t * 18) : 1,
        [po] = this.local(g.p.x, g.p.y);
      for (let i = -6; i <= 6; i++) {
        const [x, y] = this.along(po + i * 60, this.rs * (SIDE - 14));
        r.addSpr(5, x, y, 4 + tilt(x, y), 26, 3.4, a, 1, 0.16, 0.08, k);
        const [xs, ys] = this.along(po + i * 60, -this.rs * (SIDE - 18));
        r.addSpr(5, xs, ys, 4 + tilt(xs, ys), 26, 6, a, 0.92, 0.95, 1, 0.55 + 0.4 * k);
        const [x2, y2] = this.along(po + i * 60, this.rs * (40 + ((t * 1.6 + i * 0.37) % 1) * 130));
        r.addSpr(5, x2, y2, 4 + tilt(x2, y2), 9, 1.6, a + 1.571, 1, 0.4, 0.2, 0.7);
      }
    }
    if (this.rent) {
      const q = this.rent,
        k = 1 + 0.15 * Math.sin(t * 5);
      for (let i = 0; i < 32; i++) {
        const u = (i / 32) * TAU;
        r.addSpr(
          5,
          q.x + Math.cos(u) * 58,
          q.y + Math.sin(u) * 58,
          4,
          8,
          3,
          u + 1.571,
          1,
          0.6,
          0.25,
          0.9,
        );
      }
      r.addLight(q.x, q.y, 20, 240, 0.9 * k, 0.36 * k, 0.12 * k);
    }
    for (const j of this.jets) {
      const k = 1 - j.t / 1.05,
        h = 3 + tilt(j.x, j.y);
      r.addSpr(3, j.x, j.y, h, 46, 46, 0, 1, 0.12, 0.06, 1);
      r.addSpr(3, j.x, j.y, h + 0.5, 41, 41, 0, 1, 1, 1, 0.9);
      r.addSpr(1, j.x, j.y, h + 1, 46 * Math.max(0, k), 46 * Math.max(0, k), 0, 1, 0.4, 0.16, 0.7);
      r.addLight(j.x, j.y, 6, 80, 0.6 * k, 0.2 * k, 0.08 * k);
    }
    if (S === "still") {
      const [x, y] = this.tx,
        k = this.send;
      r.addLight(x, y, 14, 150, 0.5 + k * 0.5, 0.4 + k * 0.4, 0.28 + k * 0.3);
      for (let i = 0; i < 40; i++) {
        const q = (i / 40) * TAU - 1.571;
        r.addSpr(
          5,
          x + Math.cos(q) * 62,
          y + Math.sin(q) * 62,
          3,
          5,
          i / 40 < k ? 3.2 : 1.4,
          q + 1.571,
          0.9,
          0.94,
          1,
          i / 40 < k ? 1 : 0.4,
        );
      }
      if (k > 0)
        for (let i = 0; i < 3; i++) {
          const u = (t * 0.5 + i / 3) % 1;
          r.addSpr(3, x, y, 4, 60 + u * 420, 60 + u * 420, 0, 0.9, 0.94, 1, 0.5 * (1 - u));
        }
    }
  }
  /** 落ちる場所を、床の線で示す */
  private outline(r: Renderer, qt: number, t: number) {
    const q = this.tail,
      c = Math.cos(q.a),
      s = Math.sin(q.a),
      hot = q.ph === 2 || qt > (q.twice ? 0.45 : 1.15),
      k = hot ? 0.65 + 0.35 * Math.sin(t * 30) : 0.5,
      P: [number, number][] = [
        [200, 58],
        [420, 58],
        [430, 150],
        [450, 300],
        [520, 388],
        [600, 380],
        [660, 250],
        [690, 90],
      ];
    const L = [...P, ...P.toReversed().map(([f, w]) => [f, -w] as [number, number])];
    for (let i = 0; i < L.length - 1; i++) {
      const [f0, w0] = itemAt(L, i),
        [f1, w1] = itemAt(L, i + 1),
        fx = (f0 + f1) / 2,
        w = (w0 + w1) / 2;
      r.addSpr(
        5,
        q.x + c * fx - s * w,
        q.y + s * fx + c * w,
        2,
        Math.hypot(f1 - f0, w1 - w0) / 2,
        hot ? 3.6 : 2,
        q.a + Math.atan2(w1 - w0, f1 - f0),
        1,
        0.16,
        0.08,
        k,
      );
    }
    for (const w of [-220, 0, 220])
      r.addLight(q.x + c * 560 - s * w, q.y + s * 560 + c * w, 8, 170, 0.5 * k, 0.08 * k, 0.04 * k);
  }
  private drawGut(r: Renderer) {
    const g = this.g,
      t = g.t,
      y = this.wave,
      warn = this.waveT < 1.6 && this.waveT > 0;
    if (warn) {
      const k = 0.5 + 0.5 * Math.sin(t * 22);
      for (let i = -4; i <= 4; i++) {
        r.addSpr(5, 1200 + i * 75, g.p.y + 190, 3, 36, 3, 0, 1, 0.16, 0.08, 0.4 + 0.6 * k);
      }
      r.addLight(1200, g.p.y + 260, 30, 420, 0.9 * k, 0.2 * k, 0.06 * k);
    }
    if (y > 0)
      for (let i = 0; i < 24; i++) {
        const x = 874 + i * 28.5,
          sh = this.shade(x, y);
        if (sh) continue;
        const h = 20 + Math.random() * 20;
        r.addSpr(
          6,
          x,
          y + Math.random() * 20,
          h,
          46,
          46,
          i + t * 3,
          0.18 + Math.random() * 0.2,
          1,
          0.5,
          1,
          (i * 0.137 + ((t * 5) | 0) * 0.31) % 1,
        );
        r.addSpr(6, x, y + 40, h * 0.6, 40, 40, i, 0.5, 0.9, 0.7, 0.8, (i * 0.21) % 1);
        if (i % 3 === 0) r.addLight(x, y, 30, 190, 1.3, 0.46, 0.14);
      }
  }
}
