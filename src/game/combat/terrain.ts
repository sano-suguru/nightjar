import { TAU } from "../../core/geometry";
import type { Building } from "../../world/world";
import { dust, particle, volumeAt } from "../effects";
import type { Game } from "../game";

/** 壁や建物を欠けさせる。床には焦げと溝が残る */
export function digGround(game: Game, x: number, y: number, r: number, amt: number) {
  for (const b of game.w.b)
    if (game.w.solid(b) && Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.y - y) < b.d / 2 + r) {
      const was = game.w.scar.open(x, y);
      game.w.scar.stamp(x, y, r, amt, 0);
      if (b.hp < 1e7 && b.prop === 0) {
        const k = game.w.worn(b),
          lim = b === game.cell ? 0.34 : 0.44;
        b.hp = Math.min(b.hp, b.max * Math.max(0, 1 - k / lim));
        if (b.hp <= 0) {
          game.hv = [b.x - x, b.y - y];
          b.hp = 0;
          damageBuilding(game, b, 1);
          return;
        }
      }
      if (!was && game.w.scar.open(x, y)) {
        debris(game, x, y, 40, 4, 130);
        dust(game, x, y, 2, r * 0.8, 0.4);
      }
      return;
    }
}

export function debris(game: Game, x: number, y: number, z: number, n: number, v: number) {
  for (let i = 0; i < n; i++) {
    const q = Math.random() * TAU,
      s = 1.4 + Math.random() * 3.4;
    particle(game, 4, x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 26, z, {
      vx: Math.cos(q) * Math.random() * v,
      vy: Math.sin(q) * Math.random() * v,
      vz: 20 + Math.random() * 220,
      grav: 600,
      len: s,
      wid: s * 0.6,
      rot: q,
      max: 0.6 + Math.random() * 0.8,
      r: 0.24,
      g: 0.24,
      b: 0.25,
      drag: 0.5,
    });
  }
}

export function hitTank(q: { x: number; y: number; hp: number; t: number }, d: number) {
  if (q.hp <= 0) return;
  q.hp -= d;
  if (q.hp <= 0) q.t = 0.16;
}

export function hitTanks(game: Game, x: number, y: number, r: number, d: number) {
  let h = false;
  for (const q of game.w.tanks)
    if (q.hp > 0 && Math.hypot(q.x - x, q.y - y) < r + 12) {
      hitTank(q, d);
      h = true;
    }
  return h;
}

export function damageBuilding(game: Game, b: Building, d: number) {
  if (b.dead) return;
  if (game.src === "bz" || game.src === "bzL") d *= 3;
  b.hp -= d;
  if (b.hp > 0) return;
  if (b.prop) {
    game.crush(b);
    return;
  }
  b.dead = true;
  game.w.navDirty = true;
  if (
    b.h > 58 &&
    !b.ruin &&
    b !== game.cell &&
    !game.cols.some((c) => c.b === b) &&
    game.w.worn(b) < 0.2
  ) {
    topple(game, b);
    return;
  }
  // 大きく削れていれば、その場で崩れ落ちる
  for (let i = 0; i < Math.min(16, 4 + (b.w * b.d) / 700); i++) {
    const X = b.x + (Math.random() - 0.5) * b.w * 1.15,
      Y = b.y + (Math.random() - 0.5) * b.d * 1.15;
    game.w.debris.push({
      x: X,
      y: Y,
      w: 10 + Math.random() * 20,
      d: 8 + Math.random() * 15,
      h: 4 + Math.random() * 9,
      yaw: Math.random() * 3,
      s: Math.random(),
      t: b.tone,
    });
    if (i % 2) debris(game, X, Y, b.h * 0.5, 3, 140);
    const a = Math.atan2(Y - b.y, X - b.x),
      l = 16 + Math.random() * 14,
      c = 0.5 + Math.random() * 0.16;
    for (const h of [4, b.h * 0.4])
      particle(game, 7, X, Y, h, {
        vx: Math.cos(a) * (h > 5 ? 30 : 120),
        vy: Math.sin(a) * (h > 5 ? 30 : 120),
        vz: h > 5 ? -26 : 14,
        drag: 1.8,
        len: l,
        wid: l,
        grow: 26,
        max: 1.1 + Math.random() * 1.1,
        rot: Math.random() * 6,
        r: c,
        g: c,
        b: c * 1.03,
        a: 0.7,
      });
  }
  if (game.w.debris.length > 160) game.w.debris.splice(0, game.w.debris.length - 160);
  game.snd.play("fell", volumeAt(game, b.x, b.y) * 0.7);
  for (const q of game.w.b)
    if (q.prop === 9 && Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.y - b.y) < b.d / 2)
      q.dead = true;
  const v = volumeAt(game, b.x, b.y);
  game.snd.play("big", v * 0.8);
  game.shake = Math.min(14, game.shake + 7 * v);
  const n = Math.min(26, ((b.w * b.d) / 420) | 0) + 6;
  for (let i = 0; i < n; i++) {
    const c = 0.4 + Math.random() * 0.25;
    particle(
      game,
      0,
      b.x + (Math.random() - 0.5) * b.w,
      b.y + (Math.random() - 0.5) * b.d,
      Math.random() * b.h * 0.5,
      {
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 90,
        vz: 10,
        drag: 1.6,
        len: 26,
        wid: 26,
        grow: 26,
        max: 1.3 + Math.random() * 1.6,
        r: c,
        g: c,
        b: c * 1.03,
        a: 0.7,
      },
    );
  }
}

/** 撃たれた側と反対へ傾き、床に倒れこむ。重いものは床ごと落ちる */
function topple(game: Game, b: Building) {
  const [hx, hy] = game.hv,
    hz = Math.abs(hx) * b.d > Math.abs(hy) * b.w;
  const falling = Object.assign(b, {
    top: { ax: hz ? Math.sign(hx) || 1 : 0, ay: hz ? 0 : Math.sign(hy) || -1, t: 0, hit: false },
  });
  for (const q of game.w.b)
    if (q.prop === 9 && Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.y - b.y) < b.d / 2)
      q.dead = true;
  const v = volumeAt(game, b.x, b.y);
  game.snd.play("fell", v);
  game.shake = Math.min(12, game.shake + 4 * v);
  dust(game, b.x + (falling.top.ax * b.w) / 2, b.y + (falling.top.ay * b.d) / 2, 8, 22, 0.5);
  debris(game, b.x, b.y, b.h * 0.6, 10, 150);
  game.fallB.push(falling);
}
