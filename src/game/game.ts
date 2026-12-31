import { fullAmmo, spec, type Loadout, type Spec } from "../content/equipment";
import { CALM, type Mission } from "../content/missions";
import { itemAt } from "../core/collections";
import { clamp, TAU, type Cut } from "../core/geometry";
import { lang, tr } from "../i18n/i18n";
import type { Sound } from "../platform/audio";
import type { Input } from "../platform/input";
import type { Renderer } from "../render/gl";
import { OY, type Rect } from "../world/shaftmap";
import { rng, World, type Building, type Rng } from "../world/world";
import { updateEnemy } from "./ai/enemies";
import { aceControl } from "./ai/pilot";
import { rules, type Rain } from "./ai/roles";
import { mate } from "./ai/squads";
import { updateCollapses } from "./combat/collapse";
import { playerControl } from "./combat/control";
import { areaDamage, damageUnit } from "./combat/damage";
import { updateMech, updateTraits } from "./combat/mech";
import { updateProjectiles } from "./combat/projectiles";
import { dust, explosion, particle, sparks, volumeAt } from "./effects";
import type { Flash, Folk, Part, Result, Shot, Unit } from "./entities";
import { updateCivilians } from "./missions/civilians";
import { updateMachinery, updatePillars } from "./missions/hazards";
import type { Hunt } from "./missions/hunt";
import { descend } from "./missions/landing";
import { advanceMission } from "./missions/objectives";
import { setupMission } from "./missions/setup";
import type { SpecialMission } from "./missions/special";
import { createUnit, equipUnit } from "./units";

export type BattleView = Pick<Renderer, "w" | "h" | "toScreen" | "toWorld">;

