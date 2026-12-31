import { clamp, TAU, turn } from "../../core/geometry";
import { explosion, particle, shockRing, sparks } from "../effects";
import type { Shot, Unit } from "../entities";
import type { Game } from "../game";
import { plate } from "./cover";
import { areaDamage, damageUnit } from "./damage";
import { damageBuilding, digGround, hitTanks } from "./terrain";

function intersectsUnit(game: Game, u: Unit, x: number, y: number, z: number, pad: number) {
  if (game.nu && u.kind === "shield" && u.stun <= 0 && plate(u, x, y, pad)) return true;
  if (u.perch && z < u.z * 0.6) return false;
  if (false as boolean) {
    const c = Math.cos(u.leg),
      s = Math.sin(u.leg),
      dx = x - u.x,
      dy = y - u.y,
      f = dx * c + dy * s,
      q = -dx * s + dy * c;
    return Math.abs(f) < 92 + pad && Math.abs(q) < 58 + pad;
  }
  return Math.hypot(u.x - x, u.y - y) < u.r + pad;
}

export function updateProjectiles(game: Game, dt: number) {
  for (const s of game.shots) {
    game.src = s.own === game.p ? s.w || "" : "";
    s.age += dt;
    if (s.age < 0) continue;
    if (s.up && !s.up.dead) {
      const D = Math.hypot(s.up.x - game.p.x, s.up.y - game.p.y) || 1,
        q = Math.hypot(s.x - game.p.x, s.y - game.p.y) / D;
      s.z = 20 + (s.up.z + 6 - 20) * Math.min(1, q * 1.75);
    }
    s.life -= dt;
    if (s.life <= 0) {
      if (s.splash) detonate(game, s);
      continue;
    }
    if (s.turn) {
      const T = s.tgt && !s.tgt.dead ? s.tgt : null;
      let v = Math.hypot(s.vx, s.vy);
      v = Math.min(v + 520 * dt, 470);
      let a = Math.atan2(s.vy, s.vx);
      if (T) {
        const d = Math.hypot(T.x - s.x, T.y - s.y);
        if (s.age > 0.12)
          a = turn(a, Math.atan2(T.y - s.y, T.x - s.x), s.turn * dt * (s.age > 1.4 ? 1.4 : 1));
        const tz = s.loft && d > 120 ? 210 : d > 150 ? Math.max(74, T.z + 24) : T.z + 16;
        s.z += clamp(tz - s.z, -430 * dt, 360 * dt);
      } else s.z += clamp(16 - s.z, -200 * dt, 0);
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      if (Math.random() < 0.75)
        particle(game, 0, s.x, s.y, s.z, {
          len: 3.4,
          wid: 3.4,
          grow: 9,
          max: 0.55,
          r: 0.72,
          g: 0.73,
          b: 0.75,
          a: 0.42,
        });
    }
    const n = Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 11);
    let hit = false;
    for (let i = 0; i < n && !hit; i++) {
      s.x += (s.vx * dt) / n;
      s.y += (s.vy * dt) / n;
      const b = game.w.at(s.x, s.y, s.z);
      if (b && !(b.prop && s.own.kind !== "player")) {
        game.hv = [s.vx, s.vy];
        damageBuilding(game, b, s.dmg * (s.splash ? 1 : 0.5));
        if (!s.splash) digGround(game, s.x, s.y, 6 + Math.sqrt(s.dmg) * 0.5, 40 + s.dmg * 1.3);
        hit = true;
        if (!s.splash) {
          const a = Math.atan2(-s.vy, -s.vx);
          sparks(game, s.x, s.y, s.z, 2, a, 1.6, s.team === 1);
          particle(game, 0, s.x, s.y, s.z, {
            len: 4,
            wid: 4,
            grow: 16,
            max: 0.5,
            r: 0.55,
            g: 0.56,
            b: 0.58,
            a: 0.5,
          });
        }
        break;
      }
      if (s.z < 60 && hitTanks(game, s.x, s.y, 2, s.own.kind === "player" ? s.dmg : s.dmg * 0.4)) {
        hit = true;
        sparks(game, s.x, s.y, 18, 3, 0, TAU, true);
        break;
      }
      for (const u of game.u) {
        if (u.dead || u.drop > 60 || u.st < 0 || u.team === s.team) continue;
        if (
          intersectsUnit(game, u, s.x, s.y, s.z, u.kind === "drone" ? 7 : 3) &&
          (!s.loft || s.z < 70)
        ) {
          hit = true;
          if (!s.splash) {
            if (game.nu && u.kind === "shield") {
              const v = Math.hypot(s.vx, s.vy) || 1;
              damageUnit(
                game,
                u,
                s.dmg,
                s.imp,
                u.x - (s.vx / v) * 24,
                u.y - (s.vy / v) * 24,
                s.own,
              );
            } else damageUnit(game, u, s.dmg, s.imp, s.x, s.y, s.own);
          }
          {
            const a = Math.atan2(-s.vy, -s.vx),
              z = u.z + 18;
            if (s.team === 1 || s.splash) sparks(game, s.x, s.y, z, 3, a, 1.8, s.team === 1);
            else {
              const k = Math.sqrt(s.dmg) / 8;
              sparks(game, s.x, s.y, z, (2 + k * 3) | 0, a, 1.1, false);
              particle(game, 1, s.x, s.y, z, {
                len: 7 + k * 9,
                wid: 7 + k * 9,
                max: 0.06,
                r: 1,
                g: 0.86,
                b: 0.66,
                a: 0.9,
              });
              if (s.dmg > 150) {
                shockRing(game, s.x, s.y, 26, 1, 0.85, 0.7);
                sparks(game, s.x, s.y, z, 6, a + Math.PI, 0.4, false);
                game.stop = Math.max(game.stop, 0.022);
                u.vx += s.vx * 0.06;
                u.vy += s.vy * 0.06;
              }
            }
          }
          break;
        }
      }
    }
    if (s.x < -60 || s.y < -60 || s.x > game.w.W + 60 || s.y > game.w.H + 60) s.life = 0;
    if (hit) {
      if (s.splash) detonate(game, s);
      s.life = 0;
    }
  }
  game.src = "";
  game.shots = game.shots.filter((s) => s.life > 0);
}

function detonate(game: Game, s: Shot) {
  s.life = 0;
  explosion(game, s.x, s.y, 16, Math.max(20, s.splash * 0.72), "shot");
  areaDamage(game, s.x, s.y, s.splash, s.dmg, s.imp, s.team, s.own);
}
