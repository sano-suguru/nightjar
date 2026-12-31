import { TAU } from "../../core/geometry";
import { blockEdge } from "../../world/roads";
import type { Rect } from "../../world/shaftmap";
import { dust, particle, volumeAt } from "../effects";
import type { Game } from "../game";
import { damageUnit } from "./damage";
import { damageBuilding, debris, hitTanks } from "./terrain";

export function updateCollapses(game: Game, dt: number) {
  for (const b of game.fallB) {
    const q = b.top;
    q.t += dt;
    if (!q.hit && Math.random() < dt * 30)
      dust(game, b.x + (Math.random() - 0.5) * b.w, b.y + (Math.random() - 0.5) * b.d, 1, 20, 0.45);
    if (q.hit || q.t < 1.35) continue;
    q.hit = true;
    const L = Math.min(b.h, 210),
      S = q.ax ? b.d : b.w,
      cx = b.x + q.ax * (b.w / 2 + L / 2),
      cy = b.y + q.ay * (b.d / 2 + L / 2),
      hw = q.ax ? L / 2 : S / 2,
      hd = q.ax ? S / 2 : L / 2,
      v = volumeAt(game, cx, cy);
    game.snd.play("big", v);
    game.shake = Math.min(16, game.shake + 11 * v);
    for (let i = 0; i < 44; i++) {
      const x = cx + (Math.random() - 0.5) * hw * 2.3,
        y = cy + (Math.random() - 0.5) * hd * 2.3,
        c = 0.26 + Math.random() * 0.24,
        a = Math.atan2(y - cy, x - cx);
      particle(game, 0, x, y, 6 + Math.random() * 20, {
        vx: Math.cos(a) * 130,
        vy: Math.sin(a) * 130,
        vz: 20,
        drag: 1.7,
        len: 30 + Math.random() * 16,
        wid: 30 + Math.random() * 16,
        grow: 34,
        max: 1.6 + Math.random() * 2.2,
        r: c,
        g: c,
        b: c * 1.04,
        a: 0.95,
      });
    }
    {
      const n = Math.max(6, ((hw * hd) / 420) | 0);
      for (let i = 0; i < Math.min(22, n); i++)
        game.w.debris.push({
          x: cx + (Math.random() - 0.5) * hw * 1.8,
          y: cy + (Math.random() - 0.5) * hd * 1.8,
          w: 12 + Math.random() * 26,
          d: 9 + Math.random() * 18,
          h: 4 + Math.random() * 11,
          yaw: Math.random() * 3,
          s: Math.random(),
          t: b.tone,
        });
      if (game.w.debris.length > 160) game.w.debris.splice(0, game.w.debris.length - 160);
    }
    for (let i = 0; i < 5; i++)
      debris(
        game,
        cx + (Math.random() - 0.5) * hw * 2,
        cy + (Math.random() - 0.5) * hd * 2,
        20,
        4,
        220,
      );
    for (const u of game.u.slice())
      if (
        !u.dead &&
        u.kind !== "drone" &&
        u.kind !== "core" &&
        Math.abs(u.x - cx) < hw + u.r * 0.5 &&
        Math.abs(u.y - cy) < hd + u.r * 0.5
      ) {
        game.cause = "倒れた建物";
        damageUnit(game, u, u === game.p ? 420 : 760, 420, b.x, b.y, u === game.p ? null : game.p);
      }
    for (const o of game.w.b)
      if (
        o !== b &&
        !o.dead &&
        o.hp < 1e7 &&
        Math.abs(o.x - cx) < hw + o.w / 2 &&
        Math.abs(o.y - cy) < hd + o.d / 2
      ) {
        if (o.prop) game.crush(o);
        else {
          game.hv = [q.ax, q.ay];
          damageBuilding(game, o, 420);
        }
      }
    hitTanks(game, cx, cy, Math.min(hw, hd), 99);
    // 床が保つかどうか。道と、任務に要る場所は抜けない
    const r: Rect = {
        x0: Math.max(cx - hw * 0.82, blockEdge(cx, false)),
        x1: Math.min(cx + hw * 0.82, blockEdge(cx, true)),
        y0: Math.max(cy - hd * 0.82, blockEdge(cy, false)),
        y1: Math.min(cy + hd * 0.82, blockEdge(cy, true)),
      },
      near = (x: number, y: number, m: number) =>
        x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m;
    if (
      game.w.kind === "shaft" ||
      b.h < 84 ||
      game.w.holes >= 7 ||
      r.x1 - r.x0 < 46 ||
      r.y1 - r.y0 < 46 ||
      near(1200, 2270, 120) ||
      game.spots.some((s) => near(s.x, s.y, 70)) ||
      game.w.vents.some((s) => near(s.x, s.y, 40)) ||
      (game.core && near(game.core.x, game.core.y, 160)) ||
      game.u.some((u) => u.kind === "gen" && near(u.x, u.y, 60)) ||
      game.w.b.some(
        (o) =>
          !o.dead &&
          o.prop !== 1 &&
          o.prop !== 2 &&
          o.x + o.w / 2 > r.x0 - 4 &&
          o.x - o.w / 2 < r.x1 + 4 &&
          o.y + o.d / 2 > r.y0 - 4 &&
          o.y - o.d / 2 < r.y1 + 4,
      )
    )
      continue;
    game.w.holes++;
    game.pit.push({ r, t: 1.05 });
    game.snd.play("crush", v);
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU;
      game.w.scar.line(
        cx,
        cy,
        Math.cos(a),
        Math.sin(a),
        Math.min(hw, hd) * (0.6 + Math.random() * 0.5),
        4,
        200,
        1,
      );
    }
  }
  game.fallB = game.fallB.filter((b) => b.top.t < 2.2);
  for (const q of game.pit) {
    q.t -= dt;
    const r = q.r,
      w = r.x1 - r.x0,
      h = r.y1 - r.y0;
    if (Math.random() < dt * 26)
      dust(game, r.x0 + Math.random() * w, r.y0 + Math.random() * h, 1, 12, 0.5);
    if (q.t > 0) continue;
    game.w.cutDeck(r);
    game.snd.play("fell", volumeAt(game, r.x0 + w / 2, r.y0 + h / 2));
    game.shake = Math.min(12, game.shake + 7);
    const nx = Math.max(2, Math.round(w / 34)),
      ny = Math.max(2, Math.round(h / 34));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        game.w.chunks.push({
          x: r.x0 + ((i + 0.5) * w) / nx,
          y: r.y0 + ((j + 0.5) * h) / ny,
          z: 0,
          vz: -Math.random() * 150,
          w: (w / nx) * 0.96,
          d: (h / ny) * 0.96,
          yaw: 0,
          sp: (Math.random() - 0.5) * 0.9,
          s: Math.random(),
        });
    for (const b of game.w.b)
      if (
        b.x + b.w * 0.3 > r.x0 &&
        b.x - b.w * 0.3 < r.x1 &&
        b.y + b.d * 0.3 > r.y0 &&
        b.y - b.d * 0.3 < r.y1
      ) {
        b.dead = true;
        b.prop = 7;
      }
    for (let i = 0; i < 12; i++) {
      const e = (Math.random() * 4) | 0,
        x = e < 2 ? r.x0 + Math.random() * w : e === 2 ? r.x0 : r.x1,
        y = e < 2 ? (e ? r.y0 : r.y1) : r.y0 + Math.random() * h;
      debris(game, x, y, 4, 2, 90);
      dust(game, x, y, 1, 26, 0.5);
    }
    game.w.debris = game.w.debris.filter(
      (k) => !(k.x > r.x0 && k.x < r.x1 && k.y > r.y0 && k.y < r.y1),
    );
    game.w.tanks = game.w.tanks.filter(
      (k) => !(k.x > r.x0 && k.x < r.x1 && k.y > r.y0 && k.y < r.y1),
    );
    for (const u of game.u)
      if (
        !u.dead &&
        u !== game.p &&
        u.kind !== "drone" &&
        !u.sp &&
        u.kind !== "whale" &&
        u.x > r.x0 &&
        u.x < r.x1 &&
        u.y > r.y0 &&
        u.y < r.y1
      ) {
        game.down.push({ u, z: 0, v: 0 });
        u.dead = true;
        if (u.mate) {
          u.mate.mate = null;
          u.mate.stun = 8;
        }
        game.kills++;
      }
  }
  game.pit = game.pit.filter((q) => q.t > 0);
  for (const d of game.down) {
    d.v += 700 * dt;
    d.z -= d.v * dt;
  }
  game.down = game.down.filter((d) => d.z > -2600);
}
