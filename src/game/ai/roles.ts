import { TAU, angleDelta, turn } from "../../core/geometry";
import type { Building } from "../../world/world";
import { thru, ARC } from "../combat/cover";
import { areaDamage, damageUnit } from "../combat/damage";
import { moveUnit } from "../combat/mech";
import { damageBuilding, debris, digGround, hitTanks } from "../combat/terrain";
import { fireShot } from "../combat/weapons";
import { dust, explosion, flashLight, particle, shockRing, sparks, volumeAt } from "../effects";
import type { Unit } from "../entities";
import type { BattleView, Game } from "../game";

type EnemyView = Pick<BattleView, "w" | "h" | "toScreen">;
const mark = (g: Game, u: Unit): Unit => {
  const c = g.core;
  return c && !c.dead && ((u.obj && hypot(g.p.x - u.x, g.p.y - u.y) > 170) || g.p.dead) ? c : g.p;
};
const { sin, cos, atan2, hypot, abs, min, max, random } = Math;
/** 向き直る速さ(1秒あたりのラジアン) */ const TURN = {
  shield: 1.22,
  tank: 0.95,
  turret: 1.3,
  walker: 5,
};
/** 見張りの扇 */ export const EYE = { r: 360, h: 0.62 };
export interface Rain {
  x: number;
  y: number;
  t: number;
  max: number;
  s: number;
  own: Unit;
}
const drive = (u: Unit, a: number, v: number, dt: number) => {
  const k = 1 - Math.exp(-dt * 5);
  u.vx += (cos(a) * v - u.vx) * k;
  u.vy += (sin(a) * v - u.vy) * k;
};
/** 押し合いと足どり */
function tread(g: Game, u: Unit, dt: number) {
  const fly = u.kind === "drone";
  for (const o of g.u)
    if (o !== u && !o.dead && !o.perch && (o.kind === "drone") === fly && o !== g.p) {
      const ex = u.x - o.x,
        ey = u.y - o.y,
        l = hypot(ex, ey),
        m = u.r + o.r + (fly ? 30 : 0);
      if (l < m && l > 0.01) {
        u.x += (ex / l) * (m - l) * 0.4;
        u.y += (ey / l) * (m - l) * 0.4;
      }
    }
  moveUnit(g, u, dt);
  const v = hypot(u.vx, u.vy);
  if (v < 8 || fly) return;
  u.leg = turn(u.leg, atan2(u.vy, u.vx), dt * (u.kind === "tank" ? 2 : 5));
  u.phase += v * dt * 0.06;
  u.walk += v * dt;
  if (u.walk < 16) return;
  u.walk = 0;
  u.stepN++;
  const q = u.leg,
    s = u.stepN % 2 ? 7 : -7;
  if (u.kind === "tank")
    for (const k of [-15, 15])
      g.groundMarks.push([u.x - sin(q) * k, u.y + cos(q) * k, 9, 4.5, q, 0, 0.4]);
  else
    g.groundMarks.push([
      u.x - sin(q) * s,
      u.y + cos(q) * s,
      u.kind === "shield" ? 8 : 5,
      u.kind === "shield" ? 5 : 3,
      q,
      0,
      0.5,
    ]);
}
/** 進む向き。相手が見えなければ道をたどる */
const way = (g: Game, u: Unit, see: boolean, a: number, p: Unit = g.p) =>
  see ? a : g.w.dir(p === g.core ? g.fC : g.fP, u.x, u.y, p.x, p.y);

