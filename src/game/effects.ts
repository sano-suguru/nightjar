import { clamp, TAU } from "../core/geometry";
import type { Part } from "./entities";
import type { Game } from "./game";

export function particle(game: Game, k: number, x: number, y: number, z: number, o: Partial<Part>) {
  if (game.parts.length > 1500) return;
  game.parts.push({
    k,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    t: 0,
    max: 0.5,
    len: 6,
    wid: o.len ?? 6,
    grow: 0,
    rot: 0,
    r: 1,
    g: 1,
    b: 1,
    a: 1,
    drag: 1,
    grav: 0,
    sd: Math.random(),
    ...o,
  });
}

export function flashLight(
  game: Game,
  x: number,
  y: number,
  z: number,
  rad: number,
  r: number,
  g: number,
  b: number,
  max: number,
) {
  if (game.fl.length < 90) game.fl.push({ x, y, z, rad, r, g, b, t: 0, max });
}

export function shockRing(
  game: Game,
  x: number,
  y: number,
  rad: number,
  r: number,
  g: number,
  b: number,
) {
  particle(game, 3, x, y, 8, {
    len: rad * 0.2,
    wid: rad * 0.2,
    grow: rad * 2.6,
    max: 0.38,
    r,
    g,
    b,
    a: 0.8,
    drag: 0,
  });
}

export function sparks(
  game: Game,
  x: number,
  y: number,
  z: number,
  n: number,
  a: number,
  sp: number,
  red: boolean,
) {
  for (let i = 0; i < n; i++) {
    const q = a + (Math.random() - 0.5) * sp,
      v = 120 + Math.random() * 300;
    particle(game, 2, x, y, z, {
      vx: Math.cos(q) * v,
      vy: Math.sin(q) * v,
      vz: Math.random() * 120,
      grav: 420,
      max: 0.14 + Math.random() * 0.3,
      len: 7,
      wid: 1,
      rot: q,
      r: 1,
      g: red ? 0.35 : 0.8,
      b: red ? 0.2 : 0.65,
      drag: 3,
    });
  }
}

export function volumeAt(game: Game, x: number, y: number) {
  game.snd.pan = clamp((x - game.p.x) / 620, -0.65, 0.65);
  return clamp(1.15 - Math.hypot(x - game.p.x, y - game.p.y) / 900, 0, 1);
}

/** 小さな壊れ方。0 火花と破片と雪煙だけ / 1 短い火と黒煙。火の塊は出さない */
function smallExplosion(game: Game, x: number, y: number, z: number, s: number, lv: 0 | 1) {
  const v = volumeAt(game, x, y),
    rnd = Math.random,
    th = rnd() * TAU,
    snowy = game.w.kind !== "mill" && game.w.kind !== "lift" && game.w.kind !== "belly",
    w = snowy ? 0.8 : 0.38,
    low = z < 34;
  game.snd.play("boom", v * (lv ? 0.62 : 0.34));
  game.shake = Math.min(16, game.shake + s * (lv ? 0.06 : 0.025) * v);
  flashLight(
    game,
    x,
    y,
    z,
    s * (lv ? 3.4 : 2.2),
    lv ? 0.8 : 0.45,
    lv ? 0.42 : 0.32,
    lv ? 0.2 : 0.22,
    lv ? 0.14 : 0.07,
  );
  if (lv)
    for (let i = 0; i < 2; i++) {
      const a = th + i * 2.6,
        q = s * 0.16;
      particle(game, 6, x + Math.cos(a) * q, y + Math.sin(a) * q, z, {
        vx: Math.cos(a) * 26,
        vy: Math.sin(a) * 26,
        vz: 26,
        drag: 2,
        len: s * 0.3,
        wid: s * 0.3,
        grow: s * 0.55,
        max: 0.34 + rnd() * 0.2,
        rot: rnd() * TAU,
        g: 0.72,
        b: 1,
        a: 0.95,
      });
    }
  for (let i = 0; i < (lv ? 3 : 1); i++) {
    const c = lv ? 0.11 + rnd() * 0.08 : 0.3,
      l = s * (lv ? 0.34 : 0.22) * (0.8 + rnd() * 0.5);
    particle(game, 7, x + (rnd() - 0.5) * s * 0.4, y + (rnd() - 0.5) * s * 0.4, z + 6, {
      vx: 14 + rnd() * 10,
      vy: -5,
      vz: 20 + rnd() * 22,
      drag: 0.9,
      len: l,
      wid: l,
      grow: l * (lv ? 1.1 : 0.9),
      max: (lv ? 1 : 0.6) + rnd() * 0.6,
      rot: rnd() * TAU,
      r: c,
      g: c,
      b: c * 1.04,
      a: lv ? 0.55 : 0.34,
    });
  }
  if (low)
    for (let i = 0; i < (lv ? 7 : 5); i++) {
      const a = rnd() * TAU,
        u = s * (1.8 + rnd() * 2),
        l = s * (0.13 + rnd() * 0.12) + 2;
      particle(game, 7, x, y, 3, {
        vx: Math.cos(a) * u,
        vy: Math.sin(a) * u,
        vz: 12 + rnd() * 26,
        drag: 3.6,
        len: l,
        wid: l,
        grow: l * 1.8,
        max: 0.4 + rnd() * 0.4,
        rot: rnd() * TAU,
        r: w,
        g: w,
        b: w * 1.03,
        a: 0.5,
      });
    }
  for (let i = 0; i < (lv ? 8 : 5); i++) {
    const a = rnd() * TAU,
      q = 60 + rnd() * 170,
      l = 1.4 + rnd() * (lv ? 4 : 2.4);
    particle(game, 4, x, y, z, {
      vx: Math.cos(a) * q,
      vy: Math.sin(a) * q,
      vz: 70 + rnd() * 170,
      grav: 460,
      len: l,
      wid: l * 0.6,
      rot: a,
      max: 0.6 + rnd() * 0.6,
      r: 0.15,
      g: 0.15,
      b: 0.16,
      drag: 0.6,
    });
  }
  sparks(game, x, y, z, lv ? 9 : 6, th, TAU, true);
  if (game.w.onDeck(x, y) && low)
    game.groundMarks.push([
      x,
      y,
      s * (lv ? 0.95 : 0.55),
      s * (lv ? 0.85 : 0.5),
      th,
      lv ? 0.55 : 0.3,
      0,
    ]);
}

