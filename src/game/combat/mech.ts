import { weaponSlots } from "../../content/equipment";
import { angleDelta, clamp, turn } from "../../core/geometry";
import { dust, explosion, flashLight, particle, shockRing, sparks, volumeAt } from "../effects";
import type { MechControl, Unit } from "../entities";
import type { Game } from "../game";
import { areaDamage, damageUnit } from "./damage";
import { fireWeapon, startSlash } from "./weapons";

export function updateMech(game: Game, u: Unit, c: MechControl, dt: number) {
  const s = u.sp;
  if (!s) throw new Error("機体の装備が未設定です");
  let mx = c.mx,
    my = c.my;
  const ml = Math.hypot(mx, my);
  u.aim = turn(u.aim, c.aim, dt * (u.stun > 0 ? 0 : 13));
  const qk = u === game.p && game.lo.legs === "yotsu" && game.still > 0.25 ? 1.3 : 1;
  for (const [i] of weaponSlots) {
    u.cd[i] = Math.max(0, u.cd[i] - dt * qk);
    u.rec[i] = Math.max(0, u.rec[i] - dt * 9);
  }
  u.dashCd -= dt;
  u.dashT -= dt;
  u.enT -= dt;
  const warm = game.w.vents.some((v) => Math.hypot(v.x - u.x, v.y - u.y) < v.r);
  const me = u === game.p;
  if (u.enT <= 0) {
    u.en = Math.min(
      s.en,
      u.en +
        s.regen *
          dt *
          (warm ? 2 : 1) *
          (u.burn ? 0.75 : 1) *
          (me && game.cond.includes("cold") ? 0.5 : 1),
    );
    if (u.burn && u.en > s.en * (me && game.lo.gen === "ro1" ? 0.28 : 0.5)) u.burn = false;
  }
  let tv = s.speed * (u.burn ? 0.8 : 1) * (me && game.alt?.kind === "quiet" ? 0.6 : 1),
    want = 0;
  if (u.stun > 0) {
    mx = my = 0;
  } else {
    if (c.dash && u.dashCd <= 0 && !u.burn && !u.mel) {
      let dx = mx,
        dy = my;
      if (ml < 0.2) {
        dx = Math.cos(u.aim);
        dy = Math.sin(u.aim);
      } else {
        dx /= ml;
        dy /= ml;
      }
      u.vx = dx * s.dash;
      u.vy = dy * s.dash;
      u.dashT = 0.17;
      u.dashCd = 0.36;
      u.en -= me && game.lo.gen === "ro3" ? 133 : 190;
      u.enT = 0.45;
      if (u.en <= 0) {
        u.en = 0;
        u.burn = true;
        if (me) vent(game);
      }
      game.snd.play("dash", volumeAt(game, u.x, u.y));
      u.boost = 1.5;
      const a = Math.atan2(-dy, -dx);
      dust(game, u.x, u.y, 6, 10, 0.5);
      for (let i = 0; i < 7; i++)
        particle(game, 2, u.x - dx * 14, u.y - dy * 14, 20, {
          vx: -dx * 260,
          vy: -dy * 260,
          len: 14,
          wid: 2.4,
          rot: a + (Math.random() - 0.5) * 0.7,
          max: 0.16,
          r: 1,
          g: 0.75,
          b: 0.6,
        });
      flashLight(game, u.x, u.y, 20, 150, 1, 0.7, 0.55, 0.16);
    } else if (c.hold && !u.burn && ml > 0.2) {
      tv *= 1.72;
      want = 1;
      if (!(game.m.type === "cross" && game.ph === 4)) {
        u.en -= (me && game.lo.legs === "kake" ? 156 : 260) * dt;
        u.enT = 0.3;
      }
      if (u.en <= 0) {
        u.en = 0;
        u.burn = true;
        if (u === game.p) {
          game.snd.play("empty");
          game.tip = "burn";
          vent(game);
        }
      }
    }
    if (u.mel) {
      const m = u.mel;
      m.t += dt;
      const pile = m.w.vis === "pile",
        D = pile ? 0.34 : 0.3;
      if (m.t < D * 0.55 && m.far) {
        const v = pile ? 460 : 640;
        if (c.tgt && !c.tgt.dead) {
          m.a = turn(m.a, Math.atan2(c.tgt.y - u.y, c.tgt.x - u.x), dt * 9);
          if (Math.hypot(c.tgt.x - u.x, c.tgt.y - u.y) < c.tgt.r + 26) m.far = false;
        }
        u.vx = Math.cos(m.a) * v;
        u.vy = Math.sin(m.a) * v;
        u.boost = 1.2;
      } else {
        u.vx *= 0.86;
        u.vy *= 0.86;
      }
      u.aim = m.a;
      if (m.t > D * 0.3) startSlash(game, u, m, pile);
      if (m.t > D) u.mel = null;
    } else if (u.dashT <= 0) {
      const k = 1 - Math.exp(-dt * 8);
      u.vx += (mx * tv - u.vx) * k;
      u.vy += (my * tv - u.vy) * k;
    }
    if (!u.mel)
      for (const [i] of weaponSlots)
        if (c.fire[i] && u.cd[i] <= 0) {
          const w = s.wp[i];
          if (w.ammo > 0 && u.ammo[i] <= 0) {
            if (u === game.p) {
              game.snd.play("empty");
              u.cd[i] = 0.4;
            }
            continue;
          }
          if (w.en && u.burn) continue;
          if (w.kind === "missile" && !c.tgt && u !== game.p) continue;
          let a = c.aim;
          const g = c.tgt;
          if (g && w.kind === "gun") {
            const d = Math.hypot(g.x - u.x, g.y - u.y),
              T =
                Math.min(0.8, d / (w.speed * (u === game.p ? 1 : 0.62))) *
                (u === game.p ? 0.95 : 0.7);
            a = Math.atan2(g.y + g.vy * T - u.y, g.x + g.vx * T - u.x);
          }
          fireWeapon(game, u, i, a, g);
          if (u.mel) break;
        }
  }
  if (u.stun > 0) {
    u.vx *= 0.9;
    u.vy *= 0.9;
  }
  u.boost += ((want || (ml > 0.75 && u.stun <= 0 ? 0.45 : 0)) - u.boost) * Math.min(1, dt * 9);
  moveUnit(game, u, dt);
  {
    const ax = (u.vx - u.pvx) / dt,
      ay = (u.vy - u.pvy) / dt,
      l = Math.hypot(ax, ay);
    u.pvx = u.vx;
    u.pvy = u.vy;
    const k = Math.min(3.4, l * 0.0021),
      gx = l > 1 ? (-ax / l) * k : 0,
      gy = l > 1 ? (-ay / l) * k : 0,
      q = 1 - Math.exp(-dt * 11);
    u.lx += (gx - u.lx) * q;
    u.ly += (gy - u.ly) * q;
    u.dv += (-u.dip * 210 - u.dv * 17) * dt;
    u.dip = clamp(u.dip + u.dv * dt, -1.2, 7.5);
    if (u.dashT > 0.13) u.dv = Math.max(u.dv, 62);
    // 踏ん張り: 速い移動から止まるとき、足が床を掻く
    const sp = Math.hypot(u.vx, u.vy),
      slow = l > 520 && ax * u.vx + ay * u.vy < 0 && sp > 90 && ml < 0.3;
    if (slow) {
      u.dv = Math.max(u.dv, 26);
      u.brk += dt;
      const d = Math.atan2(u.vy, u.vx),
        fx = Math.cos(d),
        fy = Math.sin(d);
      if (s.legs.vis !== "tank")
        for (const offset of [-8, 8]) {
          game.groundMarks.push([u.x - fy * offset, u.y + fx * offset, 9, 2.2, d, 0, 0.5]);
          if (Math.random() < dt * 40)
            sparks(game, u.x - fy * offset, u.y + fx * offset, 2, 2, d, 0.7, false);
        }
      if (Math.random() < dt * 34)
        particle(game, 0, u.x + fx * 8, u.y + fy * 8, 3, {
          vx: u.vx * 0.5,
          vy: u.vy * 0.5,
          vz: 12,
          drag: 3,
          len: 8,
          wid: 8,
          grow: 24,
          max: 0.7,
          r: 0.82,
          g: 0.84,
          b: 0.87,
          a: 0.5,
        });
    }
    if (u === game.p && u.boost > 0.75 && Math.random() < dt * 26)
      game.groundMarks.push([
        u.x - Math.cos(u.aim) * 20,
        u.y - Math.sin(u.aim) * 20,
        15,
        12,
        0,
        0.055,
        0,
      ]);
  }
  const v = Math.hypot(u.vx, u.vy);
  u.lag = turn(
    u.lag,
    v > 12 ? Math.atan2(u.vy, u.vx) + Math.PI : u.aim + Math.PI,
    dt * (v > 12 ? 7 : 3),
  );
  if (v > 12) {
    const d = Math.atan2(u.vy, u.vx),
      back = Math.abs(angleDelta(u.aim, d)) > 1.75 ? Math.PI : 0;
    u.leg = turn(u.leg, d + back, dt * 9);
    u.phase += v * dt * 0.052 * (back ? -1 : 1);
    u.walk += v * dt;
  } else {
    u.leg = turn(u.leg, u.aim, dt * 2);
    if (s.legs.vis !== "tank")
      u.phase += (Math.round(u.phase / Math.PI) * Math.PI - u.phase) * dt * 8;
  }
  if (u.walk > (s.legs.vis === "tank" ? 6 : 17)) {
    u.walk = 0;
    u.stepN++;
    const q = u.leg,
      sx = -Math.sin(q),
      sy = Math.cos(q);
    if (s.legs.vis === "tank")
      for (const k of [-12, 12])
        game.groundMarks.push([u.x + sx * k, u.y + sy * k, 4, 4.5, q, 0, 0.45]);
    else {
      const k = u.stepN % 2 ? 8 : -8;
      game.groundMarks.push([u.x + sx * k, u.y + sy * k, 6, 3.4, q, 0, 0.6]);
      if (u === game.p && u.boost < 0.8) game.snd.play("step", 0.8);
    }
  }
  if (u.boost > 0.7 && Math.random() < dt * 40)
    particle(
      game,
      0,
      u.x - Math.cos(u.leg) * 12 + (Math.random() - 0.5) * 16,
      u.y + (Math.random() - 0.5) * 16,
      3,
      {
        vx: -u.vx * 0.25,
        vy: -u.vy * 0.25,
        vz: 10,
        len: 7,
        wid: 7,
        grow: 20,
        max: 0.6,
        r: 0.8,
        g: 0.82,
        b: 0.85,
        a: 0.42,
        drag: 2,
      },
    );
}

