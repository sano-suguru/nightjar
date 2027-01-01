import { itemAt } from "../../core/collections";
import { angleDelta, clamp, TAU, turn } from "../../core/geometry";
import { damageUnit } from "../combat/damage";
import { moveUnit } from "../combat/mech";
import { damageBuilding, digGround } from "../combat/terrain";
import { fireBeam, fireShot } from "../combat/weapons";
import { dust, explosion, particle, shockRing, volumeAt } from "../effects";
import { FOE, type Unit } from "../entities";
import type { BattleView, Game } from "../game";
import { spawnEnemy } from "../units";
import { role } from "./roles";

export function updateEnemy(game: Game, u: Unit, dt: number, view: BattleView) {
  if (u.kind === "player" || u.kind === "ace") return;
  const f = FOE[u.kind],
    core = game.core && !game.core.dead ? game.core : null;
  let t: Unit = game.p;
  if (u.obj && core && Math.hypot(game.p.x - u.x, game.p.y - u.y) > 170) t = core;
  if (game.p.dead && core) t = core;
  const dx = t.x - u.x,
    dy = t.y - u.y,
    d = Math.hypot(dx, dy),
    a = Math.atan2(dy, dx);
  if (!u.awake && !game.alt?.still(u) && Math.hypot(game.p.x - u.x, game.p.y - u.y) < 520)
    u.awake = true;
  u.rec[0] = Math.max(0, u.rec[0] - dt * 7);
  u.t -= dt * (game.cond.includes("elite") && u.kind !== "siren" ? 1.4 : 1);
  u.t2 -= dt;
  if (u.kind === "truck") {
    if (u.team === 0) return;
    const w = itemAt(game.route, u.way);
    const q = Math.atan2(w[1] - u.y, w[0] - u.x);
    u.leg = u.aim = turn(u.leg, q, dt * 2.4);
    const v = f.spd * (u.hp < u.max * 0.5 ? 0.8 : 1);
    u.vx = Math.cos(q) * v;
    u.vy = Math.sin(q) * v;
    moveUnit(game, u, dt);
    u.phase += dt * 4;
    u.walk += v * dt;
    if (u.walk > 7) {
      u.walk = 0;
      for (const k of [-9, 9])
        game.groundMarks.push([u.x - Math.sin(q) * k, u.y + Math.cos(q) * k, 4.5, 3, q, 0, 0.4]);
    }
    if (Math.hypot(w[0] - u.x, w[1] - u.y) < 8 && ++u.way >= game.route.length) {
      u.dead = true;
      game.lost++;
    }
    return;
  }
  if (u.kind === "siren") {
    if (u.t <= 0) {
      u.t = 5.5;
      game.snd.play("alert", Math.max(0.35, volumeAt(game, u.x, u.y)));
      shockRing(game, u.x, u.y, 150, 1, 0.2, 0.1);
      if (game.u.filter((q) => q.kind === "drone" && !q.dead).length < 5)
        for (let i = 0; i < 2; i++) {
          const angle = Math.random() * TAU;
          spawnEnemy(
            game,
            "drone",
            clamp(u.x + Math.cos(angle) * 240, 40, 2360),
            clamp(u.y + Math.sin(angle) * 240, 40, 2360),
            { awake: true },
          );
        }
    }
    return;
  }
  if (u.kind === "plow") {
    updatePlow(game, u, dt, d, a);
    return;
  }
  if (u.kind === "dummy") {
    u.stun = Math.max(0, u.stun);
    return;
  }
  if (u.kind === "crowd" || u.kind === "core" || u.kind === "gen") return;
  if (u.drop > 0 && u.kind !== "wturret" && u.kind !== "whale" && u.kind !== "gill") {
    u.vy2 = (u.vy2 || 0) + 900 * dt;
    u.drop -= u.vy2 * dt;
    if (u.drop <= 0) {
      u.drop = 0;
      game.snd.play("slab", volumeAt(game, u.x, u.y) * 0.5);
      dust(game, u.x, u.y, 6, 16);
      game.shake += 2;
    }
    return;
  }
  if (u.kind === "survey" || u.kind === "link" || u.kind === "sit") {
    updateSpecialEnemy(game, u, dt);
    return;
  }
  if (u.kind === "whale" || u.kind === "gill") return;
  if (u.kind === "wturret") {
    if (
      u.drop > 0 ||
      game.u.filter(
        (o) =>
          o.kind === "wturret" &&
          !o.dead &&
          o !== u &&
          Math.hypot(o.x - game.p.x, o.y - game.p.y) < d,
      ).length > 1
    )
      return;
    u.aim = turn(u.aim, a, dt * 1.7);
    if (u.t <= 0 && d < f.rng && Math.abs(angleDelta(u.aim, a)) < 0.16 && !game.p.dead) {
      fireShot(game, u, u.aim, 400, 96, 34, { big: 1, side: u.wd ? 8 : -8, off: 44, z: 20 });
      u.wd = u.wd ? 0 : 1;
      game.snd.play("rifle", volumeAt(game, u.x, u.y) * 0.8);
      u.t = ++u.way % 5 ? 0.22 : 2.5 + Math.random();
    }
    return;
  }
  if (game.nu && role(game, u, dt, view)) return;
  if (u.stun > 0) {
    u.vx *= 0.9;
    u.vy *= 0.9;
    moveUnit(game, u, dt);
    return;
  }
  const esc = u.parent && !u.parent.dead ? u.parent : null;
  const fight = u.awake && (d < 640 || u.obj || !esc) && !(t === game.p && game.p.dead);
  const fly = u.kind === "drone",
    see = fly || (fight && game.w.los(u.x, u.y, t.x, t.y));
  let ma = 0,
    mv = 0;
  const R = f.rng + (t === core ? 40 : 0);
  if (!fight) {
    if (esc && Math.hypot(esc.x - u.x, esc.y - u.y) > 80) {
      ma = Math.atan2(esc.y + u.sd * 40 - u.y, esc.x - u.x);
      mv = 0.9;
    } else {
      u.aim += dt * 0.3 * u.sd;
    }
  } else if (!see) {
    ma = game.w.dir(t === core ? game.fC : game.fP, u.x, u.y, t.x, t.y);
    mv = 1;
  } else {
    if (u.t2 <= 0) {
      u.t2 = 1.2 + Math.random() * 1.6;
      if (Math.random() < 0.5) u.sd *= -1;
    }
    ma = d > R + 30 ? a + u.sd * 0.4 : d < R * 0.55 ? a + Math.PI - u.sd * 0.5 : a + u.sd * 1.57;
    mv = d > R + 30 ? 1 : 0.55;
    if (u.kind === "sniper" && u.st === 1) mv = 0;
    if (u.kind === "shield") {
      ma = a;
      mv = d > 70 ? 1.15 : 0;
    }
  }
  if (!f.spd) mv = 0;
  const k = 1 - Math.exp(-dt * 5);
  u.vx += (Math.cos(ma) * f.spd * mv - u.vx) * k;
  u.vy += (Math.sin(ma) * f.spd * mv - u.vy) * k;
  for (const o of game.u)
    if (o !== u && !o.dead && (o.kind === "drone") === fly && o.kind !== "wturret") {
      const ex = u.x - o.x,
        ey = u.y - o.y,
        l = Math.hypot(ex, ey),
        m = u.r + o.r;
      if (l < m && l > 0.01) {
        u.x += (ex / l) * (m - l) * 0.4;
        u.y += (ey / l) * (m - l) * 0.4;
      }
    }
  moveUnit(game, u, dt);
  const v = Math.hypot(u.vx, u.vy);
  if (v > 8) {
    u.leg = turn(u.leg, Math.atan2(u.vy, u.vx), dt * 5);
    u.phase += v * dt * 0.06;
    u.walk += v * dt;
    if (!fly && u.walk > 16) {
      u.walk = 0;
      u.stepN++;
      const q = u.leg,
        s = u.kind === "tank" ? 0 : u.stepN % 2 ? 7 : -7;
      if (s) game.groundMarks.push([u.x - Math.sin(q) * s, u.y + Math.cos(q) * s, 5, 3, q, 0, 0.5]);
      else
        for (const g of [-14, 14])
          game.groundMarks.push([u.x - Math.sin(q) * g, u.y + Math.cos(q) * g, 9, 4.5, q, 0, 0.4]);
    }
  }
  if (!fight || game.t < (game.m.id === "m1" ? 9 : 4)) return;
  const T =
    u.kind === "tank"
      ? 1.7
      : u.kind === "sniper" && u.t < 0.38 && u.st === 1
        ? 0.15
        : u.kind === "shield"
          ? 2.2
          : 5;
  const lead = u.kind === "sniper" ? 0 : (0.35 * d) / 400;
  const la = Math.atan2(dy + t.vy * lead, dx + t.vx * lead);
  u.aim = turn(u.aim, la, dt * T);
  const on = Math.abs(angleDelta(u.aim, la)) < 0.2,
    vol = volumeAt(game, u.x, u.y);
  if (u.kind === "sniper" && u.st === 1) {
    if (!see) {
      u.st = 0;
      u.t = 1.5;
      return;
    }
    if (u.t <= 0) {
      fireBeam(game, u, u.x + Math.cos(u.aim) * 46, u.y + Math.sin(u.aim) * 46, u.aim, {
        range: 800,
        dmg: 560,
        imp: 170,
        vis: "laser",
      });
      game.snd.play("snipe", Math.max(0.3, vol));
      u.rec[0] = 1;
      u.st = 0;
      u.t = 3 + Math.random();
    }
    return;
  }
  if (!see || u.t > 0 || d > R + 120 || !on) return;
  const spr = (Math.random() - 0.5) * 0.11;
  switch (u.kind) {
    case "drone":
      fireShot(game, u, u.aim + spr, 330, 62, 16);
      game.snd.play("mg", vol * 0.7);
      u.t = ++u.way % 3 ? 0.15 : 1.8 + Math.random();
      break;
    case "walker":
      fireShot(game, u, u.aim + spr, 400, 82, 26, { side: 11, off: 28 });
      game.snd.play("rifle", vol * 0.6);
      u.t = ++u.way % 4 ? 0.19 : 1.9 + Math.random();
      break;
    case "turret":
      fireShot(game, u, u.aim + spr * 0.6, 430, 78, 24, { side: u.way % 2 ? 3.4 : -3.4, off: 30 });
      game.snd.play("rifle", vol * 0.6);
      u.t = ++u.way % 6 ? 0.15 : 2;
      break;
    case "shield":
      if (d > 210) return;
      for (let i = 0; i < 6; i++)
        fireShot(game, u, u.aim + (Math.random() - 0.5) * 0.5, 380 + Math.random() * 90, 62, 26, {
          side: 11,
          range: 260,
        });
      game.snd.play("sg", vol * 0.8);
      u.t = 2.1;
      break;
    case "tank":
      fireShot(game, u, u.aim, 350, 400, 190, {
        splash: 62,
        off: 44,
        big: 3,
        range: Math.max(120, d - 20),
      });
      game.snd.play("bz", vol);
      u.t = 3.6 + Math.random();
      break;
    case "sniper":
      if (d > 700) return;
      u.st = 1;
      u.t = 1.45;
      game.snd.play("alert", Math.max(0.4, vol));
      break;
  }
}

