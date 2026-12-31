import { angleDelta } from "../../core/geometry";
import type { Building } from "../../world/world";
import { shockRing, sparks } from "../effects";
import type { Unit } from "../entities";
import type { Game } from "../game";

const { sin, cos, atan2, abs, max } = Math;
/** 盾が守る角度の半分 */ export const ARC = 0.95;
const MELEE = new Set(["blade", "pile", "nata"]),
  GUN = new Set(["rifle", "mg", "mgL", "dmr", "burst", "laser"]),
  MIS = new Set(["ms4", "vt8"]);
/** 建物を無いものとして確かめる(屋根の上の相手に使う) */
export function thru<T>(b: Building | null | undefined, f: () => T): T {
  if (!b || b.dead) return f();
  b.dead = true;
  try {
    return f();
  } finally {
    b.dead = false;
  }
}
/** 損傷の決まり。盾の向き、砲台の背中、武器の役割 */
export function wound(
  g: Game,
  u: Unit,
  d: number,
  imp: number,
  x: number,
  y: number,
): [number, number] {
  if (u.sp || u.kind === "sit" || u.kind === "plow") return [d, imp];
  const w = g.src,
    side = abs(angleDelta(u.aim, atan2(y - u.y, x - u.x))),
    mel = MELEE.has(w);
  if (GUN.has(w)) imp *= 0.7;
  if (mel) {
    imp *= 1.35;
    if (u.stun <= 0 && u.poise < 1e8) d *= 0.62;
  }
  if (MIS.has(w) && u.poise < 1e4 && u.kind !== "drone") {
    if (u.st === 1 || (u.st === 3 && u.kind === "tank")) {
      u.st = u.kind === "turret" ? 1 : 0;
      u.t = max(u.t, 1.4);
      shockRing(g, u.x, u.y, 34, 1, 1, 1);
    } else u.t = max(u.t, 0.7);
  }
  if (u.stun <= 0 && u.kind === "shield") {
    if (side < ARC && w !== "nata" && w !== "hg" && w !== "ray") {
      sparks(g, x, y, 20, 3, u.aim, 2, false);
      if (!mel) {
        g.tip = "guard";
        d *= 0.16;
        imp *= 0.5;
      } else {
        d *= 0.3;
        g.snd.play("clash", 0.5);
      }
    } else {
      d *= 1.3;
      imp *= 1.7;
    }
  }
  if (u.stun <= 0 && u.kind === "turret" && side > 1.9) {
    d *= 2;
    imp *= 1.6;
  }
  return [d, imp];
}
/** 盾の板は体より広く、後ろの味方への弾も止める */
export const plate = (u: Unit, x: number, y: number, pad: number) => {
  const c = cos(u.aim),
    s = sin(u.aim),
    dx = x - u.x,
    dy = y - u.y,
    f = dx * c + dy * s,
    q = -dx * s + dy * c;
  return f > 4 && f < 22 + pad && abs(q) < 31;
};