/** 竪炉: 熱を吐く */
function vent(game: Game) {
  if (game.lo.gen !== "ro4") return;
  const p = game.p;
  shockRing(game, p.x, p.y, 150, 1, 0.5, 0.25);
  explosion(game, p.x, p.y, 10, 44);
  areaDamage(game, p.x, p.y, 150, 520, 320, 0, p);
}

/** 自機だけの細かな癖を進める */
export function updateTraits(game: Game, dt: number) {
  const p = game.p,
    L = game.lo;
  game.edge2 = Math.max(0, game.edge2 - dt);
  game.still = Math.hypot(p.vx, p.vy) < 24 ? game.still + dt : 0;
  if (game.cond.includes("nokit")) p.kits = 0;
  if (
    L.body === "hari" &&
    p.dashT > 0 &&
    game.edge2 <= 0 &&
    game.shots.some((s) => s.team === 1 && s.age > 0 && Math.hypot(s.x - p.x, s.y - p.y) < 54)
  ) {
    game.edge2 = 1.6;
    shockRing(game, p.x, p.y, 54, 0.8, 0.95, 1);
    game.snd.play("charge", 0.6);
  }
  const d = p.dashT > 0;
  if (game.wasDash && !d && L.legs === "saka" && !p.dead) {
    shockRing(game, p.x, p.y, 78, 1, 0.9, 0.8);
    dust(game, p.x, p.y, 8, 16, 0.5);
    for (const u of game.u.slice())
      if (
        !u.dead &&
        u.team === 1 &&
        u.kind !== "drone" &&
        Math.hypot(u.x - p.x, u.y - p.y) < 78 + u.r
      ) {
        damageUnit(game, u, 130, 110, p.x, p.y, p);
        if (u.poise < 1e4 && u.kind !== "turret") {
          const a = Math.atan2(u.y - p.y, u.x - p.x);
          u.vx += Math.cos(a) * 300;
          u.vy += Math.sin(a) * 300;
        }
      }
  }
  game.wasDash = d;
  if (L.legs === "kuta" && Math.hypot(p.vx, p.vy) > 95)
    for (const u of game.u.slice())
      if (
        !u.dead &&
        u.team === 1 &&
        u.drop < 5 &&
        ["walker", "shield", "sniper", "survey", "link"].includes(u.kind) &&
        Math.hypot(u.x - p.x, u.y - p.y) < u.r + 24 &&
        u.dashCd <= game.t
      ) {
        u.dashCd = game.t + 0.8;
        damageUnit(game, u, 240, 150, p.x, p.y, p);
        game.snd.play("crush", 0.8);
        const a = Math.atan2(u.y - p.y, u.x - p.x);
        u.vx += Math.cos(a) * 380;
        u.vy += Math.sin(a) * 380;
      }
}

