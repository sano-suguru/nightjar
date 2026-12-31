import { TAU } from "../core/geometry";
import { EYE } from "../game/ai/roles";
import { ARC, thru } from "../game/combat/cover";
import type { Game } from "../game/game";
import type { Renderer } from "./gl";

const { sin, cos, atan2, hypot, min, max } = Math;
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

export function drawTelegraphs(g: Game, r: Renderer) {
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