export function role(g: Game, u: Unit, dt: number, view: EnemyView): boolean {
  const p = u.kind === "drone" ? g.p : mark(g, u),
    dx = p.x - u.x,
    dy = p.y - u.y,
    d = hypot(dx, dy) || 1,
    a = atan2(dy, dx),
    live = !p.dead && !g.result;
  if (u.fly) {
    flung(g, u, dt);
    return true;
  }
  if (g.alt && !u.awake) {
    g.alt.patrol(u, dt);
    return true;
  }
  if (u.t > 0 && g.m.danger > 2) u.t -= dt * (g.m.danger - 2) * 0.17;
  // 地図の外で生まれた者は、まず道へ入ってくる
  if (u.x < 46 && u.kind !== "drone" && u.kind !== "turret" && u.kind !== "sniper" && u.stun <= 0) {
    if (!u.parent || u.parent.dead || u.parent.x > 40) {
      drive(u, atan2(300 - u.y, 90 - u.x), 120, dt);
      u.aim = turn(u.aim, 0, dt * 3);
      tread(g, u, dt);
      return true;
    }
  }
  if (u.kind === "sniper") {
    perched(g, u, dt, d, a, live, view);
    return true;
  }
  if (u.stun > 0) {
    u.vx *= 0.9;
    u.vy *= 0.9;
    u.st = 0;
    u.look = 0;
    if (u.kind !== "turret") moveUnit(g, u, dt);
    return true;
  }
  if (u.kind === "turret" && !u.wd) {
    u.wd = 1;
    if (!u.guard) u.guard = a;
  }
  if (!u.awake || !live) {
    const e = u.parent && !u.parent.dead ? u.parent : null;
    u.look = max(0, u.look - dt);
    if (u.kind === "turret") u.aim = u.guard + sin(g.t * 0.55 + u.ox) * 0.5;
    else if (e && hypot(e.x - u.x, e.y - u.y) > 80) {
      const m = atan2(e.y + u.sd * 44 - u.y, e.x - u.x);
      u.aim = turn(u.aim, m, dt * 3);
      drive(u, m, u.kind === "drone" ? 130 : 74, dt);
      tread(g, u, dt);
    } else {
      drive(u, 0, 0, dt);
      u.aim += dt * 0.3 * u.sd;
      tread(g, u, dt);
    }
    return true;
  }
  const lit = g.lit > 0 && p === g.p,
    ready = g.t > (g.m.id === "m1" ? 9 : 4);
  switch (u.kind) {
    case "drone": {
      // まわりを巡りながら照らす。照らし切ると、ほかの敵の狙いが正確になる
      const lone = !g.u.some(
        (q) =>
          q.team === 1 &&
          !q.dead &&
          q.awake &&
          q.kind !== "drone" &&
          q.kind !== "truck" &&
          hypot(q.x - p.x, q.y - p.y) < 800,
      );
      u.ox += u.sd * dt * 0.55;
      const X = p.x + cos(u.ox) * 200 - u.x,
        Y = p.y + sin(u.ox) * 200 - u.y,
        l = hypot(X, Y);
      drive(u, atan2(Y, X), min(l * 2.2, d > 330 ? 215 : 150), dt);
      u.aim = turn(u.aim, a, dt * 4);
      const roof = g.w.at(u.x, u.y, 20);
      u.z += (max(42, roof ? roof.h + 22 : 0) - u.z) * min(1, dt * 5);
      u.look = d < 330 && ready ? min(1, u.look + dt / 1.05) : max(0, u.look - dt * 1.6);
      if (u.look >= 1) {
        if (g.lit <= 0) g.snd.play("measure", 0.8);
        g.lit = 0.3;
        if (!lone) g.tip = "lit";
      }
      if (lone && u.look >= 1 && u.t <= 0) {
        fireShot(g, u, a + (random() - 0.5) * 0.12, 330, 58, 16);
        g.snd.play("mg", volumeAt(g, u.x, u.y) * 0.7);
        u.t = ++u.way % 3 ? 0.15 : 2.1;
      }
      tread(g, u, dt);
      return true;
    }
    case "walker": {
      const see = g.w.los(u.x, u.y, p.x, p.y),
        b = u.buddy && !u.buddy.dead && u.buddy.stun <= 0 && u.buddy.awake ? u.buddy : null,
        flank = !!b && u.sd > 0 === ((g.t / 3.8) | 0) % 2 > 0;
      let m = a,
        v = 0,
        open = see && d < 420;
      if (flank && see) {
        const ba = atan2(b.y - p.y, b.x - p.x),
          side = Math.sign(angleDelta(ba, a + Math.PI)) || u.sd,
          A = ba + side * 1.9,
          X = p.x + cos(A) * 200 - u.x,
          Y = p.y + sin(A) * 200 - u.y,
          l = hypot(X, Y);
        m = atan2(Y, X);
        v = l > 46 ? 142 : 0;
        open = open && l < 90;
      } else if (!see) {
        m = way(g, u, see, a, p);
        v = 92;
        open = false;
      } else {
        const R = b ? 250 : 330;
        m = d > R + 40 ? a + u.sd * 0.3 : d < R - 70 ? a + Math.PI - u.sd * 0.5 : a + u.sd * 1.57;
        v = d > R + 40 ? 80 : 44;
      }
      if (u.st) v = 0;
      drive(u, m, v, dt);
      const sp = lit ? 0.035 : 0.16,
        T = (d / 400) * (lit ? 0.95 : 0.2);
      u.aim = turn(u.aim, atan2(dy + p.vy * T, dx + p.vx * T), dt * (u.st ? 1.6 : TURN.walker));
      if (!u.st && open && ready && u.t <= 0) {
        u.st = 1;
        u.t = 0.42;
        u.way = 0;
      } else if (u.st && u.t <= 0) {
        fireShot(g, u, u.aim + (random() - 0.5) * sp, 410, 80, 26, { side: 9, off: 32 });
        g.snd.play("rifle", volumeAt(g, u.x, u.y) * 0.6);
        if (++u.way < (g.m.danger > 3 ? 6 : 4)) u.t = 0.16;
        else {
          u.st = 0;
          u.t = b ? 1.1 : 1.9;
        }
      }
      tread(g, u, dt);
      return true;
    }
    case "shield": {
      // 味方の前に立ち、撃つ前後は向きを変えられない
      u.lagT = max(0, (u.lagT || 0) - dt);
      if (p.dashT > 0.13 && d < 260 && u.lagT <= 0 && !u.st) u.lagT = 0.27;
      if (abs(angleDelta(u.aim, a)) > ARC && d < 260 && !u.guard) {
        u.guard = 1;
        u.lagT = max(u.lagT, 0.5);
      } else if (abs(angleDelta(u.aim, a)) < 0.3) u.guard = 0;
      if (!u.st && u.lagT <= 0) u.aim = turn(u.aim, a, dt * TURN.shield);
      if (u.t2 <= 0 || u.ward?.dead) {
        u.t2 = 0.6;
        let bs = 520;
        u.ward = null;
        for (const q of g.u)
          if (
            q.team === 1 &&
            !q.dead &&
            q !== u &&
            !q.perch &&
            q.kind !== "drone" &&
            q.kind !== "shield" &&
            q.kind !== "turret" &&
            (q.kind !== "truck" || q === u.parent)
          ) {
            const l = hypot(q.x - u.x, q.y - u.y) - (q.kind === "tank" ? 200 : 0);
            if (l < bs) {
              bs = l;
              u.ward = q;
            }
          }
      }
      const see = g.w.los(u.x, u.y, p.x, p.y);
      let m = way(g, u, see, a, p),
        v = d > 78 + (p === g.core ? p.r : 0) ? 88 : 0;
      const w = u.ward;
      if (w) {
        const wa = atan2(p.y - w.y, p.x - w.x),
          wd = hypot(p.x - w.x, p.y - w.y),
          q = min(wd * 0.5, w.r + 46),
          X = w.x + cos(wa) * q - u.x,
          Y = w.y + sin(wa) * q - u.y,
          l = hypot(X, Y);
        m = atan2(Y, X);
        v = min(118, l * 3);
      }
      if (u.st) v = 0;
      v *= 0.45 + 1.1 * abs(sin(g.t * 3.4 + u.ox));
      drive(u, m, v, dt);
      if (!u.st && u.t <= 0 && d < 215 && see && ready && abs(angleDelta(u.aim, a)) < 0.5) {
        u.st = 1;
        u.t = 0.42;
        g.snd.play("measure", volumeAt(g, u.x, u.y) * 0.8);
      } else if (u.st === 1 && u.t <= 0) {
        for (let i = 0; i < 7; i++)
          fireShot(
            g,
            u,
            u.aim + (i - 3) * 0.115 + (random() - 0.5) * 0.04,
            400 + random() * 50,
            62,
            28,
            { side: 4, off: 30, range: 270 },
          );
        g.snd.play("sg", volumeAt(g, u.x, u.y) * 0.8);
        u.st = 2;
        u.t = 0.32;
      } else if (u.st === 2 && u.t <= 0) {
        u.st = 0;
        u.t = 1.9;
      }
      tread(g, u, dt);
      return true;
    }
    case "tank": {
      const see = g.w.los(u.x, u.y, p.x, p.y),
        near = d < 185,
        m = near ? a + Math.PI : way(g, u, see, a, p),
        v = u.st ? 0 : near ? 46 : d > 520 || (!see && !lit) ? 52 : 0;
      drive(u, m, v, dt);
      if (u.st !== 3 || u.t > 0.3) u.aim = turn(u.aim, a, dt * TURN.tank);
      u.look += ((u.st === 1 ? 1 : 0) - u.look) * min(1, dt * 6);
      if (!u.st && u.t <= 0 && ready) {
        if (!near && d < 700 && (see || lit)) {
          u.st = 1;
          u.t = 0.55;
          g.snd.play("clamp", volumeAt(g, u.x, u.y) * 0.8);
        } else if (near && see && abs(angleDelta(u.aim, a)) < 0.3) {
          u.st = 3;
          u.t = 0.95;
          g.snd.play("alert", 0.5);
        }
      } else if (u.st === 1 && u.t <= 0) {
        const e = lit ? 12 : 58,
          o = random() * TAU;
        for (let i = 0; i < 3; i++) {
          const k = i * 0.42,
            q = i ? 74 : 0,
            A = o + (i - 1) * Math.PI;
          g.rain.push({
            x: p.x + p.vx * k * (lit ? 0.95 : 0.4) + cos(A) * q + (random() - 0.5) * e * 2,
            y: p.y + p.vy * k * (lit ? 0.95 : 0.4) + sin(A) * q + (random() - 0.5) * e * 2,
            t: 1.15 + i * 0.38,
            max: 1.15 + i * 0.38,
            s: 60,
            own: u,
          });
        }
        g.tip = "rain";
        g.snd.play("bz", volumeAt(g, u.x, u.y));
        flashLight(g, u.x, u.y, 40, 200, 1, 0.5, 0.3, 0.2);
        dust(g, u.x, u.y, 8, 18);
        u.rec[0] = 1;
        u.st = 0;
        u.t = 4.4;
      } else if (u.st === 3 && u.t <= 0) {
        fireShot(g, u, u.aim, 480, 360, 190, { splash: 50, off: 48, big: 3, range: 420 });
        g.snd.play("bz", volumeAt(g, u.x, u.y));
        u.st = 0;
        u.t = 2.6;
      }
      tread(g, u, dt);
      return true;
    }
    case "turret": {
      if (!u.st) {
        const goal = u.guard + sin(g.t * 0.55 + u.ox) * 0.5;
        u.aim = turn(u.aim, goal, dt * 1.1);
        if (
          ready &&
          ((d < EYE.r && abs(angleDelta(u.aim, a)) < EYE.h) || (lit && d < 460)) &&
          g.w.los(u.x, u.y, p.x, p.y)
        ) {
          u.st = 1;
          u.t = 0.55;
          u.way = 0;
          u.look = 0;
          g.tip = "zone";
          g.snd.play("alert", volumeAt(g, u.x, u.y) * 0.8);
        }
        return true;
      }
      u.aim = turn(u.aim, a, dt * TURN.turret);
      const on = ready && d < 450 && g.w.los(u.x, u.y, p.x, p.y);
      u.look = on ? 0 : u.look + dt;
      if (u.look > 1.6) {
        u.st = 0;
        return true;
      }
      if (u.t <= 0 && on && abs(angleDelta(u.aim, a)) < 0.22) {
        fireShot(g, u, u.aim + (random() - 0.5) * (lit ? 0.03 : 0.1), 430, 78, 24, {
          side: u.way % 2 ? 4 : -4,
          off: 32,
        });
        g.snd.play("rifle", volumeAt(g, u.x, u.y) * 0.6);
        u.t = ++u.way % 6 ? 0.15 : 1.8;
      }
      return true;
    }
  }
  return false;
}
const onView = (r: EnemyView, u: Unit) => {
  const [x, y] = r.toScreen(u.x, u.y, u.z);
  return x > 24 && y > 40 && x < r.w - 24 && y < r.h - 10;
};
/** 屋根の狙撃手。一発ごとに別の屋根へ跳ぶ。足場が崩れれば落ちる */
function perched(
  g: Game,
  u: Unit,
  dt: number,
  d: number,
  a: number,
  live: boolean,
  view: EnemyView,
) {
  const p = mark(g, u),
    pick = (far: boolean) => {
      let best: Building | null = null,
        bs = 1e9;
      for (const b of g.w.b) {
        if (
          b.dead ||
          b.prop ||
          b.ruin ||
          b === u.perch ||
          b.h < 42 ||
          b.h > 126 ||
          b.top ||
          b.w < 70 ||
          b.d < 60 ||
          g.w.worn(b) > 0.2
        )
          continue;
        const l = hypot(b.x - u.x, b.y - u.y),
          q = hypot(b.x - p.x, b.y - p.y);
        if (l > (far ? 620 : 420) || g.u.some((o) => o !== u && !o.dead && o.perch === b)) continue;
        const s =
          abs(q - 300) +
          l * 0.25 +
          (thru(b, () => g.w.los(b.x, b.y, p.x, p.y)) ? 0 : 330) +
          random() * 60;
        if (s < bs) {
          bs = s;
          best = b;
        }
      }
      return best;
    };
  if (!u.perch && !u.st && !u.guard) {
    u.guard = 1;
    const b = pick(false);
    if (b) {
      u.perch = b;
      u.x = b.x;
      u.y = b.y;
      u.z = b.h;
    }
  }
  if (u.perch && (u.perch.dead || u.perch.top)) {
    u.perch = null;
    u.st = 4;
    u.vy2 = 0;
    u.vx = u.vy = 0;
    sparks(g, u.x, u.y, u.z, 8, 0, TAU, true);
  }
  if (u.st === 4) {
    u.vy2 = (u.vy2 || 0) + 620 * dt;
    u.z -= u.vy2 * dt;
    if (u.z > 0) return;
    u.z = 0;
    u.st = 0;
    u.t = 2.5;
    dust(g, u.x, u.y, 8, 18);
    g.snd.play("slab", volumeAt(g, u.x, u.y) * 0.8);
    if (!g.w.onDeck(u.x, u.y)) {
      sink(g, u);
      return;
    }
    u.stag = 0;
    damageUnit(g, u, 130, 1e6, u.x + 6, u.y, p);
    return;
  }
  if (u.st === 3) {
    const h = u.hop;
    if (!h) throw new Error("跳躍先がありません");
    h.t += dt / 0.95;
    const k = min(1, h.t),
      e = k * k * (3 - 2 * k);
    u.x = h.x0 + (h.b.x - h.x0) * e;
    u.y = h.y0 + (h.b.y - h.y0) * e;
    u.z = h.z0 + (h.b.h - h.z0) * e + sin(k * Math.PI) * 74;
    u.aim = turn(u.aim, a, dt * 3);
    if (u.stun > 0 || h.b.dead || h.b.top) {
      u.perch = null;
      u.st = 4;
      u.vy2 = 0;
      return;
    }
    if (k >= 1) {
      u.perch = h.b;
      u.st = 0;
      u.t = 1.1 + random() * 0.5;
      dust(g, u.x, u.y, 4, 12);
      g.snd.play("step", volumeAt(g, u.x, u.y) * 2);
    }
    return;
  }
  if (u.stun > 0) {
    u.st = 0;
    u.vx *= 0.9;
    u.vy *= 0.9;
    if (!u.perch) moveUnit(g, u, dt);
    return;
  }
  if (!u.awake || !live) {
    u.aim += dt * 0.25 * u.sd;
    return;
  }
  const hopTo = (b: Building) => {
      u.hop = { x0: u.x, y0: u.y, z0: u.z, t: 0, b };
      u.perch = null;
      u.st = 3;
      u.aim = atan2(b.y - u.y, b.x - u.x);
      dust(g, u.x, u.y, 4, 12);
      g.snd.play("dash", volumeAt(g, u.x, u.y) * 0.7);
    },
    see = thru(u.perch, () => g.w.los(u.x, u.y, p.x, p.y));
  if (u.st === 1) {
    u.aim = turn(u.aim, a, dt * (u.t < 0.38 ? 0.12 : 3));
    if (!see) {
      u.st = 0;
      u.t = 1;
      return;
    }
    if (u.t > 0) return;
    const c = cos(u.aim),
      s = sin(u.aim),
      hit = thru(u.perch, () => g.w.ray(u.x, u.y, u.x + c * 820, u.y + s * 820)),
      L = 820 * hit[0],
      f = (p.x - u.x) * c + (p.y - u.y) * s,
      q = abs(-(p.x - u.x) * s + (p.y - u.y) * c);
    if (hit[1]) {
      g.hv = [c, s];
      damageBuilding(g, hit[1], 200);
      digGround(g, u.x + c * (L + 5), u.y + s * (L + 5), 13, 200);
    }
    for (let i = 0; i < 9; i++) {
      const k = ((i + 0.5) / 9) * L;
      particle(g, 2, u.x + c * k, u.y + s * k, u.z + 20 - u.z * min(1, k / max(60, d)), {
        len: L / 18 + 3,
        wid: 3.6,
        rot: u.aim,
        max: 0.2,
        r: 1,
        g: 0.3,
        b: 0.16,
        drag: 0,
      });
      flashLight(g, u.x + c * k, u.y + s * k, 20, 90, 1, 0.3, 0.16, 0.14);
    }
    if (f > 0 && f < L + p.r + 8 && q < p.r + 5) damageUnit(g, p, 520, 170, u.x, u.y, u);
    else if (f > 0 && q < 78 && p === g.p && g.dashAgo < 0.5) juke(g, 240);
    g.snd.play("snipe", max(0.3, volumeAt(g, u.x, u.y)));
    u.rec[0] = 1;
    u.st = 2;
    u.t = 0.55;
    return;
  }
  if (u.st === 2) {
    if (u.t > 0) return;
    u.st = 0;
    u.t = 1.5;
    const b = pick(true);
    if (b) hopTo(b);
    return;
  }
  u.aim = turn(u.aim, a, dt * 3);
  if (see && onView(view, u)) {
    u.look = 0;
    if (u.t <= 0 && g.t > 4) {
      u.st = 1;
      u.t = 1.45;
      g.tip = u.perch ? "perch" : "";
      g.snd.play("alert", max(0.4, volumeAt(g, u.x, u.y)));
    }
  } else if ((u.look += dt) > 2.2 && d < 1000) {
    u.look = 0;
    const b = pick(true);
    if (b) hopTo(b);
  }
  if (!u.perch) {
    if (u.t < 0.3 && !u.st) {
      const b = pick(false);
      if (b) {
        hopTo(b);
        return;
      }
    }
    drive(u, d < 300 ? a + Math.PI : a + u.sd * 1.5, u.st ? 0 : 74, dt);
    tread(g, u, dt);
  }
}
const sink = (g: Game, u: Unit) => {
  g.down.push({ u, z: 0, v: 0 });
  u.dead = true;
  u.fly = 0;
  g.kills++;
  if (g.target === u) g.target = null;
  g.snd.play("dash", 0.7);
};

