import { itemAt } from "../core/collections";
// 敵の役割。照らす・組む・かばう・落とす・移る・見張る
import type { Game, Unit, FoeKind } from "./game";
import type { Building } from "../world/world";
import type { Renderer } from "../render/gl";
/** 狙う相手。熱源を狙う者は、自機が近くにいなければ熱源へ向かう */
const mark = (g: Game, u: Unit): Unit => {
  const c = g.core;
  return c && !c.dead && ((u.obj && hypot(g.p.x - u.x, g.p.y - u.y) > 170) || g.p.dead) ? c : g.p;
};
const TAU = Math.PI * 2,
  cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  { sin, cos, atan2, hypot, abs, min, max, random } = Math;
const df = (a: number, b: number) => {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  },
  turn = (a: number, b: number, m: number) => a + cl(df(a, b), -m, m);
/** 盾が守る角度の半分 */ const ARC = 0.95;
/** 向き直る速さ(1秒あたりのラジアン) */ const TURN = {
  shield: 1.22,
  tank: 0.95,
  turret: 1.3,
  walker: 5,
};
/** 見張りの扇 */ const EYE = { r: 360, h: 0.62 };
const MELEE = new Set(["blade", "pile", "nata"]),
  GUN = new Set(["rifle", "mg", "mgL", "dmr", "burst", "laser"]),
  MIS = new Set(["ms4", "vt8"]);
