import { repair } from "../combat/mech";
import type { MechControl, Unit } from "../entities";
import type { Game } from "../game";

export function aceControl(game: Game, u: Unit, dt: number): MechControl {
  if (!u.sp) throw new Error("エース機の装備が未設定です");
  let t = game.p;
  if (u.team === 0) {
    let bd = 1e9;
    for (const q of game.u)
      if (q.team === 1 && !q.dead && q.drop < 5) {
        const l = Math.hypot(q.x - u.x, q.y - u.y);
        if (l < bd) {
          bd = l;
          t = q;
        }
      }
  }
  const dx = t.x - u.x,
    dy = t.y - u.y,
    d = Math.hypot(dx, dy),
    see = game.w.los(u.x, u.y, t.x, t.y),
    a = Math.atan2(dy, dx),
    w = u.sp.wp;
  u.t -= dt;
  u.t2 -= dt;
  if (u.t2 <= 0) {
    u.t2 = 0.8 + Math.random() * 1.3;
    if (Math.random() < 0.55) u.sd *= -1;
  }
  let best = Math.min(w[0].range * 0.62, 330);
  if (u.st) best = 40;
  let ma = a + u.sd * 1.45;
  if (!see) ma = game.w.dir(game.fP, u.x, u.y, t.x, t.y);
  else if (d > best + 50) ma = a + u.sd * 0.55;
  else if (d < best - 60) ma = a + u.sd * 2.35;
  if (u.st) ma = a;
  let dash = false;
  if (u.dashCd < -0.35 && !u.burn && u.en > 320)
    for (const s of game.shots) {
      if (s.team === u.team) continue;
      const ex = u.x - s.x,
        ey = u.y - s.y,
        l = Math.hypot(ex, ey);
      if (
        l < 150 &&
        (ex * s.vx + ey * s.vy) / (l * Math.hypot(s.vx, s.vy) + 1) > 0.94 &&
        Math.random() < (s.dmg > 200 || s.tgt ? 0.5 : 0.05)
      ) {
        dash = true;
        ma = Math.atan2(s.vy, s.vx) + u.sd * 1.57;
        break;
      }
    }
  if (!dash && u.dashCd < -1.6 && Math.random() < dt * 0.6 && u.en > 500) dash = true;
  u.st = 0;
  if (t.stun > 0.3 && d < 340 && w[1].kind === "melee" && u.cd[1] <= 0) {
    u.st = 1;
    if (d > 130 && u.dashCd < 0) {
      dash = true;
      ma = a;
    }
  }
  if (u.team === 0 && t === game.p)
    return {
      mx: d > 120 ? Math.cos(a) : 0,
      my: d > 120 ? Math.sin(a) : 0,
      aim: a,
      fire: [false, false, false],
      dash: false,
      hold: false,
      tgt: null,
    };
  if (u.hp < u.max * 0.38 && u.kits > 0 && !(u.stun > 0)) {
    repair(game, u);
    if (u.team === 1) {
      game.tip = "foefix";
      game.snd.play("repair", 0.7);
    }
  }
  const live = see && u.t <= 0 && !game.p.dead,
    burst = (game.t * 0.55 + (u.sd > 0 ? 0.3 : 0)) % 1 < 0.62;
  return {
    mx: Math.cos(ma),
    my: Math.sin(ma),
    aim: a,
    fire: [
      live && burst && d < w[0].range * 0.95,
      live &&
        (w[1].kind === "melee"
          ? d < 150 && (u.st > 0 || Math.random() < dt * 1.6)
          : d < w[1].range * 0.85),
      u.t <= 0 && d < w[2].range && Math.random() < dt * 1.1,
    ],
    dash,
    hold: !see || d > 460,
    tgt: t,
  };
}
