import { itemAt } from "../core/collections";
import { clamp, TAU } from "../core/geometry";
import { particle } from "../game/effects";
import type { Game } from "../game/game";
import {
  builder,
  gantry,
  OY,
  paint as paintShaft,
  shifted,
  SLABS,
  Y as SY,
  type AtlasUV,
} from "../world/shaftmap";
import type { Renderer } from "./gl";
import { foe, linked, mech, person, setHusk, setWear, sitter, surveyor } from "./models";
import { drawTelegraphs } from "./telegraphs";

const crestOf = (n: string) =>
  n.includes("ミミズク")
    ? "owl"
    : n.includes("シラサギ")
      ? "heron"
      : n.includes("ヤマセミ")
        ? "king"
        : undefined;

const COAT: [number, number, number][] = [
  [0.4, 0.34, 0.27],
  [0.3, 0.31, 0.33],
  [0.46, 0.42, 0.36],
  [0.36, 0.26, 0.22],
];

export function trackPlayer(game: Game, r: Renderer, dt: number) {
  const p = game.p;
  let ax = game.mouseAim[0] - p.x,
    ay = game.mouseAim[1] - p.y;
  const l = Math.hypot(ax, ay) || 1,
    m = Math.min(l, 320) * (game.target || !(game.inp.touch || game.inp.pad) ? 0.24 : 0);
  ax = (ax / l) * m;
  ay = (ay / l) * m;
  const k = 1 - Math.exp(-dt * 6);
  const W = game.wh ? game.wh.cam() : null;
  if (!W?.at) r.camX += (p.x + ax + p.vx * 0.12 - r.camX) * k;
  if (!W?.at)
    r.camY +=
      (p.y +
        ay +
        p.vy * 0.12 -
        8 +
        (game.inp.touch && r.h > r.w ? (r.h * 0.075) / r.zoom : 0) -
        r.camY) *
      k;
  const s = game.calm ? 0 : game.shake;
  r.offX = (Math.random() - 0.5) * s;
  r.offY = (Math.random() - 0.5) * s;
  r.hurt = game.calm ? game.hurtV * 0.5 : game.hurtV;
  r.speed = game.calm ? 0 : p.dashT > 0 ? 0.8 : Math.max(0, p.boost - 0.6) * 0.5;
  if (W?.at) {
    const q = 1 - Math.exp(-dt * 1.6);
    r.camX += (W.at[0] - r.camX) * q;
    r.camY += (W.at[1] - r.camY) * q;
  }
  let z = 1,
    tl = 0.5,
    ly = 0;
  if (W) {
    z = W.z;
    tl = W.tl;
    ly = W.ly;
  }
  if (game.w.kind === "shaft") {
    const c = game.cine,
      e0 = clamp(c / 1.6, 0, 1),
      e1 = clamp((4.8 - c) / 1.4, 0, 1) * clamp(1 - (OY + SY.edge - 150 - p.y) / 280, 0, 1),
      u = game.ph === 1 ? e0 * e0 * (3 - 2 * e0) * e1 * e1 * (3 - 2 * e1) : 0,
      v = game.ph === 3 ? clamp(game.mach / 2.5, 0, 1) : 0;
    z = 1 - 0.55 * u - 0.4 * v - (game.ph === 4 ? 0.2 : 0);
    tl = 0.5 + 0.5 * u + 0.28 * v + (game.ph === 4 ? 0.14 : 0);
    ly = -520 * u - 240 * v - (game.ph === 4 ? 90 : 0);
  }
  if (game.entry) {
    const e = clamp(game.entry / 1.55, 0, 1),
      h = 1 - (1 - e) ** 2;
    game.vz = 0.42 + 0.5 * h;
    r.tilt = 0.92 - 0.4 * h;
    r.camX = p.x;
    r.camY = p.y - 60 * (1 - h);
    r.zoom *= game.vz;
    return;
  }
  const q = 1 - Math.exp(-dt * 2.4);
  game.vz += (z - game.vz) * q;
  r.tilt += (tl - r.tilt) * q;
  r.camY += ly * k;
  r.zoom *= game.vz;
}