const LIGHT = new Set(["walker", "shield", "sniper"]);
function kick(g: Game) {
  const p = g.p;
  if (p.dashT <= 0 || p.dead) return;
  for (const u of g.u) {
    if (
      u.team !== 1 ||
      u.dead ||
      u.stun <= 0 ||
      u.fly ||
      u.perch ||
      !LIGHT.has(u.kind) ||
      hypot(u.x - p.x, u.y - p.y) > u.r + p.r + 13
    )
      continue;
    let A = atan2(p.vy, p.vx);
    if (abs(angleDelta(A, atan2(u.y - p.y, u.x - p.x))) > 1.3) continue;
    // 飛ばす先に敵がいれば、少しだけそちらへ寄せる
    let bs = 0.5;
    const A0 = A;
    for (const q of g.u)
      if (q !== u && q.team === 1 && !q.dead && !q.perch && q.kind !== "drone") {
        const l = hypot(q.x - u.x, q.y - u.y),
          e = atan2(q.y - u.y, q.x - u.x),
          k = abs(angleDelta(A0, e));
        if (l < 330 && k < bs) {
          bs = k;
          A = e;
        }
      }
    u.fly = 0.5;
    u.fa = A;
    u.stun = max(u.stun, 1.2);
    p.vx *= 0.15;
    p.vy *= 0.15;
    p.dashT = 0;
    p.dashCd = min(p.dashCd, 0.12);
    g.stop = 0.07;
    g.shake += 6;
    g.snd.play("pile", 0.8);
    shockRing(g, u.x, u.y, 64, 1, 0.95, 0.9);
    dust(g, u.x, u.y, 6, 14);
    sparks(g, u.x, u.y, 22, 12, A, 0.8, false);
    g.kicks++;
    return;
  }
}
function flung(g: Game, u: Unit, dt: number) {
  if (u.fly === undefined || u.fa === undefined) return;
  u.fly = max(0, u.fly - dt);
  const v = 330 + (520 * u.fly) / 0.5,
    c = cos(u.fa),
    s = sin(u.fa),
    end = (hp: number) => {
      u.fly = 0;
      u.vx = c * -60;
      u.vy = s * -60;
      u.stun = max(u.stun, 1.4);
      g.stop = Math.max(g.stop, 0.05);
      g.shake += 5;
      shockRing(g, u.x, u.y, 56, 1, 0.9, 0.8);
      damageUnit(g, u, hp, 0, u.x - c * 9, u.y - s * 9, g.p);
    };
  for (let i = 0; i < 2; i++) {
    u.x += (c * v * dt) / 2;
    u.y += (s * v * dt) / 2;
    if (random() < 0.5) dust(g, u.x, u.y, 1, 9, 0.4);
    if (!g.w.onDeck(u.x, u.y)) {
      sink(g, u);
      return;
    }
    hitTanks(g, u.x, u.y, 16, 99);
    for (const o of g.u)
      if (
        o !== u &&
        o.team === 1 &&
        !o.dead &&
        !o.perch &&
        o.kind !== "drone" &&
        hypot(o.x - u.x, o.y - u.y) < o.r + u.r + 4
      ) {
        g.snd.play("clash", 0.8);
        sparks(g, o.x, o.y, 24, 16, u.fa, 1.4, false);
        g.src = "nata";
        damageUnit(g, o, 380, 330, u.x, u.y, g.p);
        g.src = "";
        if (!o.dead && LIGHT.has(o.kind)) {
          o.vx += c * 260;
          o.vy += s * 260;
        }
        end(260);
        return;
      }
    const b = g.w.at(u.x + c * u.r, u.y + s * u.r);
    if (b) {
      if (b.prop && b.prop !== 8) {
        g.crush(b);
        continue;
      }
      g.hv = [c, s];
      damageBuilding(g, b, 620);
      digGround(g, u.x + c * (u.r + 6), u.y + s * (u.r + 6), 26, 255);
      debris(g, u.x, u.y, 24, 8, 180);
      g.snd.play("crush", 0.9);
      u.x -= c * 8;
      u.y -= s * 8;
      end(300);
      return;
    }
  }
  if (!u.fly) {
    u.vx = c * 220;
    u.vy = s * 220;
  }
}
/** ぎりぎりで避けた */
function juke(g: Game, k: number) {
  if (g.juked || g.t < g.jukeT) return;
  g.juked = true;
  g.jukeT = g.t + (k > 150 ? 0.5 : 1.4);
  const p = g.p;
  p.en = min(g.spec.en, p.en + k);
  g.jukes++;
  g.tip = "juke";
  shockRing(g, p.x, p.y, k > 150 ? 62 : 42, 0.8, 0.95, 1);
  g.snd.play("charge", k > 150 ? 0.7 : 0.4);
}
/** 自機の側の新しい決まりと、降ってくる砲弾 */
export function rules(g: Game, dt: number) {
  const p = g.p;
  g.lit = max(0, g.lit - dt);
  g.dashAgo = p.dashT > 0 ? 0 : g.dashAgo + dt;
  if (g.dashAgo > 0.3) g.juked = false;
  kick(g);
  if (
    p.dashT > 0 &&
    !g.juked &&
    g.shots.some((s) => s.team === 1 && s.age > 0.05 && hypot(s.x - p.x, s.y - p.y) < 42)
  )
    juke(g, 110);
  for (const q of g.rain) {
    q.t -= dt;
    if (q.t > 0) {
      if (q.t < 0.3)
        particle(g, 2, q.x + 30 * q.t, q.y - 20 * q.t, 24 + q.t * 1500, {
          vz: -1500,
          len: 5,
          wid: 26,
          rot: 0,
          max: 0.05,
          r: 1,
          g: 0.4,
          b: 0.2,
          drag: 0,
        });
      continue;
    }
    const l = hypot(p.x - q.x, p.y - q.y);
    g.cause = "曲射の砲弾";
    explosion(g, q.x, q.y, 10, 64);
    areaDamage(g, q.x, q.y, q.s, 320, 170, 1, q.own);
    g.shake += 4 * volumeAt(g, q.x, q.y);
    if (l > q.s && l < q.s + 60 && g.dashAgo < 0.45) juke(g, 240);
  }
  g.rain = g.rain.filter((q) => q.t > 0);
}
