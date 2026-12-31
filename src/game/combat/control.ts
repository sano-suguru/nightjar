import { weaponSlots } from "../../content/equipment";
import { angleDelta, TILT } from "../../core/geometry";
import type { MechControl, Unit } from "../entities";
import type { BattleView, Game } from "../game";
import { thru } from "./cover";
import { repair } from "./mech";

function pickTarget(game: Game): Unit | null {
  let best: Unit | null = null,
    bs = 1e9;
  const p = game.p;
  for (const u of game.u) {
    if (u.team !== 1 || u.dead || u.drop > 60 || u.st < 0 || u === game.mercy) continue;
    const d = Math.hypot(u.x - p.x, u.y - p.y);
    if (d > 600 || game.alt?.frozen.has(u)) continue;
    let s = d;
    if (!hasLineOfSight(game, p, u)) s += 380;
    if (u === game.target) s -= 70;
    if (u.kind === "truck") s -= 60;
    if (u.obj && d < 420) s -= 40;
    if (s < bs) {
      bs = s;
      best = u;
    }
  }
  return best;
}

function hasLineOfSight(game: Game, a: Unit, b: Unit) {
  return (
    b.kind === "drone" ||
    b.kind === "wturret" ||
    b.kind === "gill" ||
    b.kind === "whale" ||
    b.kind === "survey" ||
    thru(b.perch, () => game.w.los(a.x, a.y, b.x, b.y))
  );
}

export function playerControl(game: Game, r: BattleView, dt: number): MechControl {
  const i = game.inp,
    p = game.p,
    B = i.buf;
  i.read();
  for (const [n, k] of weaponSlots) {
    B[k] = Math.max(0, B[k] - dt);
    if (game.used.w[n] !== game.seenW[n]) {
      game.seenW[n] = game.used.w[n];
      B[k] = 0;
    }
  }
  let aim = p.aim,
    tgt: Unit | null = null;
  const rs = Math.hypot(i.rx || 0, i.ry || 0),
    auto = i.touch || (i.pad && rs < 0.3);
  if (auto) {
    game.target = tgt = pickTarget(game);
    if (tgt) {
      aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      game.mouseAim = [tgt.x, tgt.y];
    } else if (Math.hypot(i.mx, i.my) > 0.2) aim = Math.atan2(i.my, i.mx);
  } else if (i.pad) {
    aim = Math.atan2(i.ry, i.rx);
    let bs = 0.42;
    for (const u of game.u)
      if (u.team === 1 && !u.dead && u.drop < 60 && !(u.st < 0)) {
        const d = Math.hypot(u.x - p.x, u.y - p.y);
        if (d > 640) continue;
        const k =
          Math.abs(angleDelta(aim, Math.atan2(u.y - p.y, u.x - p.x))) *
          (1 - (1 / (1 + d / 90)) * 0.5);
        if (k < bs) {
          bs = k;
          tgt = u;
        }
      }
    game.target = tgt;
    if (tgt) aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    game.mouseAim = tgt ? [tgt.x, tgt.y] : [p.x + i.rx * 260, p.y + i.ry * 260];
  } else {
    const [x, y] = r.toWorld(i.mouse[0], i.mouse[1], 18);
    game.mouseAim = [x, y];
    aim = Math.atan2(y - p.y, x - p.x);
    let bs = 95;
    for (const u of game.u)
      if (u.team === 1 && !u.dead && u.drop < 60 && !(u.st < 0)) {
        const d = Math.hypot(u.x - x, u.y - (u.z - 0) * TILT - y) - u.r;
        if (d < bs) {
          bs = d;
          tgt = u;
        }
      }
    game.target = tgt;
  }
  const far =
    tgt &&
    !auto &&
    !i.pad &&
    Math.hypot(tgt.x - game.mouseAim[0], tgt.y - tgt.z * TILT - game.mouseAim[1]) - tgt.r > 26;
  const il =
      (i.l || B.l > 0) &&
      !(
        i.r &&
        !i.touch &&
        game.spec.wp[1].kind === "melee" &&
        !game.u.some(
          (u) => u.team === 1 && !u.dead && u.drop < 40 && Math.hypot(u.x - p.x, u.y - p.y) < 200,
        )
      ),
    ib = i.b || B.b > 0;
  let fr = i.r || B.r > 0;
  if (
    i.touch &&
    game.autoFire &&
    !(game.alt?.kind === "sneak" && game.alt.hot <= 0) &&
    tgt &&
    !fr
  ) {
    const w = game.spec.wp[0];
    fr =
      Math.hypot(tgt.x - p.x, tgt.y - p.y) < w.range * 0.92 &&
      hasLineOfSight(game, p, tgt) &&
      !p.burn;
  }
  const c: MechControl = {
    mx: i.mx,
    my: i.my,
    aim,
    fire: [fr, il, ib],
    dash: i.pressDash,
    hold: i.dash && p.dashT <= 0,
    tgt,
  };
  if (far) {
    const w = game.spec.wp[2];
    if (!(w.kind === "missile" && ib)) c.tgt = null;
    else if (i.r || i.l) {
      c.fire[0] = c.fire[1] = false;
    }
  }
  if (i.pressRepair) repair(game, p);
  i.pressDash = i.pressRepair = false;
  return c;
}
