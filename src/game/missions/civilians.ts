import { TAU, turn } from "../../core/geometry";
import type { Game } from "../game";

/** 人と焚き火を置く。拾い手は機体の足もとで手を振る */
export function placeCivilians(game: Game) {
  const id = game.m.id,
    camp = (x: number, y: number, n: number, wave = false) => {
      const [a, b] = game.w.near(x, y, 30, game.R);
      game.fires.push([a, b]);
      for (let i = 0; i < n; i++) {
        const q = (i / n) * TAU + game.R() * 0.6,
          X = a + Math.cos(q) * 15,
          Y = b + Math.sin(q) * 13;
        let hx = X,
          hy = Y,
          bd = 1e9;
        for (const o of game.w.b)
          if (!o.dead && o.prop === 0) {
            const d = Math.hypot(o.x - X, o.y - Y);
            if (d < bd) {
              bd = d;
              hx = o.x;
              hy = o.y;
            }
          }
        game.folk.push({
          x: X,
          y: Y,
          a: q + Math.PI,
          ph: game.R() * 6,
          st: 0,
          t: game.R() * 0.7,
          hx,
          hy,
          c: (game.R() * 4) | 0,
          sit: i % 2 === 1,
          wave: wave && i % 2 === 0,
          gone: false,
          h: 1.25 + game.R() * 0.15,
        });
      }
    };
  if (id === "m1") {
    camp(1090, 2180, 4, true);
    camp(560, 1980, 3);
    camp(1860, 1760, 3);
  } else if (id === "m2") {
    camp(1390, 940, 3, true);
    camp(420, 1820, 4);
    camp(1700, 1180, 3);
  } else if (id === "n1") {
    camp(1090, 2200, 3, true);
    camp(900, 1230, 3);
  } else if (id === "m3") {
    camp(1380, 1420, 3);
    for (let i = 0; i < 11; i++)
      game.folk.push({
        x: 1130 + (i % 4) * 44 + game.R() * 20,
        y: 1290 + ((i / 4) | 0) * 46 + game.R() * 20,
        a: 1.57,
        ph: game.R() * 6,
        st: 1,
        t: 0,
        hx: 1200 + (game.R() - 0.5) * 160,
        hy: 2330,
        c: (game.R() * 4) | 0,
        sit: false,
        wave: false,
        gone: false,
        h: 1.25 + game.R() * 0.15,
      });
  } else if (id === "f1") camp(1330, 2230, 3, true);
  else if (id === "r1" || id === "r2") camp(1090, 2190, 2);
  else if (id === "m4") {
    // アズマの人々。三年前の夜のまま、雪をかぶっている
    for (const [x, y, n] of [
      [1100, 2060, 3],
      [860, 1900, 2],
      [940, 1560, 4],
      [660, 1440, 3],
      [1540, 1640, 2],
      [1470, 1300, 4],
      [1760, 1290, 3],
      [1060, 1080, 2],
      [1330, 980, 3],
      [1120, 700, 4],
      [1290, 660, 3],
      [1200, 330, 6],
    ] as const)
      for (let i = 0; i < n; i++) {
        const [a, b] = game.w.near(
          x + (game.R() - 0.5) * 60,
          y + (game.R() - 0.5) * 46,
          18,
          game.R,
        );
        game.still2.push({
          x: a,
          y: b,
          a: game.R() * TAU,
          h: game.R() < 0.25 ? 1.15 : 1.65 + game.R() * 0.3,
          sit: game.R() < 0.35,
        });
      }
    for (const x of [856, 1456])
      for (let y = 2060; y > 380; y -= 210) game.posts.push({ x, y, on: 0 });
    game.posts.push({ x: 1090, y: 330, on: 0 }, { x: 1310, y: 330, on: 0 });
    game.marksT = [
      {
        x: 900,
        y: 1960,
        r: 170,
        l: ["ツグミ", "雪をかぶってるの、柱じゃないよ。……踏まないで。"],
      },
      {
        x: 900,
        y: 1500,
        r: 150,
        l: ["ツグミ", "その角がパン屋。閉まる前に行くと、耳をおまけしてくれた。"],
      },
      { x: 1500, y: 1500, r: 160, l: ["ツグミ", "学校の前だ。……ごめん、そこは黙ってて。"] },
      {
        x: 1200,
        y: 760,
        r: 190,
        l: ["ツグミ", "広場。出撃の前は、いつもここで整列した。あなた、毎回遅れてた。"],
      },
    ];
  }
}

export function updateCivilians(game: Game, dt: number) {
  const p = game.p;
  for (const f of game.folk) {
    if (f.gone) continue;
    const d = Math.hypot(p.x - f.x, p.y - f.y),
      hot =
        (game.heat > 0 &&
          (game.u.some(
            (u) => u.team === 1 && !u.dead && u.awake && Math.hypot(u.x - f.x, u.y - f.y) < 300,
          ) ||
            game.shots.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < 90))) ||
        (d < 46 && Math.hypot(p.vx, p.vy) > 60);
    if (f.st === 0) {
      if (hot) {
        f.t -= dt;
        if (f.t < 0) f.st = 1;
      } else if (d < 170 && f.wave) f.a = Math.atan2(p.y - f.y, p.x - f.x);
      f.ph += dt * 0.3;
    } else {
      const a =
        Math.atan2(f.hy - f.y, f.hx - f.x) + (f.hy > 2300 ? Math.sin(f.ph * 0.1 + f.c) * 0.25 : 0);
      f.a = turn(f.a, a, dt * 9);
      f.x += Math.cos(f.a) * 62 * dt;
      f.y += Math.sin(f.a) * 62 * dt;
      f.ph += dt * 13;
      if (game.w.at(f.x, f.y, 5) || Math.hypot(f.hx - f.x, f.hy - f.y) < 12) f.gone = true;
    }
  }
}