export function moveUnit(game: Game, u: Unit, dt: number) {
  const ox = u.x,
    oy = u.y,
    held = u.kind !== "truck" && u.kind !== "drone" && game.w.onDeck(ox, oy, 5);
  resolveMovement(game, u, dt);
  if (held && !game.w.onDeck(u.x, u.y, 5)) {
    if (game.w.onDeck(u.x, oy, 5) && !game.w.at(u.x, oy)) u.y = oy;
    else if (game.w.onDeck(ox, u.y, 5) && !game.w.at(ox, u.y)) u.x = ox;
    else {
      u.x = ox;
      u.y = oy;
    }
  }
}

function resolveMovement(game: Game, u: Unit, dt: number) {
  u.x += u.vx * dt;
  u.y += u.vy * dt;
  if (u.sp)
    for (const o of game.u)
      if (
        !o.dead &&
        (o.kind === "truck" ||
          o.kind === "gen" ||
          o.kind === "core" ||
          o.kind === "tank" ||
          o.kind === "turret" ||
          o.kind === "siren" ||
          (o.kind === "plow" && o.st !== 2)) &&
        o !== u
      ) {
        const dx = u.x - o.x,
          dy = u.y - o.y,
          l = Math.hypot(dx, dy) || 1,
          m = o.r + u.r - 2;
        if (l < m) {
          u.x = o.x + (dx / l) * m;
          u.y = o.y + (dy / l) * m;
        }
      }
  if (u.kind === "drone") {
    u.x = clamp(u.x, 20, game.w.W - 20);
    u.y = clamp(u.y, 20, game.w.H - 20);
    return;
  }
  if (u.kind !== "truck") game.w.push(u, game.crush);
  else
    for (const b of game.w.b)
      if (!b.dead && b.prop && b.prop !== 9 && Math.hypot(b.x - u.x, b.y - u.y) < 34) game.crush(b);
}

export function repair(game: Game, u: Unit) {
  if (u.kits <= 0 || u.hp >= u.max || u.dead) return;
  u.kits--;
  u.hp = Math.min(u.max, u.hp + u.max * (u === game.p && game.lo.body === "kagami" ? 0.5 : 0.4));
  shockRing(game, u.x, u.y, 60, 0.8, 0.95, 1);
  flashLight(game, u.x, u.y, 20, 160, 0.6, 0.8, 1, 0.4);
  if (u === game.p) game.snd.play("repair");
}