export class Game {
  /** 遊び方の違う任務の進行 */ alt: SpecialMission | null = null;
  /** 新しい戦い方の任務か */ nu = false;
  lit = 0;
  mateT = 0;
  rain: Rain[] = [];
  juked = false;
  jukeT = 0;
  dashAgo = 9;
  kicks = 0;
  jukes = 0;
  /** 戦いの熱。曲と灯がこれを見る */ heat = 0;
  src = "";
  focus: { u: Unit | null; n: number; t: number } = { u: null, n: 0, t: 0 };
  edge2 = 0;
  still = 0;
  mercy: Unit | null = null;
  mercyT = 0;
  wasDash = false;
  entry = 0;
  folk: Folk[] = [];
  fires: [number, number][] = [];
  fallB: (Building & Required<Pick<Building, "top">>)[] = [];
  pit: { r: Rect; t: number }[] = [];
  hv: [number, number] = [0, -1];
  last5 = 0;
  sum = 0;
  w: World;
  p: Unit;
  u: Unit[] = [];
  shots: Shot[] = [];
  parts: Part[] = [];
  fl: Flash[] = [];
  t = 0;
  R: Rng;
  spec: Spec;
  target: Unit | null = null;
  mouseAim: [number, number] = [0, 0];
  hits: { a: number; t: number; d: number; n: string }[] = [];
  tip = "";
  shake = 0;
  hurtV = 0;
  stop = 0;
  ended = 0;
  result: Result | null = null;
  spentAmmo = 0;
  taken = 0;
  kills = 0;
  radio: { who: string; text: string; t: number; max: number; calm: boolean; w: number }[] = [];
  /** この出撃で聞いた無線 */ log: [string, string][] = [];
  /** 敵が離れてからの秒数 */ lull = 9;
  /** 近くで起きている敵の数 */ close = 0;
  objText = "";
  timer = -1;
  core: Unit | null = null;
  boss: Unit | null = null;
  spots: { x: number; y: number; done: boolean; p: number }[] = [];
  exit: { x: number; y: number } | null = null;
  fP!: Int16Array;
  fC!: Int16Array;
  cuts: Cut[] = [];
  marks: { x: number; y: number; t: number; s: number }[] = [];
  cols: { b: Building; t: number }[] = [];
  slabs: { x: number; y: number; w: number; z: number; vz: number; s: number; r: Rect }[] = [];
  cine = 0;
  placeT = 5;
  gy = 0;
  chase = 0;
  mach = 0;
  machT = 0;
  gate = 0;
  later: { t: number; f: () => void }[] = [];
  safe: [number, number] = [0, 0];
  fall = 0;
  ft = 0;
  ph = 0;
  waveT = 0;
  said = new Set<string>();
  lost = 0;
  route: [number, number][] = [];
  stepT = 0;
  autoFire = true;
  calm = false;
  /** 閉める弁 */ valves: { x: number; y: number; p: number; done: boolean }[] = [];
  /** 街灯。記録を取り戻すごとに点く */ posts: { x: number; y: number; on: number }[] = [];
  still2: { x: number; y: number; a: number; h: number; sit: boolean }[] = [];
  marksT: { x: number; y: number; r: number; l: [string, string] }[] = [];
  dark = 0;
  cell: Building | null = null;
  hatsu = 0;
  // ---- 大竪坑: 橋、九層街の端、建設機の床、座者台、地下門
  /** 昇降機。階を上がりながら戦い、最後の区間だけは何も来ない */
  lv = 0;
  /** 屋内の仕掛け。帯は敵も運び、押し型は敵も潰す */
  pressed = 0;
  /** ミミズクの排熱。張りつかれると輪で予告してから噴く。離れるか、回避で抜ける */
  flare: { t: number } | null = null;
  hug = 0;
  lead = 0;
  seenW: [number, number, number] = [0, 0, 0];
  used = { move: 0, dash: 0, hold: 0, w: [0, 0, 0] satisfies [number, number, number] };
  /** 損傷を軽くする設定 */ easy = false;
  supT = 0;
  /** 膝から崩れて、動かなくなった機械 */ husks: { u: Unit; t: number; a: number }[] = [];
  /** くすぶり続ける跡 */ smol: { x: number; y: number; t: number; s: number }[] = [];
  pend: [number, number, number, number, number, number, number][] = [];
  down: { u: Unit; z: number; v: number }[] = [];
  calmT = 0;
  killer = "";
  cause = "";
  late: [delay: number, x: number, y: number, size: number][] = [];
  /** 最終任務の進行 */ wh: Hunt | null = null;
  jets: number[] = [];
  refar = false;
  burnt = 0;
  hop: { t: number; x0: number; y0: number; x: number; y: number } | null = null;
  vz = 1;

  constructor(
    public m: Mission,
    public lo: Loadout,
    public snd: Sound,
    public inp: Pick<
      Input,
      | "bind"
      | "touch"
      | "pad"
      | "read"
      | "rumble"
      | "buf"
      | "hold"
      | "mx"
      | "my"
      | "rx"
      | "ry"
      | "mouse"
      | "stick"
      | "pressDash"
      | "pressRepair"
      | "r"
      | "l"
      | "b"
      | "dash"
    >,
    public flags: string[] = [],
    public cond: string[] = [],
    public paint: [[number, number, number], [number, number, number]] = [
      [0.96, 0.97, 1],
      [0.24, 0.27, 0.33],
    ],
  ) {
    this.R = rng(m.seed * 31 + 5);
    this.w = new World(m.seed, m.map);
    this.fP = this.w.field();
    this.fC = this.w.field();
    this.spec = spec(lo);
    this.p = createUnit(this, "player", 0, this.w.start[0], this.w.start[1], {
      hp: this.spec.ap,
      r: 14,
      poise: this.spec.poise,
      name: "ヨダカ",
    });
    equipUnit(this.p, this.spec);
    this.p.aim = this.p.leg = -Math.PI / 2;
    this.p.kits = cond.includes("nokit") ? 0 : 3;
    this.p.tone = paint[0];
    this.u.push(this.p);
    this.nu = m.type !== "range";
    setupMission(this);
  }