/** 砕氷車: 向きを決め、まっすぐ突っ込む。建物に当たると、自分も崩れる */
function updatePlow(game: Game, u: Unit, dt: number, d: number, a: number) {
  u.phase += Math.hypot(u.vx, u.vy) * dt * 0.02 + dt * 0.4;
  if (u.stun > 0) {
    u.st = 0;
    u.vx *= 0.9;
    u.vy *= 0.9;
    moveUnit(game, u, dt);
    u.t = Math.max(u.t, 1);
    return;
  }
  const f = FOE.plow;
  if (u.st === 2) {
    const c = Math.cos(u.leg),
      s = Math.sin(u.leg);
    u.vx = c * 560;
    u.vy = s * 560;
    game.shake = Math.max(game.shake, 3 * volumeAt(game, u.x, u.y));
    if (Math.random() < dt * 50) dust(game, u.x - c * 34, u.y - s * 34, 2, 18, 0.5);
    const fx = u.x + c * 50,
      fy = u.y + s * 50,
      b =
        game.w.at(fx, fy, 14) ||
        game.w.at(fx - s * 34, fy + c * 34, 14) ||
        game.w.at(fx + s * 34, fy - c * 34, 14);
    if (b && b.prop === 0) {
      game.hv = [c, s];
      damageBuilding(game, b, 4000);
      u.st = 0;
      u.t = 2.6;
      u.vx = u.vy = 0;
      u.stag = 0;
      u.stun = 3.6;
      game.shake += 8;
      game.snd.play("stun", 0.9);
      shockRing(game, u.x, u.y, 90, 1, 1, 1);
      game.tip = "break";
      return;
    }
    if (b) damageBuilding(game, b, 999);
    const K = game.core;
    if (K && !K.dead && Math.hypot(K.x - fx, K.y - fy) < K.r + 26) {
      damageUnit(game, K, 3000, 0, fx, fy, u);
      explosion(game, fx, fy, 20, 70);
      u.st = 0;
      u.t = 2.2;
      u.vx = -c * 200;
      u.vy = -s * 200;
      u.stun = 4.2;
      game.say("ツグミ", "熱源に当たった! 動けないうちに!");
      return;
    }
    const p = game.p;
    if (!p.dead && u.look <= 0) {
      const dx = p.x - u.x,
        dy = p.y - u.y,
        fw = dx * c + dy * s,
        q = -dx * s + dy * c;
      if (fw > -20 && fw < 66 && Math.abs(q) < 56 && p.dashT <= 0) {
        u.look = 1;
        damageUnit(game, p, 780, 340, u.x, u.y, u);
        p.vx = -s * Math.sign(q || 1) * 420 + c * 200;
        p.vy = c * Math.sign(q || 1) * 420 + s * 200;
        p.dashT = 0.14;
      }
    }
    const ox = u.x,
      oy = u.y;
    moveUnit(game, u, dt);
    if (
      u.t <= 0 ||
      Math.hypot(u.x - ox, u.y - oy) < 1.5 ||
      u.x < 60 ||
      u.y < 60 ||
      u.x > 2340 ||
      u.y > 2340
    ) {
      u.st = 0;
      u.t = 1.9;
      u.vx = u.vy = 0;
    }
    u.walk += 560 * dt;
    if (u.walk > 20) {
      u.walk = 0;
      for (const k of [-25, 25])
        game.groundMarks.push([u.x - s * k, u.y + c * k, 12, 7, u.leg, 0, 0.6]);
    }
    return;
  }
  if (u.st === 1) {
    u.vx *= 0.8;
    u.vy *= 0.8;
    if (u.obj && game.core) a = Math.atan2(game.core.y - u.y, game.core.x - u.x);
    if (u.t > 0.45) u.leg = turn(u.leg, a, dt * 2.2);
    u.aim = u.leg;
    if (u.t <= 0) {
      u.st = 2;
      u.t = 1.7;
      u.look = 0;
      game.snd.play("dash", 1.2);
    }
    return;
  }
  const G = u.obj && game.core && !game.core.dead ? game.core : game.p;
  a = Math.atan2(G.y - u.y, G.x - u.x);
  d = Math.hypot(G.x - u.x, G.y - u.y);
  const see = G !== game.p || game.w.los(u.x, u.y, G.x, G.y),
    ma = game.w.los(u.x, u.y, G.x, G.y)
      ? a
      : game.w.dir(G === game.p ? game.fP : game.fC, u.x, u.y, G.x, G.y);
  u.leg = turn(u.leg, ma, dt * 1.5);
  u.aim = u.leg;
  const v = d > 210 || !see ? f.spd * 1.5 : 20;
  u.vx = Math.cos(u.leg) * v;
  u.vy = Math.sin(u.leg) * v;
  moveUnit(game, u, dt);
  if (u.t <= 0 && see && d < 640 && Math.abs(angleDelta(u.leg, a)) < 0.5) {
    u.st = 1;
    u.t = 1.15;
    game.snd.play("alert", 0.8);
  }
}

