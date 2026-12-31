import type { Building } from "../../world/world";
import { damageUnit } from "../combat/damage";
import { damageBuilding } from "../combat/terrain";
import { dust, flashLight, shockRing, volumeAt } from "../effects";
import type { Unit } from "../entities";
import type { Game } from "../game";

export function updateMachinery(game: Game, dt: number) {
  const w = game.w;
  if (!w.run) return;
  for (const u of game.u)
    if (!u.dead && u.kind !== "drone" && u.kind !== "turret" && u.drop <= 0) {
      const [a, b] = w.drift(u.x, u.y);
      if (a || b) {
        u.x += a * dt;
        u.y += b * dt;
        w.push(u, () => {});
      }
    }
  for (const q of w.press) {
    if (w.run <= q.z) continue;
    const a = q.t % q.per,
      n = (q.t += dt) % q.per;
    if (n >= a) continue;
    const v = volumeAt(game, q.x, q.y);
    game.snd.play("slab", v * 0.8);
    if (v > 0.3) game.shake += 2.5 * v;
    dust(game, q.x, q.y, 8, 26);
    for (const u of game.u.slice())
      if (
        !u.dead &&
        u.kind !== "drone" &&
        u.drop <= 0 &&
        Math.abs(u.x - q.x) < q.s + u.r * 0.3 &&
        Math.abs(u.y - q.y) < q.s + u.r * 0.3
      ) {
        game.cause = "押し型";
        damageUnit(
          game,
          u,
          u === game.p ? 620 : 1300,
          500,
          u.x,
          u.y + 1,
          u === game.p ? null : game.p,
        );
        if (u !== game.p && u.dead) game.pressed++;
      }
  }
}

export function updateFlare(game: Game, b: Unit, dt: number) {
  const p = game.p,
    d = Math.hypot(p.x - b.x, p.y - b.y);
  if (game.mercy || b.dead) return;
  if (game.flare) {
    if (b.stun > 0) {
      game.flare = null;
      game.hug = 0;
      return;
    }
    b.vx *= 0.86;
    b.vy *= 0.86;
    game.flare.t -= dt;
    if (game.flare.t <= 0) {
      game.flare = null;
      game.hug = -2.6;
      shockRing(game, b.x, b.y, 150, 1, 0.45, 0.16);
      flashLight(game, b.x, b.y, 24, 240, 1, 0.5, 0.2, 0.4);
      game.snd.play("boom", 0.8);
      game.shake += 7;
      dust(game, b.x, b.y, 14, 60);
      if (d < 128 && p.dashT <= 0) {
        game.cause = "排熱";
        damageUnit(game, p, 760, 520, b.x, b.y, b);
        const a = Math.atan2(p.y - b.y, p.x - b.x);
        p.vx += Math.cos(a) * 320;
        p.vy += Math.sin(a) * 320;
      }
    }
    return;
  }
  game.hug =
    d < 120 && !(b.stun > 0)
      ? game.hug + dt
      : Math.max(Math.min(0, game.hug + dt), game.hug - dt * 0.5);
  if (game.hug > 1.1) {
    game.flare = { t: 0.75 };
    game.snd.play("hydro", 0.7);
    game.tip = "flare";
  }
}

/** 測量士が建てる柱 */
export function updatePillars(game: Game, dt: number) {
  const p = game.p;
  for (const m of game.marks) {
    m.t -= dt;
    if (m.t > 0 || !game.w.onDeck(m.x, m.y, 4)) continue;
    const b: Building = {
      x: m.x,
      y: m.y,
      w: m.s * 2,
      d: m.s * 2,
      h: 1,
      hp: 170,
      max: 170,
      ruin: false,
      seed: Math.random() * 0.4,
      tone: 0.4,
      sink: 0,
      dead: false,
      prop: 0,
    };
    for (let y = -m.s; y <= m.s; y += 8)
      for (let x = -m.s; x <= m.s; x += 8) {
        const i = Math.floor((m.x + x) / 8),
          j = Math.floor((m.y + y) / 8),
          k = (j * game.w.scar.nx + i) * 2;
        if (k > 0 && k < game.w.scar.a.length) game.w.scar.a[k] = 0;
      }
    game.w.scar.stamp(m.x, m.y, 2, 0, 0);
    game.w.scar.lo = Math.min(game.w.scar.lo, Math.max(0, Math.floor((m.y - m.s) / 8)));
    game.w.scar.hi = Math.max(
      game.w.scar.hi,
      Math.min(game.w.scar.ny - 1, Math.floor((m.y + m.s) / 8)),
    );
    game.w.b.push(b);
    game.cols.push({ b, t: 0 });
    game.snd.play("slab", 0.8);
    game.shake += 5;
    dust(game, m.x, m.y, 7, 18);
    if (Math.abs(p.x - m.x) < m.s + 9 && Math.abs(p.y - m.y) < m.s + 9 && p.dashT <= 0) {
      game.cause = "測量士の柱";
      damageUnit(game, p, 520, 240, m.x, m.y, null);
    }
  }
  game.marks = game.marks.filter((m) => m.t > 0);
  for (const c of game.cols) {
    c.t += dt;
    if (!c.b.dead) {
      c.b.h = Math.min(110, c.b.h + dt * 900);
      if (c.t > 9) damageBuilding(game, c.b, 999);
    }
  }
  game.cols = game.cols.filter((c) => !c.b.dead);
}