/** 爆発。白い閃光、火の塊、黒煙、残り火の順。k: tank 熱槽の火柱 / air 空中の小さな破裂 / dust 火より粉塵 */
export function explosion(
  game: Game,
  x: number,
  y: number,
  z: number,
  s: number,
  k: "" | "tank" | "air" | "dust" | "shot" = "",
) {
  if (k !== "tank" && k !== "dust" && (s < 66 || k === "shot")) {
    smallExplosion(game, x, y, z, Math.min(s, 62), k === "air" || s < 34 ? 0 : 1);
    return;
  }
  const v = volumeAt(game, x, y),
    rnd = Math.random,
    th = rnd() * TAU,
    snowy = game.w.kind !== "mill" && game.w.kind !== "lift" && game.w.kind !== "belly",
    hot = k === "dust" ? 0.35 : 1;
  game.snd.play(s > 70 ? "big" : "boom", v * clamp(s / 40, 0.4, 1));
  game.shake = Math.min(16, game.shake + s * 0.13 * v);
  flashLight(game, x, y, z + 10, s * 5, 0.95 * hot, 0.72 * hot, 0.5 * hot, 0.09);
  flashLight(game, x, y, z, s * 4.6, 1.1 * hot, 0.46 * hot, 0.16 * hot, k === "tank" ? 0.95 : 0.5);
  particle(game, 1, x, y, z + 6, {
    len: s * 1.25,
    wid: s * 1.25,
    max: 0.07,
    r: 1,
    g: 0.92,
    b: 0.8,
    a: 0.85 * hot,
  });
  for (let i = 0; i < 7; i++) {
    const a = th + i * 0.9 + rnd() * 0.5,
      l = s * (0.5 + rnd() * 0.9);
    particle(game, 2, x + Math.cos(a) * l * 0.7, y + Math.sin(a) * l * 0.7, z + 6, {
      len: l,
      wid: s * 0.05 + 1,
      rot: a,
      max: 0.05 + rnd() * 0.05,
      r: 1,
      g: 0.84,
      b: 0.6,
      a: hot,
    });
  }
  if (k === "air") {
    for (let i = 0; i < 3; i++) {
      const a = th + i * 2.1,
        q = s * 0.3;
      particle(game, 6, x + Math.cos(a) * q, y + Math.sin(a) * q, z, {
        vx: Math.cos(a) * 30,
        vy: Math.sin(a) * 30,
        vz: -10,
        len: s * 0.55,
        wid: s * 0.55,
        grow: s * 0.5,
        max: 0.5 + rnd() * 0.35,
        rot: rnd() * TAU,
        r: 1,
        g: 1,
        b: 0.7,
        a: 1,
      });
    }
  } else {
    const n = 4 + Math.min(7, (s * 0.07) | 0);
    for (let i = 0; i < n; i++) {
      const a = th + (i / n) * TAU + rnd() * 0.6,
        q = i ? s * (0.18 + rnd() * 0.34) : 0,
        l = s * (i ? 0.42 + rnd() * 0.3 : 0.74);
      particle(game, 6, x + Math.cos(a) * q, y + Math.sin(a) * q, z + rnd() * 12, {
        vx: Math.cos(a) * s * (0.5 + rnd() * 0.9),
        vy: Math.sin(a) * s * (0.5 + rnd() * 0.9),
        vz: 16 + rnd() * 34,
        drag: 2.6,
        len: l * 0.62,
        wid: l * 0.62,
        grow: l * 0.85,
        max: 0.75 + rnd() * 0.55 + s * 0.004,
        rot: rnd() * TAU,
        g: hot,
        b: 0.5 + rnd() * 0.5,
        a: 1,
      });
    }
    // 熱槽は火柱になって立ちのぼる
    if (k === "tank")
      for (let i = 0; i < 7; i++)
        game.wait(0.03 + i * 0.07, () => {
          const a = rnd() * TAU,
            l = s * (0.52 - i * 0.03);
          particle(game, 6, x + Math.cos(a) * 7, y + Math.sin(a) * 7, z + 8, {
            vz: 150 + i * 24,
            vx: Math.cos(a) * 12 + 14,
            vy: Math.sin(a) * 12,
            drag: 1.1,
            len: l * 0.6,
            wid: l * 0.6,
            grow: l * 0.55,
            max: 1.0 + rnd() * 0.5,
            rot: rnd() * TAU,
            g: 1,
            b: 0.8,
            a: 1,
          });
        });
    // 風下へ流れていく煙
    for (let i = 0; i < 2 + s * 0.035; i++) {
      const c = 0.09 + rnd() * 0.1,
        l = s * (0.4 + rnd() * 0.3);
      particle(game, 7, x + (rnd() - 0.5) * s * 0.7, y + (rnd() - 0.5) * s * 0.7, z + 14, {
        vx: 16 + rnd() * 16,
        vy: -5 - rnd() * 8,
        vz: 26 + rnd() * 34,
        drag: 0.7,
        len: l,
        wid: l,
        grow: l * 0.55,
        max: 1.7 + rnd() * 1.6,
        rot: rnd() * TAU,
        r: c,
        g: c,
        b: c * 1.04,
        a: 0.62,
      });
    }
    // 雪と粉塵が、地面を這って広がる
    const w = snowy ? 0.84 : 0.4;
    for (let i = 0; i < 9 + s * 0.09; i++) {
      const a = rnd() * TAU,
        u = s * (2.4 + rnd() * 2.2),
        l = s * (0.2 + rnd() * 0.2);
      particle(game, 7, x + Math.cos(a) * s * 0.35, y + Math.sin(a) * s * 0.35, 3, {
        vx: Math.cos(a) * u,
        vy: Math.sin(a) * u,
        vz: 8 + rnd() * 30,
        drag: 3.6,
        len: l,
        wid: l,
        grow: l * 1.9,
        max: 0.55 + rnd() * 0.6,
        rot: rnd() * TAU,
        r: w,
        g: w * 1.01,
        b: w * 1.03,
        a: 0.55,
      });
    }
    for (let i = 0; i < s * 0.22; i++) {
      const a = rnd() * TAU,
        q = 60 + rnd() * 210,
        l = 1.5 + rnd() * 3.5,
        em = i % 3 === 0;
      particle(game, em ? 1 : 4, x, y, z, {
        vx: Math.cos(a) * q,
        vy: Math.sin(a) * q,
        vz: 90 + rnd() * 220,
        grav: 460,
        len: em ? 3.4 : l,
        wid: em ? 3.4 : l * 0.6,
        rot: a,
        max: (em ? 1.3 : 0.7) + rnd() * 0.7,
        r: em ? 1 : 0.12,
        g: em ? 0.42 : 0.12,
        b: em ? 0.12 : 0.13,
        drag: 0.6,
      });
    }
    if (s > 34 && game.w.onDeck(x, y)) game.smol.push({ x, y, t: 5 + s * 0.05, s });
    if (game.smol.length > 14) game.smol.shift();
    if (game.w.onDeck(x, y)) {
      game.groundMarks.push([x, y, s * 1.55, s * 1.45, th, 0.8, 0]);
      for (let i = 0; i < 3 + s * 0.05; i++) {
        const a = th + rnd() * TAU,
          q = s * (0.7 + rnd() * 0.9),
          l = s * (0.12 + rnd() * 0.3);
        game.groundMarks.push([
          x + Math.cos(a) * q,
          y + Math.sin(a) * q,
          l * 1.6,
          l * 0.5,
          a,
          0.3 + rnd() * 0.35,
          0,
        ]);
      }
    }
  }
  sparks(game, x, y, z, Math.min(26, (s * 0.4) | 0), 0, TAU, true);
}

export function dust(game: Game, x: number, y: number, n: number, s: number, a = 0.5) {
  for (let i = 0; i < n; i++) {
    const q = Math.random() * TAU,
      v = Math.random() * s * 3;
    particle(game, 0, x, y, 3, {
      vx: Math.cos(q) * v,
      vy: Math.sin(q) * v,
      vz: 8,
      drag: 3,
      len: s,
      wid: s,
      grow: s * 1.3,
      max: 0.5 + Math.random() * 0.6,
      r: 0.8,
      g: 0.82,
      b: 0.85,
      a,
    });
  }
}