/** 癖のある者たち */
function updateSpecialEnemy(game: Game, f: Unit, dt: number) {
  const p = game.p,
    dx = p.x - f.x,
    dy = p.y - f.y,
    d = Math.hypot(dx, dy) || 1,
    a = Math.atan2(dy, dx),
    live = !p.dead && !game.fall && !game.result;
  if (f.stun > 0) {
    f.look = 0;
    f.vx *= 0.9;
    f.vy *= 0.9;
    moveUnit(game, f, dt);
    if (f.kind === "sit") f.bl += (0.9 - f.bl) * dt * 5;
    return;
  }
  f.vx *= Math.exp(-dt * 5);
  f.vy *= Math.exp(-dt * 5);
  if (f.kind === "survey") {
    if (!f.awake) return;
    const see = game.w.los(f.x, f.y, p.x, p.y);
    f.aim = turn(f.aim, a, dt * 2.4);
    const good = d < 470 && live && see;
    let ma = d < 210 ? a + Math.PI + f.sd * 0.5 : d > 330 ? a : a + f.sd * 1.57;
    if (!see) ma = game.w.dir(game.fP, f.x, f.y, p.x, p.y);
    const v = d < 210 ? 150 : 66;
    f.vx += Math.cos(ma) * v * dt * 5;
    f.vy += Math.sin(ma) * v * dt * 5;
    if (f.t < -3) {
      f.t = 0;
      f.sd *= -1;
    }
    if (good && Math.abs(angleDelta(f.aim, a)) < 0.3) {
      const o = f.look;
      f.look += dt / 1.9;
      if (((o * 9) | 0) !== ((f.look * 9) | 0)) game.snd.play("measure", 0.5 + f.look * 0.5);
      if (f.look >= 1) {
        f.look = -0.4;
        game.marks.push({
          x: p.x + clamp(p.vx * 0.3, -110, 110),
          y: p.y + clamp(p.vy * 0.3, -110, 110),
          t: 0.74,
          s: 25,
        });
        game.snd.play("alert", 0.5);
      }
    } else f.look = Math.max(Math.min(f.look, 0), f.look - dt * 1.4);
    f.phase += Math.hypot(f.vx, f.vy) * dt * 0.05;
  } else if (f.kind === "link") {
    if (!f.mate) {
      f.stun = 1;
      return;
    }
    if (!f.awake) return;
    const m = f.mate;
    m.awake = true;
    f.aim = turn(f.aim, a, dt * 3);
    if (f.sd > 0) {
      if (f.st === 0 && f.t <= 0 && d < 420) {
        f.st = m.st = 1;
        f.t = m.t = 0.75;
        game.snd.play("alert", 0.4);
      } else if (f.st === 1 && f.t <= 0) {
        f.st = m.st = 2;
        f.t = m.t = 1.2;
        f.way = m.way = 0;
        game.snd.play("laser", 0.6);
      } else if (f.st === 2 && f.t <= 0) {
        f.st = m.st = 0;
        f.t = m.t = 1.6 + Math.random() * 0.8;
      }
    }
    const s = f.sd,
      base = Math.atan2(m.y - f.y, m.x - f.x),
      cx = (f.x + m.x) / 2,
      cy = (f.y + m.y) / 2,
      to = Math.atan2(p.y - cy, p.x - cx),
      cd = Math.hypot(p.x - cx, p.y - cy),
      adv = f.st === 2 ? 300 : cd - (f.st === 0 ? 170 : 0),
      spd = f.st === 2 ? 300 : f.st === 1 ? 20 : 105,
      pa = f.st === 2 ? (s > 0 ? base : base + Math.PI) : to + 1.57,
      gx = cx + Math.cos(to) * adv - Math.cos(pa) * 125 * s,
      gy = cy + Math.sin(to) * adv - Math.sin(pa) * 125 * s,
      gd = Math.hypot(gx - f.x, gy - f.y);
    let ga = Math.atan2(gy - f.y, gx - f.x);
    if (f.st === 0 && d > 300) ga = game.w.dir(game.fP, f.x, f.y, p.x, p.y);
    if (gd > 8 && live) {
      f.vx += Math.cos(ga) * spd * dt * 5;
      f.vy += Math.sin(ga) * spd * dt * 5;
    }
    f.phase += Math.hypot(f.vx, f.vy) * dt * 0.06;
    f.look = f.st === 2 ? 1 : f.st === 1 ? 0.5 : 0;
    if (f.st === 2 && s > 0 && live && !f.way) {
      const ex = m.x - f.x,
        ey = m.y - f.y,
        u = clamp((dx * ex + dy * ey) / (ex * ex + ey * ey), 0, 1);
      if (p.dashT <= 0 && Math.hypot(f.x + ex * u - p.x, f.y + ey * u - p.y) < 13) {
        f.way = 1;
        game.cause = "継ぎ手の索";
        damageUnit(game, p, 620, 200, f.x + ex * u - p.vx * 0.01, f.y + ey * u - p.vy * 0.01, null);
      }
    }
  } else {
    f.wd = 0;
    f.guard = 1;
    if (f.st < 0) {
      f.aim = turn(f.aim, a, dt * 0.8);
      return;
    }
    const [hx, hy] = f.home,
      near = Math.hypot(p.x - hx, p.y - hy) < 290 && live,
      rage = f.hp < f.max * 0.5;
    if (f.st === 0) {
      const hd = Math.hypot(hx - f.x, hy - f.y);
      if (near) {
        f.up = Math.min(1, f.up + dt * 1.5);
        f.aim = turn(f.aim, a, dt * 4);
        if (f.up >= 1) {
          const v = d > 120 ? (rage ? 150 : 100) : 0;
          f.vx += Math.cos(a + f.sd * 0.3) * v * dt * 5;
          f.vy += Math.sin(a + f.sd * 0.3) * v * dt * 5;
          f.bl += (0.9 - f.bl) * dt * 6;
          if (f.t <= 0 && d < 190) {
            f.st = 1;
            f.t = rage ? 0.46 : 0.6;
            game.snd.play("alert", 0.3);
          }
        }
      } else if (hd > 6) {
        f.vx += ((hx - f.x) / hd) * 90 * dt * 5;
        f.vy += ((hy - f.y) / hd) * 90 * dt * 5;
      } else f.up = Math.max(0, f.up - dt * 1.2);
    } else if (f.st === 1) {
      f.aim = turn(f.aim, a, dt * 2.6);
      f.wd = clamp(1 - f.t * 1.4, 0.1, 1);
      f.bl += (-2.3 * f.sd - f.bl) * dt * 10;
      f.guard = 0;
      if (f.t <= 0) {
        f.st = 2;
        f.t = 0.3;
        f.vx = Math.cos(f.aim) * 640;
        f.vy = Math.sin(f.aim) * 640;
        game.snd.play("blade");
        f.look = 0;
      }
    } else if (f.st === 2) {
      f.wd = 1;
      f.bl += (2.2 * f.sd - f.bl) * dt * 17;
      const c = f.aim + f.bl;
      for (const l of [40, 74, 100]) {
        particle(game, 2, f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 30, {
          len: 16,
          wid: 2.4,
          rot: c + 1.57 * f.sd,
          max: 0.17,
          r: 1,
          g: 0.24,
          b: 0.12,
          drag: 0,
        });
        game.w.scar.stamp(f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 3, 30, 1);
        digGround(game, f.x + Math.cos(c) * l, f.y + Math.sin(c) * l, 14, 120);
      }
      if (d < 118 && Math.abs(angleDelta(f.aim, a)) < 1.5 && !f.look && p.dashT <= 0 && !p.mel) {
        f.look = 1;
        game.cause = "座者";
        damageUnit(game, p, 1050, 320, f.x, f.y, null);
      }
      if (f.t <= 0) {
        if (rage && f.sd * f.bl > 0 && Math.random() < 0.55 && d < 200) {
          f.st = 1;
          f.t = 0.36;
          f.sd *= -1;
        } else {
          f.st = 3;
          f.t = rage ? 0.7 : 1.05;
        }
      }
    } else if (f.st === 3) {
      f.guard = 0;
      f.bl += (0.9 - f.bl) * dt * 3;
      if (f.t <= 0) {
        f.st = 0;
        f.t = 0.5 + Math.random() * 0.6;
        f.sd = Math.random() < 0.5 ? 1 : -1;
      }
    }
  }
  const V = Math.hypot(f.vx, f.vy),
    lim = f.kind === "sit" ? 700 : 400;
  if (V > lim) {
    f.vx *= lim / V;
    f.vy *= lim / V;
  }
  moveUnit(game, f, dt);
}
