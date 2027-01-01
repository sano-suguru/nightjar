import { clamp, TAU } from "../../core/geometry";
import { dust, particle, shockRing } from "../effects";
import type { Game } from "../game";

/** 出撃直後。上から降りて着地するまで操作を預かる */
export function descend(game: Game, dt: number) {
  const p = game.p,
    t = game.entry,
    D = 1.55;
  const k = clamp(t / D, 0, 1);
  if (t < D) {
    p.z = 560 * (1 - k) ** 2;
    p.boost = 0.5 + k;
    if (p.z < 120 && Math.random() < dt * 70) {
      const a = Math.random() * TAU;
      particle(game, 0, p.x, p.y, 3, {
        vx: Math.cos(a) * 240,
        vy: Math.sin(a) * 240,
        vz: 8,
        drag: 3,
        len: 12,
        wid: 12,
        grow: 40,
        max: 0.8,
        r: 0.82,
        g: 0.84,
        b: 0.87,
        a: 0.5,
      });
    }
    return true;
  }
  p.z = 0;
  p.dv = 150;
  p.boost = 0;
  game.entry = 0;
  game.shake = 9;
  game.snd.play("slab", 0.8);
  game.snd.play("step", 3);
  dust(game, p.x, p.y, 16, 26, 0.6);
  shockRing(game, p.x, p.y, 90, 0.8, 0.82, 0.85);
  game.groundMarks.push(
    [p.x, p.y, 46, 42, 0, 0.16, 0],
    [p.x - 8, p.y, 8, 6, 1.57, 0, 1],
    [p.x + 8, p.y, 8, 6, 1.57, 0, 1],
  );
  return false;
}