export function renderBattle(game: Game, r: Renderer, dt: number, uv: AtlasUV) {
  for (const s of game.pend) r.stamp(s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
  game.pend.length = 0;
  r.cuts = game.cuts;
  r.beams = game.w.beams;
  game.w.render(r, game.t, dt);
  if (game.w.kind === "shaft") {
    const o = shifted(r);
    paintShaft(o, uv);
    for (const s of game.slabs)
      if (s.s !== 3 && r.vis(s.x, s.y, 220))
        r.box(
          r.deck,
          s.x,
          s.y,
          -34 + s.z,
          s.w,
          238,
          34,
          s.s === 2 ? s.z * 0.0003 : 0,
          0,
          0.43,
          0.44,
          0.46,
          2,
          0,
          0.9,
        );
    builder(
      o,
      -1750 + Math.min(game.machT, 90) * 150,
      -1720 - game.machT * 6,
      -900,
      -0.06,
      game.t,
      1,
    );
    if (game.ph >= 4) builder(o, 420, -6900, -1500, 1.35, game.t + 40, 1.5);
    if (game.ph === 3) {
      const u = clamp((game.mach - 1.2) / 5.2, 0, 1),
        e = 1 - (1 - u) ** 3;
      gantry(o, SY.a1 - 3300 + 3170 * e, game.t, null);
    } else if (game.ph === 4) gantry(o, game.gy, game.t, SLABS[game.lead] || null);
    else if (game.ph === 5 && game.gy > -13000) {
      game.gy -= dt * 300;
      gantry(o, game.gy - 700, game.t, null);
    }
    if (game.gate < 1) {
      const h = 330 * (1 - game.gate);
      o.box(
        r.mid,
        0,
        SY.b1 - 34,
        -330 * game.gate,
        250,
        56,
        330,
        0,
        0,
        0.36,
        0.36,
        0.37,
        1,
        0,
        0.22,
      );
      if (h > 40) {
        o.box(
          r.mid,
          0,
          SY.b1 - 4,
          h - 60,
          170,
          6,
          14,
          0,
          0,
          1,
          0.2,
          0.1,
          3,
          game.ph >= 6 ? 0.5 + 0.5 * Math.sin(game.t * 9) : 0.7,
        );
        o.l(0, SY.b1 + 20, 40, 150, 0.4, 0.07, 0.04);
      }
    }
    o.box(r.mid, 0, SY.wall - 170, 330, 864, 342, 82, 0, 0, 0.29, 0.29, 0.31, 1, 0, 0.5);
  }
  for (const o of game.still2)
    if (r.vis(o.x, o.y, 20)) {
      person(r, o.x, o.y, 0, o.a, 0, {
        coat: [0.66, 0.68, 0.71],
        hood: [0.72, 0.74, 0.77],
        h: o.h,
        sit: o.sit,
      });
      r.addBox(o.x, o.y, 0, 9, 8, 1.6, o.a, 0.4, 0.76, 0.78, 0.8, 3);
      r.addBox(o.x, o.y, (o.sit ? 6.2 : 8.4) * o.h, 2.4, 2.4, 1, o.a, 0.3, 0.86, 0.88, 0.9, 3);
    }
  for (const o of game.posts)
    if (r.vis(o.x, o.y, 90, 40)) {
      r.addBox(o.x, o.y, 0, 3, 3, 44, 0, 0.2, 0.16, 0.16, 0.17, 3);
      r.addBox(o.x + 5, o.y, 42, 14, 3, 2.4, 0, 0, 0.16, 0.16, 0.17, 3);
      r.addBox(
        o.x + 10,
        o.y,
        39,
        7,
        6,
        3,
        0,
        0,
        o.on ? 1 : 0.2,
        o.on ? 0.76 : 0.2,
        o.on ? 0.46 : 0.2,
        3,
        o.on * 1.1,
      );
      if (o.on) {
        r.addLight(o.x + 10, o.y + 6, 6, 150, 0.8 * o.on, 0.54 * o.on, 0.28 * o.on);
        r.addSpr(1, o.x + 10, o.y, 40, 26, 26, 0, 1, 0.74, 0.44, 0.5 * o.on);
      }
    }
  for (const v of game.valves) {
    r.addBox(v.x, v.y, 0, 30, 14, 12, 0, 0.1, 0.3, 0.3, 0.31, 0);
    r.addBox(
      v.x,
      v.y + 9,
      6,
      16,
      3,
      16,
      0,
      0,
      v.done ? 0.3 : 1,
      v.done ? 0.3 : 0.25,
      v.done ? 0.3 : 0.12,
      3,
      v.done ? 0 : 0.8,
    );
    if (!v.done) {
      r.addLight(v.x, v.y, 14, 110, 0.8, 0.3, 0.13);
      r.addSpr(3, v.x, v.y, 2, 58, 58, 0, 1, 0.7, 0.5, 0.4 + v.p * 0.5);
    }
  }
  for (const f of game.fires)
    if (r.vis(f[0], f[1], 60)) {
      r.addBox(f[0], f[1], 0, 8, 8, 7, 0.3, -0.1, 0.22, 0.16, 0.13, 3);
      r.addBox(f[0], f[1], 7, 6, 6, 0.8, 0.3, 0, 1, 0.5, 0.2, 3, 1.1);
      r.addLight(f[0], f[1], 10, 78 + 6 * Math.sin(game.t * 9 + f[0]), 0.62, 0.32, 0.13);
    }
  for (const f of game.folk)
    if (!f.gone && r.vis(f.x, f.y, 20))
      person(r, f.x, f.y, 0, f.a, f.st ? f.ph : 0, {
        coat: itemAt(COAT, f.c),
        h: f.h,
        sit: f.sit && !f.st,
        pack: f.c === 1,
        arm: f.st
          ? 0
          : f.wave && Math.hypot(game.p.x - f.x, game.p.y - f.y) < 210
            ? 1.6 + Math.sin(game.t * 9 + f.ph) * 0.7
            : 0.3,
      });
  setHusk(true);
  for (const q of game.husks) {
    q.t += dt;
    const k = clamp(q.t / 0.55, 0, 1),
      e = k * k;
    if (r.vis(q.u.x, q.u.y, 40))
      foe(
        r,
        (game.nu ? "n_" : "") + q.u.kind,
        q.u.x,
        q.u.y,
        -9 * e,
        q.u.leg,
        q.u.aim + q.a * e,
        1.2,
        0,
        0,
        game.t,
        0,
      );
    if (q.t < 6 && Math.random() < dt * 5)
      particle(game, 7, q.u.x, q.u.y, 14, {
        vx: 12,
        vy: -4,
        vz: 22,
        len: 3,
        wid: 3,
        grow: 7,
        max: 1.3,
        rot: q.t,
        r: 0.16,
        g: 0.16,
        b: 0.17,
        a: 0.4,
      });
  }
  setHusk(false);
  for (const d of game.down)
    foe(
      r,
      (game.nu ? "n_" : "") + d.u.kind,
      d.u.x,
      d.u.y,
      d.z,
      d.u.leg + d.z * 0.001,
      d.u.aim,
      0,
      0,
      0,
      game.t,
      0,
    );
  for (const q of game.pit) {
    if (q.t <= 0) continue;
    const e = q.r,
      cx = (e.x0 + e.x1) / 2,
      cy = (e.y0 + e.y1) / 2,
      w = (e.x1 - e.x0) / 2,
      h = (e.y1 - e.y0) / 2,
      k = 0.55 + 0.4 * Math.sin(game.t * (q.t < 1.2 ? 22 : 11));
    for (const s of [-1, 1]) {
      r.addSpr(5, cx + s * w, cy, 1.5, h, 2.2, 1.571, 1, 0.16, 0.08, k);
      r.addSpr(5, cx, cy + s * h, 1.5, w, 2.2, 0, 1, 0.16, 0.08, k);
    }
    r.addLight(cx, cy, 8, w * 1.5, 0.5 * k, 0.08 * k, 0.04 * k);
  }
  if (game.mercy && !game.result)
    for (let i = 0; i < 48; i++) {
      const b = game.mercy,
        a = (i / 48) * TAU;
      r.addSpr(
        5,
        b.x + Math.cos(a) * 430,
        b.y + Math.sin(a) * 430,
        1.5,
        13,
        2.2,
        a + 1.571,
        0.9,
        0.92,
        0.95,
        0.75,
      );
    }
  if (game.flare && game.boss) {
    const b = game.boss,
      k = 1 - game.flare.t / 0.75;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      r.addSpr(
        5,
        b.x + Math.cos(a) * 128,
        b.y + Math.sin(a) * 128,
        1.5,
        11,
        1.8,
        a + 1.571,
        1,
        0.3,
        0.1,
        0.95,
      );
      r.addSpr(
        5,
        b.x + Math.cos(a) * 128 * k,
        b.y + Math.sin(a) * 128 * k,
        1.5,
        15 * k,
        3.5,
        a + 1.571,
        1,
        0.45,
        0.16,
        0.8,
      );
    }
    r.addLight(b.x, b.y, 14, 190, 1.2 * k, 0.4 * k, 0.12 * k);
  }
  for (const m of game.marks) {
    const k = 1 - m.t / 0.75,
      b = m.s;
    for (const s of [-1, 1]) {
      r.addSpr(5, m.x + s * b, m.y, 1.5, b, 1.6, 1.571, 1, 0.16, 0.08, 0.9);
      r.addSpr(5, m.x, m.y + s * b, 1.5, b, 1.6, 0, 1, 0.16, 0.08, 0.9);
    }
    r.addSpr(5, m.x, m.y + b * (1 - k * 2), 1.5, b, 5, 0, 1, 0.16, 0.08, 0.8);
    r.addLight(m.x, m.y, 6, 110, 0.7, 0.1, 0.05);
  }
  if (game.wh) {
    game.wh.draw(r);
    if (game.refar) {
      game.refar = false;
      game.w.far(r);
    }
  }
  for (const u of game.u) {
    if (u.kind === "whale" || u.kind === "wturret" || u.kind === "gill" || u.kind === "crowd")
      continue;
    if (u.dead) {
      if (u.kind === "sit") sitter(r, u.x, u.y, u.aim, 0, 0, 0.9, 0, 1, false, -4);
      else if (u.kind === "core")
        r.addBox(u.x, u.y, 0, 120, 80, 18, u.leg, 0.3, 0.09, 0.09, 0.1, 3, 0, 0.4);
      else if (u.sp) {
        r.addBox(u.x, u.y, 0, 26, 20, 9, u.leg, 0.3, 0.1, 0.1, 0.11, 3, 0, 0.2);
        r.addBox(u.x + 9, u.y - 8, 0, 14, 7, 7, u.aim, 0.2, 0.12, 0.12, 0.13, 3, 0, 0.7);
      }
      continue;
    }
    if (!r.vis(u.x, u.y, 160, 60)) continue;
    const fl = u.flash * (u === game.p ? 0.35 : 0.7);
    if (u.kind === "survey") {
      surveyor(
        r,
        u.x,
        u.y,
        u.aim,
        u.phase,
        fl,
        Math.max(0, u.look),
        u.drop - (u.stun > 0 ? 20 : 0),
      );
      if (u.look > 0.02) {
        const c = Math.cos(u.aim),
          s = Math.sin(u.aim),
          L = Math.hypot(game.p.x - u.x, game.p.y - u.y) - 13;
        for (let i = 0; i < 6; i++) {
          const k = (i + 0.5) / 6;
          r.addSpr(
            5,
            u.x + c * (13 + L * k),
            u.y + s * (13 + L * k),
            100 - 86 * k,
            L / 12,
            0.8 + u.look * 1.4,
            u.aim,
            1,
            0.16,
            0.08,
            0.35 + u.look * 0.6,
          );
        }
        r.addSpr(
          3,
          game.p.x,
          game.p.y,
          2,
          62 - u.look * 34,
          62 - u.look * 34,
          0,
          1,
          0.16,
          0.08,
          0.4 + u.look * 0.5,
        );
      }
      continue;
    }
    if (u.kind === "link") {
      linked(r, u.x, u.y, u.aim, u.phase, fl, u.look, u.stun > 0 || !u.mate, u.drop);
      if (u.mate && u.sd > 0) {
        const m = u.mate,
          L = Math.hypot(m.x - u.x, m.y - u.y),
          a = Math.atan2(m.y - u.y, m.x - u.x),
          h = u.look;
        for (let i = 0; i < 9; i++) {
          const k = (i + 0.5) / 9,
            sag = (1 - h) * Math.sin(k * Math.PI) * 24,
            wob = h > 0.8 ? (Math.random() - 0.5) * 6 : 0,
            X = u.x + (m.x - u.x) * k,
            Q = u.y + (m.y - u.y) * k + wob,
            Z = 42 - sag + u.drop;
          r.addBox(X, Q, Z, L / 9 + 1, 2, 2, a, 0, 0.2, 0.14, 0.13, 3);
          r.addSpr(
            5,
            X,
            Q,
            Z + 1,
            L / 18 + 1,
            1.2 + h * 4.5,
            a,
            1,
            0.16,
            0.08,
            0.16 + h * h * 0.95,
          );
          if (h > 0.3 && i % 2) r.addLight(X, Q, 30, 90, 0.7 * h, 0.1 * h, 0.05 * h);
        }
      }
      continue;
    }
    if (u.kind === "sit") {
      sitter(r, u.x, u.y, u.aim, fl, u.up, u.bl, u.wd, u.stun > 0 ? 1 : 0, false, 0);
      if (u.st === 1)
        for (let i = -6; i <= 6; i++) {
          const a = u.aim + i * 0.2;
          r.addSpr(
            5,
            u.x + Math.cos(a) * 112,
            u.y + Math.sin(a) * 112,
            2,
            12,
            1.4,
            a + 1.57,
            1,
            0.16,
            0.08,
            u.wd * 0.9,
          );
        }
      r.addLight(u.x, u.y, 40, 110, 0.35 * (1 + u.wd), 0.05, 0.03);
      continue;
    }
    if (u.sp) {
      const pl = u === game.p;
      r.mark = pl ? 1 : 0;
      if (game.fall > 0.9) continue;
      const crest = crestOf(u.name);
      mech(
        r,
        {
          ...(crest && { crest }),
          x: u.x,
          y: u.y,
          z: u.z,
          lag: u.lag,
          dip: u.dip,
          sx: u.lx,
          sy: u.ly,
          wear: pl ? clamp(1 - u.hp / u.max, 0, 1) * 0.6 : clamp(1 - u.hp / u.max, 0, 1) * 0.8,
          leg: u.leg,
          aim: u.aim,
          phase: u.phase,
          flash: fl,
          wing: pl,
          rec: u.rec,
          slash: u.mel ? clamp(u.mel.t / 0.3, 0.01, 1) : 0,
          boost: clamp(u.boost, 0, 1),
          tone: u.tone,
          trim: pl ? game.paint[1] : u.team === 0 ? [0.4, 0.38, 0.34] : [0.55, 0.1, 0.08],
          eye: pl || u.team === 0 ? [0.75, 0.92, 1] : [1, 0.16, 0.1],
          t: game.t,
        },
        u.sp,
      );
      r.mark = 0;
      if (u.boost > 0.2)
        for (const q of [-4.5, 4.5]) {
          const c = Math.cos(u.aim),
            s = Math.sin(u.aim),
            L = 9 + u.boost * 13 + Math.random() * 5;
          r.addSpr(
            2,
            u.x - c * (15 + L * 0.6) - s * q,
            u.y - s * (15 + L * 0.6) + c * q,
            23,
            L,
            3,
            u.aim + Math.PI,
            1,
            0.55,
            0.38,
            Math.min(1, u.boost),
          );
        }
      r.addLight(
        u.x - Math.cos(u.aim) * 14,
        u.y - Math.sin(u.aim) * 14,
        16,
        60 + u.boost * 60,
        0.5 * u.boost,
        0.28 * u.boost,
        0.2 * u.boost,
      );
      if (pl) {
        r.addLight(
          u.x + Math.cos(u.aim) * 90,
          u.y + Math.sin(u.aim) * 90,
          10,
          130,
          0.22,
          0.24,
          0.27,
        );
        r.addLight(u.x, u.y - 8, 20, 62, 0.34, 0.36, 0.4);
      }
    } else {
      setWear(clamp(1 - u.hp / u.max, 0, 1));
      foe(
        r,
        (game.nu ? "n_" : "") + u.kind,
        u.x,
        u.y,
        u.z + (u.kind === "drone" ? Math.sin(game.t * 3 + u.sd) * 3 : u.drop),
        u.leg,
        u.aim,
        u.phase,
        fl,
        u.rec[0],
        game.t,
        u.st,
      );
      setWear(0);
    }
    if (u.kind === "gen") {
      r.addLight(u.x, u.y, 26, 150, 0.7, 0.2, 0.09);
      r.addSpr(1, u.x, u.y, 50, 24, 24, 0, 1, 0.4, 0.18, 0.6);
    }
    if (u.kind === "core") {
      r.addLight(u.x, u.y, 30, 190, 0.6, 0.2, 0.1);
      r.addSpr(1, u.x, u.y, 72, 30, 30, 0, 1, 0.4, 0.2, 0.8);
    } else if (u.kind === "truck") r.addLight(u.x, u.y, 20, 90, 0.7, 0.22, 0.1);
    else if (u.team === 1 && !game.alt?.frozen.has(u))
      r.addLight(
        u.x + Math.cos(u.aim) * 14,
        u.y + Math.sin(u.aim) * 14,
        u.z + 10,
        58,
        0.72,
        0.12,
        0.07,
      );
    if (u.kind === "plow") {
      r.addLight(u.x, u.y, 30, 120, 0.7, 0.3, 0.12);
      if (u.st === 1) {
        const c = Math.cos(u.leg),
          s = Math.sin(u.leg);
        for (const q of [-46, 46])
          r.addSpr(
            5,
            u.x + c * 420 - s * q,
            u.y + s * 420 + c * q,
            3,
            370,
            3,
            u.leg,
            1,
            0.14,
            0.07,
            (game.t * 12) % 1 > 0.4 ? 1 : 0.4,
          );
        for (let i = 0; i < 4; i++) {
          const k = 70 + ((game.t * 3 + i / 4) % 1) * 640;
          r.addSpr(2, u.x + c * k, u.y + s * k, 3, 34, 8, u.leg, 1, 0.2, 0.1, 0.7);
        }
      }
    }
    if (u.kind === "siren") {
      const g = 0.5 + 0.5 * Math.sin(game.t * 6);
      r.addSpr(1, u.x, u.y, 94, 40, 40, 0, 1, 0.16, 0.08, 0.4 + g * 0.6);
      r.addLight(u.x, u.y, 40, 190, 0.8 * g, 0.1 * g, 0.05 * g);
    }
    if (!game.nu && u.kind === "sniper" && u.st === 1) {
      const c = Math.cos(u.aim),
        s = Math.sin(u.aim),
        L = 800 * game.w.ray(u.x, u.y, u.x + c * 800, u.y + s * 800)[0];
      const k = u.t < 0.38 ? ((game.t * 24) % 1 > 0.5 ? 1 : 0.3) : 0.5;
      r.addSpr(2, u.x + (c * L) / 2, u.y + (s * L) / 2, 19, L / 2, 2.4, u.aim, 1, 0.14, 0.08, k);
    }
  }
  if (game.nu) drawTelegraphs(game, r);
  game.alt?.draw(r);
  if (game.hatsu === 1) {
    const s = itemAt(game.spots, 2);
    person(r, s.x, s.y + 4, 0, 1.57, 0, { coat: [0.42, 0.5, 0.46], h: 1.35, sit: true });
    r.addLight(s.x, s.y, 10, 60, 0.4, 0.3, 0.18);
  }
  if (game.cell && !game.cell.dead && r.vis(game.cell.x, game.cell.y, 90)) {
    const b = game.cell,
      k = 0.5 + 0.5 * Math.sin(game.t * 3);
    r.addBox(b.x, b.y + b.d / 2 + 0.5, 14, 7, 1.2, 1.4, 0, 0, 1, 0.74, 0.44, 3, k);
    r.addLight(b.x, b.y + b.d / 2 + 10, 12, 60, 0.4 * k, 0.28 * k, 0.13 * k);
  }
  for (const s of game.spots) {
    if (game.cell && s === game.spots[2]) {
      if (game.hatsu === 1) r.addSpr(3, s.x, s.y, 2, 58, 58, 0, 0.8, 0.92, 1, 0.35 + s.p * 0.5);
      continue;
    }
    if (!game.alt) foe(r, "recorder", s.x, s.y, 0, 0.4, 0, 0, 0, 0, game.t, s.done ? 1 : 0);
    if (!s.done) {
      r.addLight(s.x, s.y, 14, 100, 0.6, 0.7, 0.8);
      r.addSpr(3, s.x, s.y, 2, 58, 58, 0, 0.8, 0.92, 1, 0.35 + s.p * 0.5);
    }
  }
  if (game.exit) {
    r.addSpr(
      3,
      game.exit.x,
      game.exit.y,
      2,
      80,
      80,
      0,
      0.8,
      0.92,
      1,
      0.5 + 0.3 * Math.sin(game.t * 4),
    );
    r.addLight(game.exit.x, game.exit.y, 8, 130, 0.5, 0.6, 0.7);
  }
  const P = game.parts;
  const thin = (x: number, y: number, l: number) => {
    const d = Math.hypot(x - game.p.x, y - game.p.y - 6) - l * 0.4;
    return d > 90 ? 1 : 0.3 + (0.7 * Math.max(0, d)) / 90;
  };
  for (const q of P)
    if (q.k === 7) {
      const k = q.t / q.max;
      if (r.vis(q.x, q.y, q.len, q.z))
        r.addSpr(
          7,
          q.x,
          q.y,
          q.z,
          q.len,
          q.wid,
          q.rot + q.t * (q.sd - 0.5) * 0.5,
          q.r,
          q.g,
          q.b,
          q.a * (1 - k) * Math.min(1, k * 14) * thin(q.x, q.y, q.len),
          q.sd,
        );
    }
  for (const q of P)
    if (q.k === 0 || q.k === 4) {
      const k = q.t / q.max;
      r.addSpr(
        q.k,
        q.x,
        q.y,
        q.z,
        q.len,
        q.wid,
        q.rot + q.sd * 6 + (q.k === 0 ? q.t * 0.3 : q.t * 6),
        q.r,
        q.g,
        q.b,
        q.a * (q.k === 0 ? (1 - k) * Math.min(1, k * 9) * thin(q.x, q.y, q.len) : 1 - k * k),
        q.sd,
      );
    }
  for (const q of P)
    if (q.k === 6) {
      const k = q.t / q.max;
      r.addSpr(
        6,
        q.x,
        q.y,
        q.z,
        q.len,
        q.wid,
        q.rot + q.t * (q.sd - 0.5),
        k,
        q.g,
        q.b,
        q.a * Math.min(1, (1 - k) * 2.4),
        q.sd,
      );
      if (k < 0.45 && q.g > 0.5)
        r.addLight(q.x, q.y, q.z, q.len * 1.9, 0.55 * (1 - k * 2), 0.2 * (1 - k * 2), 0.05);
    }
  for (const q of P)
    if (q.k > 0 && q.k < 4)
      r.addSpr(
        q.k,
        q.x,
        q.y,
        q.z,
        q.len,
        q.wid,
        q.rot,
        q.r,
        q.g,
        q.b,
        q.a * (1 - q.t / q.max),
        q.sd,
      );
  for (const s of game.shots) {
    if (s.age < 0) continue;
    const a = Math.atan2(s.vy, s.vx),
      e = s.team === 1,
      L = s.turn ? 7 : e ? 7 + s.big * 2.5 : 13 + s.big * 5,
      W = s.turn ? 2.4 : e ? 3.2 + s.big * 1.1 : 1.7 + s.big * 0.9;
    r.addSpr(2, s.x, s.y, s.z, L, W, a, 1, e ? 0.17 : 0.84, e ? 0.09 : 0.66, 1);
    if (e) r.addSpr(1, s.x, s.y, s.z, W * 3.6, W * 3.6, 0, 1, 0.1, 0.05, 0.55);
    r.addLight(s.x, s.y, s.z, e ? 44 : 52, e ? 0.6 : 0.4, e ? 0.1 : 0.3, e ? 0.05 : 0.22);
  }
  for (const q of game.smol) {
    const k = Math.min(1, q.t * 0.25) * (0.7 + 0.3 * Math.sin(game.t * 7 + q.x));
    r.addLight(q.x, q.y, 6, q.s * 1.1, 0.3 * k, 0.1 * k, 0.03 * k);
  }
  for (const l of game.fl) {
    const k = 1 - l.t / l.max;
    r.addLight(l.x, l.y, l.z, l.rad, l.r * k, l.g * k, l.b * k);
  }
}