  say(who: string, text: string, calm = false) {
    const x = tr(text),
      n = tr(who);
    this.radio.push({
      who: n,
      text: x,
      t: 0,
      max: Math.max(2.8, x.length * (lang === "en" ? 0.056 : lang === "zh" ? 0.15 : 0.115) + 1.4),
      calm,
      w: 0,
    });
    if (!this.log.some((l) => l[1] === x)) this.log.push([n, x]);
  }

  /** 急ぎの無線に席を空ける。まだ読まれていない、急がない話は残す */
  cut() {
    this.radio = this.radio.filter((m) => m.calm && !m.t);
  }

  /** 次に流す無線。敵が近いあいだは、急がない話を後ろへ回す */
  private voice(dt: number, k = 1) {
    this.close = this.u.reduce(
      (n, u) =>
        n +
        +(
          u.team === 1 &&
          !u.dead &&
          u.awake &&
          u.stun <= 0 &&
          u.kind !== "dummy" &&
          u.kind !== "truck" &&
          Math.hypot(u.x - this.p.x, u.y - this.p.y) < 360
        ),
      0,
    );
    this.lull = this.close || this.hurtV > 0.15 ? 0 : this.lull + dt;
    let m = this.radio[0];
    if (m && !m.t && m.calm && !this.result && this.lull < 1 && (m.w += dt) < 30) {
      const i = this.radio.findIndex((q) => !q.calm);
      if (i < 0) return;
      m = itemAt(this.radio.splice(i, 1), 0);
      this.radio.unshift(m);
    }
    if (m) {
      if (!m.t) this.snd.play("radio");
      m.t += dt * k;
      if (m.t > m.max) this.radio.shift();
    }
  }

  once(k: string, f: () => void) {
    if (!this.said.has(k)) {
      this.said.add(k);
      f();
    }
  }

  foes() {
    return this.u.filter(
      (u) =>
        u.team === 1 &&
        !u.dead &&
        u.kind !== "siren" &&
        u.kind !== "wturret" &&
        u.kind !== "gill" &&
        u.kind !== "whale",
    );
  }

  mid(i: number) {
    const l = this.m.mid[i];
    if (l) this.say(l[0], l[1], CALM[this.m.id]?.includes(i));
  }

  wait(t: number, f: () => void) {
    this.later.push({ t, f });
  }

  get activeBoss() {
    if (!this.boss) throw new Error(`${this.m.id}: ボスが出現していません`);
    return this.boss;
  }

  get objectiveCore() {
    if (!this.core) throw new Error(`${this.m.id}: 護衛対象が未設定です`);
    return this.core;
  }

  resupply() {
    this.supT = 3;
    this.p.ammo = fullAmmo(this.spec);
  }

  end(win: boolean, reason: string) {
    if (this.result) return;
    if (win && this.p.dead) return;
    this.ended = win
      ? Math.max(3.2, Math.min(7, this.radio.reduce((s, r) => s + r.max - r.t, 0) + 0.3))
      : 2.8;
    this.result = {
      win,
      reason,
      ammo: Math.round(this.spentAmmo),
      dmg: Math.round(this.taken),
      time: this.t,
      kills: this.kills,
    };
    if (win) for (const u of this.u) if (u.team === 1 && !u.dead && u.kind !== "truck") u.stun = 9;
  }