export interface Rain {
  x: number;
  y: number;
  t: number;
  max: number;
  s: number;
  own: Unit;
}
/** 建物を無いものとして確かめる(屋根の上の相手に使う) */
export function thru<T>(b: Building | null | undefined, f: () => T): T {
  if (!b || b.dead) return f();
  b.dead = true;
  const v = f();
  b.dead = false;
  return v;
}
const bond = (a: Unit, b: Unit) => {
  a.buddy = b;
  b.buddy = a;
  a.sd = 1;
  b.sd = -1;
};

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
  g.move(u, dt);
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
    for (const k of [-15, 15]) g.pend.push([u.x - sin(q) * k, u.y + cos(q) * k, 9, 4.5, q, 0, 0.4]);
  else
    g.pend.push([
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

export function role(g: Game, u: Unit, dt: number): boolean {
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
    perched(g, u, dt, d, a, live);
    return true;
  }
  if (u.stun > 0) {
    u.vx *= 0.9;
    u.vy *= 0.9;
    u.st = 0;
    u.look = 0;
    if (u.kind !== "turret") g.move(u, dt);
    return true;
  }
  const see = g.w.los(u.x, u.y, p.x, p.y),
    lit = g.lit > 0 && p === g.p,
    ready = g.t > (g.m.id === "m1" ? 9 : 4);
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
        g.shoot(u, a + (random() - 0.5) * 0.12, 330, 58, 16);
        g.snd.play("mg", g.vol(u.x, u.y) * 0.7);
        u.t = ++u.way % 3 ? 0.15 : 2.1;
      }
      tread(g, u, dt);
      return true;
    }
    case "walker": {
      const b = u.buddy && !u.buddy.dead && u.buddy.stun <= 0 && u.buddy.awake ? u.buddy : null,
        flank = !!b && u.sd > 0 === ((g.t / 3.8) | 0) % 2 > 0;
      let m = a,
        v = 0,
        open = see && d < 420;
      if (flank && see) {
        const ba = atan2(b.y - p.y, b.x - p.x),
          side = Math.sign(df(ba, a + Math.PI)) || u.sd,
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
        g.shoot(u, u.aim + (random() - 0.5) * sp, 410, 80, 26, { side: 9, off: 32 });
        g.snd.play("rifle", g.vol(u.x, u.y) * 0.6);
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
      if (abs(df(u.aim, a)) > ARC && d < 260 && !u.guard) {
        u.guard = 1;
        u.lagT = max(u.lagT, 0.5);
      } else if (abs(df(u.aim, a)) < 0.3) u.guard = 0;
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
      if (!u.st && u.t <= 0 && d < 215 && see && ready && abs(df(u.aim, a)) < 0.5) {
        u.st = 1;
        u.t = 0.42;
        g.snd.play("measure", g.vol(u.x, u.y) * 0.8);
      } else if (u.st === 1 && u.t <= 0) {
        for (let i = 0; i < 7; i++)
          g.shoot(
            u,
            u.aim + (i - 3) * 0.115 + (random() - 0.5) * 0.04,
            400 + random() * 50,
            62,
            28,
            { side: 4, off: 30, range: 270 },
          );
        g.snd.play("sg", g.vol(u.x, u.y) * 0.8);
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
      const near = d < 185,
        m = near ? a + Math.PI : way(g, u, see, a, p),
        v = u.st ? 0 : near ? 46 : d > 520 || (!see && !lit) ? 52 : 0;
      drive(u, m, v, dt);
      if (u.st !== 3 || u.t > 0.3) u.aim = turn(u.aim, a, dt * TURN.tank);
      u.look += ((u.st === 1 ? 1 : 0) - u.look) * min(1, dt * 6);
      if (!u.st && u.t <= 0 && ready) {
        if (!near && d < 700 && (see || lit)) {
          u.st = 1;
          u.t = 0.55;
          g.snd.play("clamp", g.vol(u.x, u.y) * 0.8);
        } else if (near && see && abs(df(u.aim, a)) < 0.3) {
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
        g.snd.play("bz", g.vol(u.x, u.y));
        g.flash(u.x, u.y, 40, 200, 1, 0.5, 0.3, 0.2);
        g.dust(u.x, u.y, 8, 18);
        u.rec[0] = 1;
        u.st = 0;
        u.t = 4.4;
      } else if (u.st === 3 && u.t <= 0) {
        g.shoot(u, u.aim, 480, 360, 190, { splash: 50, off: 48, big: 3, range: 420 });
        g.snd.play("bz", g.vol(u.x, u.y));
        u.st = 0;
        u.t = 2.6;
      }
      tread(g, u, dt);
      return true;
    }
    case "turret": {
      const on = see && live && ready;
      if (!u.st) {
        const goal = u.guard + sin(g.t * 0.55 + u.ox) * 0.5;
        u.aim = turn(u.aim, goal, dt * 1.1);
        if (on && ((d < EYE.r && abs(df(u.aim, a)) < EYE.h) || (lit && d < 460))) {
          u.st = 1;
          u.t = 0.55;
          u.way = 0;
          u.look = 0;
          g.tip = "zone";
          g.snd.play("alert", g.vol(u.x, u.y) * 0.8);
        }
        return true;
      }
      u.aim = turn(u.aim, a, dt * TURN.turret);
      u.look = on && d < 450 ? 0 : u.look + dt;
      if (u.look > 1.6) {
        u.st = 0;
        return true;
      }
      if (u.t <= 0 && on && abs(df(u.aim, a)) < 0.22 && d < 450) {
        g.shoot(u, u.aim + (random() - 0.5) * (lit ? 0.03 : 0.1), 430, 78, 24, {
          side: u.way % 2 ? 4 : -4,
          off: 32,
        });
        g.snd.play("rifle", g.vol(u.x, u.y) * 0.6);
        u.t = ++u.way % 6 ? 0.15 : 1.8;
      }
      return true;
    }
  }
  return false;
}
/** 撃つ側が画面に映っているか。映っていない相手からは撃たれない */
const onView = (g: Game, u: Unit) => {
  const r = g.ren;
  if (!r) return true;
  const [x, y] = r.toScreen(u.x, u.y, u.z);
  return x > 24 && y > 40 && x < r.w - 24 && y < r.h - 10;
};
/** 屋根の狙撃手。一発ごとに別の屋根へ跳ぶ。足場が崩れれば落ちる */
function perched(g: Game, u: Unit, dt: number, d: number, a: number, live: boolean) {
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
    g.sparks(u.x, u.y, u.z, 8, 0, TAU, true);
  }
  if (u.st === 4) {
    u.vy2 = (u.vy2 || 0) + 620 * dt;
    u.z -= u.vy2 * dt;
    if (u.z > 0) return;
    u.z = 0;
    u.st = 0;
    u.t = 2.5;
    g.dust(u.x, u.y, 8, 18);
    g.snd.play("slab", g.vol(u.x, u.y) * 0.8);
    if (!g.w.onDeck(u.x, u.y)) {
      sink(g, u);
      return;
    }
    u.stag = 0;
    g.hurt(u, 130, 1e6, u.x + 6, u.y, p);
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
      g.dust(u.x, u.y, 4, 12);
      g.snd.play("step", g.vol(u.x, u.y) * 2);
    }
    return;
  }
  if (u.stun > 0) {
    u.st = 0;
    u.vx *= 0.9;
    u.vy *= 0.9;
    if (!u.perch) g.move(u, dt);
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
      g.dust(u.x, u.y, 4, 12);
      g.snd.play("dash", g.vol(u.x, u.y) * 0.7);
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
      g.hitB(hit[1], 200);
      g.dig(u.x + c * (L + 5), u.y + s * (L + 5), 13, 200);
    }
    for (let i = 0; i < 9; i++) {
      const k = ((i + 0.5) / 9) * L;
      g.part(2, u.x + c * k, u.y + s * k, u.z + 20 - u.z * min(1, k / max(60, d)), {
        len: L / 18 + 3,
        wid: 3.6,
        rot: u.aim,
        max: 0.2,
        r: 1,
        g: 0.3,
        b: 0.16,
        drag: 0,
      });
      g.flash(u.x + c * k, u.y + s * k, 20, 90, 1, 0.3, 0.16, 0.14);
    }
    if (f > 0 && f < L + p.r + 8 && q < p.r + 5) g.hurt(p, 520, 170, u.x, u.y, u);
    else if (f > 0 && q < 78 && p === g.p && g.dashAgo < 0.5) juke(g, 240);
    g.snd.play("snipe", max(0.3, g.vol(u.x, u.y)));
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
  if (see && onView(g, u)) {
    u.look = 0;
    if (u.t <= 0 && g.t > 4) {
      u.st = 1;
      u.t = 1.45;
      g.tip = u.perch ? "perch" : "";
      g.snd.play("alert", max(0.4, g.vol(u.x, u.y)));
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

// ================= 蹴り =================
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
    if (abs(df(A, atan2(u.y - p.y, u.x - p.x))) > 1.3) continue;
    // 飛ばす先に敵がいれば、少しだけそちらへ寄せる
    let bs = 0.5;
    const A0 = A;
    for (const q of g.u)
      if (q !== u && q.team === 1 && !q.dead && !q.perch && q.kind !== "drone") {
        const l = hypot(q.x - u.x, q.y - u.y),
          e = atan2(q.y - u.y, q.x - u.x),
          k = abs(df(A0, e));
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
    g.ring(u.x, u.y, 64, 1, 0.95, 0.9);
    g.dust(u.x, u.y, 6, 14);
    g.sparks(u.x, u.y, 22, 12, A, 0.8, false);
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
      g.ring(u.x, u.y, 56, 1, 0.9, 0.8);
      g.hurt(u, hp, 0, u.x - c * 9, u.y - s * 9, g.p);
    };
  for (let i = 0; i < 2; i++) {
    u.x += (c * v * dt) / 2;
    u.y += (s * v * dt) / 2;
    if (random() < 0.5) g.dust(u.x, u.y, 1, 9, 0.4);
    if (!g.w.onDeck(u.x, u.y)) {
      sink(g, u);
      return;
    }
    g.tanksAt(u.x, u.y, 16, 99);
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
        g.sparks(o.x, o.y, 24, 16, u.fa, 1.4, false);
        g.src = "nata";
        g.hurt(o, 380, 330, u.x, u.y, g.p);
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
      g.hitB(b, 620);
      g.dig(u.x + c * (u.r + 6), u.y + s * (u.r + 6), 26, 255);
      g.chips(u.x, u.y, 24, 8, 180);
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
  g.ring(p.x, p.y, k > 150 ? 62 : 42, 0.8, 0.95, 1);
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
        g.part(2, q.x + 30 * q.t, q.y - 20 * q.t, 24 + q.t * 1500, {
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
    g.boom(q.x, q.y, 10, 64);
    g.splash(q.x, q.y, q.s, 320, 170, 1, q.own);
    g.shake += 4 * g.vol(q.x, q.y);
    if (l > q.s && l < q.s + 60 && g.dashAgo < 0.45) juke(g, 240);
  }
  g.rain = g.rain.filter((q) => q.t > 0);
}
/** 損傷の決まり。盾の向き、砲台の背中、武器の役割 */
export function wound(
  g: Game,
  u: Unit,
  d: number,
  imp: number,
  x: number,
  y: number,
): [number, number] {
  if (u.sp || u.kind === "sit" || u.kind === "plow") return [d, imp];
  const w = g.src,
    side = abs(df(u.aim, atan2(y - u.y, x - u.x))),
    mel = MELEE.has(w);
  if (GUN.has(w)) imp *= 0.7;
  if (mel) {
    imp *= 1.35;
    if (u.stun <= 0 && u.poise < 1e8) d *= 0.62;
  }
  if (MIS.has(w) && u.poise < 1e4 && u.kind !== "drone") {
    if (u.st === 1 || (u.st === 3 && u.kind === "tank")) {
      u.st = u.kind === "turret" ? 1 : 0;
      u.t = max(u.t, 1.4);
      g.ring(u.x, u.y, 34, 1, 1, 1);
    } else u.t = max(u.t, 0.7);
  }
  if (u.stun <= 0 && u.kind === "shield") {
    if (side < ARC && w !== "nata" && w !== "hg" && w !== "ray") {
      g.sparks(x, y, 20, 3, u.aim, 2, false);
      if (!mel) {
        g.tip = "guard";
        d *= 0.16;
        imp *= 0.5;
      } else {
        d *= 0.3;
        g.snd.play("clash", 0.5);
      }
    } else {
      d *= 1.3;
      imp *= 1.7;
    }
  }
  if (u.stun <= 0 && u.kind === "turret" && side > 1.9) {
    d *= 2;
    imp *= 1.6;
  }
  return [d, imp];
}
/** 盾の板は体より広く、後ろの味方への弾も止める */
export const plate = (u: Unit, x: number, y: number, pad: number) => {
  const c = cos(u.aim),
    s = sin(u.aim),
    dx = x - u.x,
    dy = y - u.y,
    f = dx * c + dy * s,
    q = -dx * s + dy * c;
  return f > 4 && f < 22 + pad && abs(q) < 31;
};

/** 床に描く扇と輪。暗い縁を敷いて、雪の上でも読めるようにする */
export function fan(
  r: Renderer,
  x: number,
  y: number,
  a: number,
  h: number,
  L: number,
  k: number,
  C: [number, number, number],
) {
  const seg = (X: number, Y: number, l: number, q: number) => {
    r.addSpr(4, X, Y, 1.5, l, 2, q, 0.16, 0.06, 0.03, k * 0.6);
    r.addSpr(5, X, Y, 2, l, 1.3, q, ...C, k);
  };
  for (const e of [-h, h])
    seg(x + (cos(a + e) * (L + 22)) / 2, y + (sin(a + e) * (L + 22)) / 2, (L - 22) / 2, a + e);
  for (let i = 0; i <= 10; i++) {
    const q = a - h + (i / 10) * h * 2;
    seg(x + cos(q) * L, y + sin(q) * L, (L * h) / 10, q + 1.571);
  }
}
export function loop(
  r: Renderer,
  x: number,
  y: number,
  s: number,
  w: number,
  k: number,
  C: [number, number, number],
) {
  const n = max(16, (s * 0.5) | 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      X = x + cos(a) * s,
      Y = y + sin(a) * s,
      l = ((s * Math.PI) / n) * 1.04;
    r.addSpr(4, X, Y, 1.5, l, w * 1.5, a + 1.571, 0.16, 0.05, 0.03, k * 0.7);
    r.addSpr(5, X, Y, 2, l, w, a + 1.571, ...C, k);
  }
}

// ================= 前ぶれ。赤い線はまっすぐ、赤い輪はそこに落ちる =================
export function draw(g: Game, r: Renderer) {
  const p = g.p,
    R: [number, number, number] = [1, 0.15, 0.08],
    ln = (x: number, y: number, a: number, L: number, w: number, k: number, z = 2) => {
      r.addSpr(
        4,
        x + (cos(a) * L) / 2,
        y + (sin(a) * L) / 2,
        z - 0.5,
        L / 2,
        w * 1.5,
        a,
        0.16,
        0.02,
        0.02,
        k * 0.8,
      );
      r.addSpr(5, x + (cos(a) * L) / 2, y + (sin(a) * L) / 2, z, L / 2, w, a, ...R, k);
    };
  const ring = (x: number, y: number, s: number, w: number, k: number, C = R) => {
    const n = max(16, (s * 0.5) | 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      r.addSpr(
        4,
        x + cos(a) * s,
        y + sin(a) * s,
        1.5,
        ((s * Math.PI) / n) * 1.04,
        w * 1.5,
        a + 1.571,
        0.16,
        0.02,
        0.02,
        k * 0.8,
      );
      r.addSpr(
        5,
        x + cos(a) * s,
        y + sin(a) * s,
        2,
        ((s * Math.PI) / n) * 1.04,
        w,
        a + 1.571,
        ...C,
        k,
      );
    }
  };
  for (const q of g.rain) {
    const k = 1 - q.t / q.max;
    const next = !g.rain.some((o) => o.own === q.own && o.t < q.t);
    ring(q.x, q.y, q.s, next ? 2.1 : 1.1, next ? 1 : 0.5);
    if (next) {
      ring(q.x, q.y, max(3, q.s * k), 1.6, 0.9);
      r.addLight(q.x, q.y, 8, 100, 0.3 * k, 0.03, 0.02);
    }
  }
  if (g.lit > 0) ring(p.x, p.y, 27, 1.3, 0.9);
  for (const u of g.u) {
    if (
      u.dead ||
      u.team !== 1 ||
      !r.vis(u.x, u.y, 460) ||
      (g.alt && !u.awake && g.alt.kind === "sneak") ||
      g.alt?.frozen.has(u)
    )
      continue;
    const c = cos(u.aim),
      s = sin(u.aim);
    if (u.kind === "drone" && u.look > 0.02) {
      const L = hypot(p.x - u.x, p.y - u.y),
        a = atan2(p.y - u.y, p.x - u.x),
        k = u.look;
      for (const e of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const q = (i + 0.5) / 5,
            w = e * q * (30 - k * 8);
          r.addSpr(
            5,
            u.x + cos(a) * L * q - sin(a) * w,
            u.y + sin(a) * L * q + cos(a) * w,
            40 - 38 * q,
            L / 10,
            0.9,
            a,
            1,
            0.45,
            0.34,
            0.22 + k * 0.4,
          );
        }
      r.addLight(p.x, p.y, 16, 80, 0.26 * k, 0.08 * k, 0.05 * k);
    } else if (u.kind === "walker" && u.st)
      ln(u.x + c * 34 - s * 9, u.y + s * 34 + c * 9, u.aim, 150, 1.1, 0.75, 14);
    else if (u.kind === "shield" && u.stun <= 0) {
      for (let i = -4; i <= 4; i++) {
        const a = u.aim + (i * ARC) / 4.5;
        r.addSpr(
          5,
          u.x + cos(a) * 45,
          u.y + sin(a) * 45,
          2,
          4.4,
          1.3,
          a + 1.571,
          0.92,
          0.9,
          0.86,
          0.5,
        );
      }
      if (u.st === 1)
        for (const e of [-0.36, 0.36])
          ln(u.x + cos(u.aim + e) * 34, u.y + sin(u.aim + e) * 34, u.aim + e, 210, 1.5, 0.85);
    } else if (u.kind === "tank" && u.st === 3)
      for (const e of [-7, 7])
        ln(u.x + c * 46 - s * e, u.y + s * 46 + c * e, u.aim, 330, 1.7, u.t < 0.3 ? 1 : 0.6);
    else if (u.kind === "turret" && u.stun <= 0) {
      const on = u.st === 1,
        h = on ? 0.2 : EYE.h,
        k = on ? 0.7 : 0.42;
      for (const e of [-h, h])
        ln(u.x + cos(u.aim + e) * 26, u.y + sin(u.aim + e) * 26, u.aim + e, EYE.r - 26, 1.3, k);
      const n = on ? 4 : 11;
      for (let i = 0; i <= n; i++) {
        const a = u.aim - h + (i / n) * h * 2;
        r.addSpr(
          5,
          u.x + cos(a) * EYE.r,
          u.y + sin(a) * EYE.r,
          2,
          ((EYE.r * h) / n) * 0.72,
          1.3,
          a + 1.571,
          ...R,
          k,
        );
      }
    } else if (u.kind === "sniper" && u.st === 1) {
      const L = 820 * thru(u.perch, () => g.w.ray(u.x, u.y, u.x + c * 820, u.y + s * 820))[0],
        D = max(60, hypot(p.x - u.x, p.y - u.y)),
        k = u.t < 0.38 ? ((g.t * 24) % 1 > 0.5 ? 1 : 0.3) : 0.6;
      for (let i = 0; i < 14; i++) {
        const q = ((i + 0.5) / 14) * L;
        r.addSpr(
          2,
          u.x + c * q,
          u.y + s * q,
          u.z + 20 - u.z * min(1, q / D),
          L / 27,
          4.4,
          u.aim,
          ...R,
          k,
        );
      }
      ln(u.x + c * D * 0.55, u.y + s * D * 0.55, u.aim, D * 0.4, 2.6, k);
      ring(p.x, p.y, 20 + (46 * max(0, u.t)) / 1.45, 2, 0.9);
    }
  }
}
/** 増援を、役割の合う組に分ける */
export function squads(list: FoeKind[]): FoeKind[][] {
  const l = [...list],
    out: FoeKind[][] = [],
    take = (k: FoeKind) => {
      const i = l.indexOf(k);
      return i < 0 ? null : l.splice(i, 1)[0];
    };
  while (l.length) {
    const q: FoeKind[] = [],
      big = take("tank") || take("sniper") || take("plow");
    if (big) {
      q.push(big);
      const s = big === "tank" ? take("shield") : null;
      if (s) q.push(s);
    } else {
      const s = take("shield");
      if (s) q.push(s);
      for (let i = 0; i < 2; i++) {
        const w = take("walker");
        if (w) q.push(w);
      }
    }
    const d = take("drone");
    if (d) q.push(d);
    if (!q.length) {
      const first = l.shift();
      if (first) q.push(first);
    }
    out.push(q);
  }
  return out;
}
/** 相方のいない歩兵を、近い者どうしで組ませる */
export function mate(g: Game) {
  const l = g.u.filter(
    (u) => u.kind === "walker" && !u.dead && u.team === 1 && !(u.buddy && !u.buddy.dead),
  );
  for (const a of l) {
    if (a.buddy && !a.buddy.dead) continue;
    let b: Unit | null = null,
      bs = 260;
    for (const q of l)
      if (q !== a && !(q.buddy && !q.buddy.dead)) {
        const d = hypot(q.x - a.x, q.y - a.y);
        if (d < bs) {
          bs = d;
          b = q;
        }
      }
    if (b) bond(a, b);
  }
}
/** 二つ目の任務の置き方。一組ずつ、解き方の違う相手を置く */
export function convoy(g: Game) {
  // 一組ごとに間を空けて来る。二機組、盾、屋根の狙撃の順に覚えられる
  const T = [0, 170, 760, 930, 1560].map((q) =>
    g.spawn("truck", -60 - q, 300, { aim: 0, way: 1, awake: true }),
  );
  const by = (k: "walker" | "drone" | "shield", i: number, dx: number, dy: number) => {
    const parent = itemAt(T, i);
    return g.spawn(k, parent.x + dx, 300 + dy, { parent, aim: 0 });
  };
  bond(by("walker", 0, 60, -34), by("walker", 0, 60, 34));
  by("drone", 1, 0, 40);
  by("shield", 2, 40, 44);
  by("drone", 3, 0, 40);
  g.at("turret", 1010, 390, 24, { guard: -1.9, aim: -1.9 });
  bond(by("walker", 4, 60, -34), by("walker", 4, 60, 34));
  by("drone", 4, 0, 40);
  g.at("sniper", 1090, 560, 40);
  g.at("turret", 1990, 860, 30, { guard: -1.2, aim: -1.2 });
  g.at("drone", 2000, 1180, 50);
}
/** 追手。盾に守られた戦車と、屋根の狙撃に守られた二機。二組に分けて来る */
export function chase(g: Game, n: number) {
  const p = g.p,
    a = g.R() * TAU;
  let bx = 1200,
    by = 1200;
  for (let i = 0; i < 24; i++) {
    const q = a + (i / 24) * TAU,
      x = p.x + cos(q) * 600,
      y = p.y + sin(q) * 600;
    if (x > 120 && y > 120 && x < 2280 && y < 2280 && g.w.free(x, y, 40)) {
      bx = x;
      by = y;
      break;
    }
  }
  const o = { awake: true },
    rest = g.foes().filter((u) => !u.dead).length;
  if (!n) {
    if (rest < 3) g.at("tank", bx, by, 30, o);
    if (rest < 5) g.at("shield", bx, by, 70, o);
    g.at("drone", bx, by, 60, o);
  } else {
    bond(g.at("walker", bx, by, 40, o), g.at("walker", bx, by, 80, o));
    g.at("sniper", bx, by, 60, o);
    g.at("drone", bx, by, 60, o);
    g.cut();
    g.say("ツグミ", "もう一組来る。屋根の上にもいるよ。");
  }
  g.snd.play("alert");
}