  crush = (b: Building) => {
    if (b.dead) return;
    b.dead = true;
    b.sink = 1;
    dust(this, b.x, b.y, 3, 8, 0.4);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * TAU;
      particle(this, 4, b.x, b.y, 6, {
        vx: Math.cos(a) * 90,
        vy: Math.sin(a) * 90,
        vz: 90,
        grav: 420,
        len: 3,
        wid: 2,
        rot: a,
        max: 0.6,
        r: 0.2,
        g: 0.2,
        b: 0.21,
      });
    }
    this.snd.play("crush", volumeAt(this, b.x, b.y));
  };

  enter(w: World) {
    this.w = w;
    this.fP = w.field();
    this.fC = w.field();
    this.shots = [];
    this.parts = [];
    this.smol = [];
    this.husks = [];
    this.fires = [];
    this.folk = [];
    this.late = [];
    this.marks = [];
    this.target = null;
    w.flow(this.p.x, this.p.y, this.fP);
  }

  step(dt: number, r: BattleView) {
    for (const h of this.hits) h.t += dt;
    if (this.hits.length) this.hits = this.hits.filter((h) => h.t < 1.9);
    this.shake *= Math.exp(-dt * 7);
    this.hurtV *= Math.exp(-dt * 3.5);
    if (this.stop > 0) {
      this.stop -= dt;
      return;
    }
    this.t += dt;
    this.ft -= dt;
    if (this.ft <= 0) {
      this.ft = 0.45;
      this.w.flow(this.p.x, this.p.y, this.fP);
      if (this.core) this.w.flow(this.core.x, this.core.y, this.fC);
    }
    this.supT = Math.max(0, this.supT - dt);
    if ((this.mateT -= dt) <= 0) {
      this.mateT = 0.8;
      mate(this);
    }
    if (
      this.t > 5 &&
      this.w.tanks.some((q) => q.hp > 0 && Math.hypot(q.x - this.p.x, q.y - this.p.y) < 170)
    )
      this.tip ||= "tank";
    this.heat = Math.max(0, this.heat - dt);
    if (
      this.u.some(
        (u) =>
          u.team === 1 &&
          !u.dead &&
          u.awake &&
          u.kind !== "dummy" &&
          Math.hypot(u.x - this.p.x, u.y - this.p.y) < 640,
      )
    )
      this.heat = 5;
    this.w.quiet = [this.p.x, this.p.y, this.heat];
    updateCollapses(this, dt);
    updateCivilians(this, dt);
    for (const q of this.smol) {
      q.t -= dt;
      if (Math.random() < dt * 5) {
        const c = 0.1 + Math.random() * 0.06;
        particle(
          this,
          7,
          q.x + (Math.random() - 0.5) * q.s * 0.5,
          q.y + (Math.random() - 0.5) * q.s * 0.5,
          4,
          {
            vx: 14,
            vy: -5,
            vz: 26,
            drag: 0.4,
            len: q.s * 0.1 + 2,
            wid: q.s * 0.1 + 2,
            grow: q.s * 0.16,
            max: 1.5 + Math.random(),
            rot: Math.random() * 6,
            r: c,
            g: c,
            b: c,
            a: 0.4 * Math.min(1, q.t * 0.4),
          },
        );
      }
      if (Math.random() < dt * 4)
        particle(
          this,
          1,
          q.x + (Math.random() - 0.5) * q.s * 0.8,
          q.y + (Math.random() - 0.5) * q.s * 0.8,
          3,
          {
            vz: 20 + Math.random() * 26,
            vx: 10,
            len: 1.8,
            wid: 1.8,
            max: 0.9 + Math.random() * 0.8,
            r: 1,
            g: 0.42,
            b: 0.12,
            a: 0.9,
          },
        );
    }
    this.smol = this.smol.filter((q) => q.t > 0);
    for (const f of this.fires)
      if (Math.random() < dt * 14)
        particle(this, Math.random() < 0.3 ? 0 : 1, f[0] + (Math.random() - 0.5) * 5, f[1], 7, {
          vz: 26 + Math.random() * 20,
          vx: 5,
          len: 4,
          wid: 4,
          grow: 3,
          max: 0.5 + Math.random() * 0.4,
          r: 1,
          g: 0.46,
          b: 0.16,
          a: 0.5,
        });
    const p = this.p;
    if (this.entry) {
      this.entry += dt;
      if (descend(this, dt)) {
        this.snd.boost(1);
        this.voice(dt, 0.5);
        for (const q of this.parts) {
          q.t += dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          q.vx *= 0.95;
          q.vy *= 0.95;
          q.len += q.grow * dt;
          q.wid += q.grow * dt;
        }
        this.parts = this.parts.filter((q) => q.t < q.max);
        return;
      }
    }
    if (this.hop) {
      const h = this.hop,
        k = clamp((h.t += dt) / 1.15, 0, 1),
        e = k * k * (3 - 2 * k);
      p.x = h.x0 + (h.x - h.x0) * e;
      p.y = h.y0 + (h.y - h.y0) * e;
      p.z = Math.sin(k * Math.PI) * 90;
      p.vx = p.vy = 0;
      p.boost = 1 - k;
      this.snd.boost(1 - k);
      if (k >= 1) {
        this.hop = null;
        p.z = 0;
        this.safe = [p.x, p.y];
        dust(this, p.x, p.y, 10, 24);
        this.snd.play("step", 3);
      }
    } else if (!p.dead && this.fall) {
      this.snd.boost(0);
    } else if (!p.dead) {
      const c = playerControl(this, r, dt);
      this.used.move += Math.hypot(p.vx, p.vy) * dt * (Math.hypot(c.mx, c.my) > 0.2 ? 1 : 0);
      if (c.dash) this.used.dash++;
      if (c.hold && p.boost > 0.7) this.used.hold += dt;
      if (this.result || this.wh?.st === "still") {
        c.fire = [false, false, false];
        if (this.wh?.inRing()) c.dash = c.hold = false;
      }
      if (this.alt?.kind === "quiet") {
        c.fire = [false, false, false];
        c.tgt = null;
      }
      updateMech(this, p, c, dt);
      this.snd.boost(clamp(p.boost * 0.6, 0, 1));
    } else this.snd.boost(0);
    for (const u of this.u.slice()) {
      if (u.dead) continue;
      u.flash = Math.max(0, u.flash - dt * 9);
      u.stagT -= dt;
      if (u.stagT <= 0) u.stag = Math.max(0, u.stag - dt * u.poise * 0.28);
      if (u.stun > 0) {
        u.stun -= dt;
        if (Math.random() < dt * 24)
          sparks(
            this,
            u.x + (Math.random() - 0.5) * u.r,
            u.y + (Math.random() - 0.5) * u.r,
            26,
            2,
            Math.random() * TAU,
            2,
            false,
          );
      }
      if (u.kind === "ace") {
        if (!u.dead) updateMech(this, u, aceControl(this, u, dt), dt);
      } else if (u.kind !== "player") updateEnemy(this, u, dt, r);
      if (u.hp < u.max * 0.35 && u.kind !== "drone" && Math.random() < dt * 9)
        particle(this, 0, u.x, u.y, 28, {
          vx: 14,
          vz: 26,
          len: 6,
          wid: 6,
          grow: 16,
          max: 1.1,
          r: 0.13,
          g: 0.13,
          b: 0.14,
          a: 0.6,
        });
    }
    if (this.w.kind === "mill") updateMachinery(this, dt);
    else if (this.w.kind === "belly") {
      const [bx, by] = this.w.drift(this.p.x, this.p.y);
      this.p.x += bx * dt;
      this.p.y += by * dt;
    }
    updateTraits(this, dt);
    if (this.nu) rules(this, dt);
    updatePillars(this, dt);
    for (const q of this.w.tanks)
      if (q.t > 0 && (q.t -= dt) <= 0) {
        q.t = -2;
        explosion(this, q.x, q.y, 16, 78, "tank");
        this.cause = "熱槽の爆発";
        areaDamage(this, q.x, q.y, 104, 430, 200, -1, this.p);
      }
    for (const c of this.cuts) c.t += dt;
    for (const q of this.later) q.t -= dt;
    const due = this.later.filter((q) => q.t <= 0);
    this.later = this.later.filter((q) => q.t > 0);
    for (const q of due) q.f();
    this.placeT -= dt;
    if (
      !p.dead &&
      !this.hop &&
      !p.mel &&
      this.w.kind !== "shaft" &&
      !this.fall &&
      !this.w.onDeck(p.x, p.y, 3)
    ) {
      let k = 0;
      for (const [a, b] of [
        [8, 0],
        [-8, 0],
        [0, 8],
        [0, -8],
      ] as const)
        if (this.w.onDeck(p.x + a, p.y + b, 3)) k++;
      if (!k) {
        this.fall = 0.001;
        this.snd.play("dash", 0.6);
      }
    }
    if (
      !p.dead &&
      !this.hop &&
      (this.w.kind === "shaft" || this.fall || this.w.holes || this.t % 1 < dt)
    ) {
      if (this.fall) {
        this.fall += dt;
        p.z -= dt * this.fall * 900;
        if (this.fall > 0.9) {
          this.fall = 0;
          p.z = 0;
          p.vx = p.vy = 0;
          const g = this.slabs.filter((q) => q.s === 3).toSorted((a, b) => a.y - b.y),
            k = this.ph === 4 ? g[1] || g[0] : null;
          if (k) {
            p.x = k.x;
            p.y = k.y;
            this.chase = Math.max(this.chase, p.y - OY + 620);
          } else if (this.wh) {
            [p.x, p.y] = this.wh.nearSafe(p.x, p.y);
          } else {
            let [x, y] = this.safe;
            if (!this.w.free(x, y, 20) && this.w.kind !== "shaft")
              search: for (let q = 20; q < 900; q += 24)
                for (let i = 0; i < 20; i++) {
                  const a = (i / 20) * TAU,
                    X = x + Math.cos(a) * q,
                    Y = y + Math.sin(a) * q;
                  if (
                    X > 40 &&
                    Y > 40 &&
                    X < this.w.W - 40 &&
                    Y < this.w.H - 40 &&
                    this.w.free(X, Y, 26)
                  ) {
                    [x, y] = [X, Y];
                    break search;
                  }
                }
            p.x = x;
            p.y = y;
            this.safe = [x, y];
          }
          this.cause = "落下";
          if (!this.result && this.wh?.st !== "end") damageUnit(this, p, 320, 0, p.x, p.y, null);
        }
      } else if (!this.w.onDeck(p.x, p.y)) {
        this.fall = 0.001;
        this.snd.play("dash", 0.6);
      } else if (this.ph !== 4 && !(this.wh && this.wh.unsafe(p)) && this.w.onDeck(p.x, p.y, 30))
        this.safe = [p.x, p.y];
    }
    updateProjectiles(this, dt);
    this.u = this.u.filter(
      (u) => !u.dead || u === p || u === this.core || u === this.boss || u.kind === "sit",
    );
    for (const l of this.late) l[0] -= dt;
    for (const l of this.late.filter((blast) => blast[0] <= 0))
      explosion(this, l[1], l[2], 24, l[3]);
    this.late = this.late.filter((l) => l[0] > 0);
    for (const q of this.parts) {
      q.t += dt;
      const k = Math.exp(-q.drag * dt);
      q.vx *= k;
      q.vy *= k;
      q.vz -= q.grav * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      if (q.z < 1) {
        q.z = 1;
        q.vz *= -0.3;
        q.vx *= 0.6;
        q.vy *= 0.6;
      }
      q.len += q.grow * dt;
      q.wid += q.grow * dt;
    }
    this.parts = this.parts.filter((q) => q.t < q.max);
    for (const l of this.fl) l.t += dt;
    this.fl = this.fl.filter((l) => l.t < l.max);
    this.voice(dt);
    if (!this.result) advanceMission(this, dt);
    else this.ended -= dt;
  }
}
