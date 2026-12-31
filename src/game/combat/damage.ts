import { angleDelta, clamp, TAU } from "../../core/geometry";
import { dust, explosion, flashLight, particle, shockRing, sparks, volumeAt } from "../effects";
import type { Unit } from "../entities";
import type { Game } from "../game";
import { wound } from "./cover";
import { damageBuilding, digGround, hitTanks } from "./terrain";

/** 自機の装備の癖 */
function modifyDamage(game: Game, u: Unit, d: number, imp: number): [number, number] {
  const L = game.lo,
    w = game.src,
    p = game.p,
    dist = Math.hypot(u.x - p.x, u.y - p.y) || 1;
  if (w === "rifle") {
    if (game.focus.u !== u || game.t > game.focus.t) game.focus = { u, n: 0, t: 0 };
    game.focus.n++;
    game.focus.t = game.t + 2;
    d *= 1 + Math.min(0.45, game.focus.n * 0.035);
  }
  if ((w === "mg" || w === "mgL") && u.stun > 0) d *= 1.45;
  if ((w === "sg" || w === "sgL") && dist < 105) {
    imp *= 1.6;
    if (u.poise < 1e4 && u.kind !== "sit" && u.kind !== "turret") {
      u.vx += ((u.x - p.x) / dist) * 70;
      u.vy += ((u.y - p.y) / dist) * 70;
    }
  }
  if (w === "dmr" && (!u.awake || dist > 400)) d *= 1.5;
  if (w === "pile" && u.stun > 0) d *= 1.8;
  if (w === "blade") {
    p.en = Math.min(game.spec.en, p.en + 160);
    if (p.burn) p.burn = false;
  }
  if (w === "burst") {
    if (game.focus.u !== u || game.t > game.focus.t) game.focus = { u, n: 0, t: game.t + 0.5 };
    if (++game.focus.n >= 3) {
      imp += 90;
      game.focus.n = 0;
    }
  }
  if (game.edge2 > 0) d *= 1.35;
  if (L.gen === "ro2") d *= 1 + (0.18 * p.en) / game.spec.en;
  return [d, imp];
}

export function damageUnit(
  game: Game,
  u: Unit,
  d: number,
  imp: number,
  x: number,
  y: number,
  by: Unit | null,
) {
  if (u === game.mercy && game.mercyT < 2) return;
  if (by === game.p && u !== game.p) [d, imp] = modifyDamage(game, u, d, imp);
  if (game.nu && by === game.p && u !== game.p && u.team === 1)
    [d, imp] = wound(game, u, d, imp, x, y);
  if (u === game.p) {
    if (game.cond.includes("elite")) {
      d *= 1.35;
      imp *= 1.2;
    }
    if (game.easy) {
      d *= 0.6;
      imp *= 0.7;
    }
    if (game.lo.body === "yoroi" && Math.abs(angleDelta(u.aim, Math.atan2(y - u.y, x - u.x))) < 0.9)
      d *= 0.8;
  }
  if (u.kind === "plow" && u.stun <= 0) {
    d *= 0.38;
    imp *= 0.5;
    if (by === game.p) game.tip = u.obj ? "ram" : "plow";
  }
  if (game.m.type === "duel" && u === game.boss && !game.mercy)
    d = Math.min(d, Math.max(0, u.hp - u.max * 0.12));
  if (u.dead || (game.result && u === game.p)) return;
  if (u === game.p && game.m.id === "m1" && !game.cond.length) {
    d *= 0.62;
    imp *= 0.7;
  }
  if (u === game.p && by && by !== game.p) game.killer = by.name;
  else if (u === game.p) {
    game.killer = game.cause;
    if (game.cause === "熱槽の爆発") game.tip = "tank";
  }
  if (!u.awake && game.alt?.still(u)) {
    if (game.alt.frozen.has(u)) d *= 0.22;
    else if (by === game.p && ["blade", "pile", "nata"].includes(game.src)) {
      d *= 5;
      imp *= 3;
    } else u.awake = true;
  } else if (!u.awake) {
    u.awake = true;
    for (const q of game.u)
      if (q.team === 1 && Math.hypot(q.x - u.x, q.y - u.y) < 260) q.awake = true;
  }
  if (
    !game.nu &&
    u.kind === "shield" &&
    !(by === game.p && game.src === "nata") &&
    Math.abs(angleDelta(u.aim, Math.atan2(y - u.y, x - u.x))) < 0.95 &&
    u.stun <= 0
  ) {
    d *= 0.18;
    imp *= 0.7;
    sparks(game, x, y, 20, 3, u.aim, 2, false);
  }
  if (u.drop > 60 || (u.st < 0 && u.kind === "sit")) return;
  if (u.kind === "sit" && u.stun <= 0 && u.guard > 0) {
    const mel = !!by?.mel;
    d *= mel ? 0.4 : 0.14;
    imp *= mel ? 0.8 : 0.4;
    sparks(game, x, y, 30, 4, Math.atan2(y - u.y, x - u.x), 1.6, false);
    if (mel) game.snd.play("clash", 0.5);
  }
  if ((u.kind === "whale" || u.kind === "gill") && by?.mel) d *= 1.5;
  if (u.kind === "gill" && !u.st) {
    d *= 0.08;
    if (by === game.p) {
      game.tip = "gill";
      sparks(game, x, y, 14, 3, Math.random() * TAU, 2, false);
    }
  }
  if (u.kind === "crowd") d = (d > 1000 ? 900 : d) * (game.easy ? 0.1 : 0.17);
  if (u.kind === "core")
    d *=
      (game.m.type === "last" ? 0.46 : 0.4) *
      (u.hp < u.max * 0.4 ? 0.6 : 1) *
      (game.easy ? 0.55 : 1);
  if (u.stun > 0) d *= 1.6;
  if (by && by.mul !== 1) {
    d *= by.mul;
    imp *= 0.55;
  }
  if (u === game.p) {
    d *= 1;
    game.taken += d;
    {
      const far = (q: Unit) => Math.hypot(q.x - game.p.x, q.y - game.p.y) > 300,
        a = Math.atan2(y - game.p.y, x - game.p.x),
        a2 = by && by !== game.p ? Math.atan2(by.y - game.p.y, by.x - game.p.x) : a,
        h = game.hits.find((k) => Math.abs(angleDelta(k.a, a2)) < 0.3 && k.t < 0.9);
      if (h) {
        h.t = 0;
        h.d += d;
        h.a = a2;
        if (h.d > 240 && by && by !== game.p) h.n = far(by) ? by.name : "";
      } else
        game.hits.push({
          a: a2,
          t: 0,
          d,
          n: d > 240 ? (by && by !== game.p ? (far(by) ? by.name : "") : game.cause) : "",
        });
      if (game.hits.length > 6) game.hits.shift();
    }
    game.hurtV = Math.min(1, game.hurtV + d / 500);
    game.shake = Math.min(14, game.shake + d / 60);
    game.snd.play("hurt", clamp(d / 200, 0.35, 1));
    game.inp.rumble(clamp(d / 500, 0.15, 1), 90 + Math.min(260, d * 0.4));
    if (game.p.hp > game.p.max * 0.3 && game.p.hp - d <= game.p.max * 0.3) {
      game.snd.play("alert");
      game.once("low", () =>
        game.say(
          "ツグミ",
          game.p.kits
            ? "損傷が大きい。修理剤、残ってるでしょう。使って。"
            : "損傷が大きい。……いったん離れて。",
        ),
      );
    }
  } else if (by === game.p) game.snd.play("hit");
  if (u.kind === "dummy") {
    game.sum += d;
    game.last5 = 4;
  }
  const b0 = u.brk;
  u.hp -= d;
  if (u === game.p && u.hp < u.max * 0.6 && u.kits) game.tip = "fix";
  u.flash = 1;
  u.stagT = 1.1;
  if (u.team === 1) {
    const k = 1 - u.hp / u.max;
    u.brk = k > 0.75 ? 2 : k > 0.45 ? 1 : 0;
    if (u.brk > b0 && u.hp > 0 && u.kind !== "drone") {
      const a = Math.atan2(u.y - y, u.x - x);
      for (let i = 0; i < 6; i++) {
        const q = a + (Math.random() - 0.5) * 1.8,
          v = 70 + Math.random() * 170,
          l = 3 + Math.random() * 6;
        particle(game, 4, u.x, u.y, 22, {
          vx: Math.cos(q) * v,
          vy: Math.sin(q) * v,
          vz: 90 + Math.random() * 140,
          grav: 480,
          len: l,
          wid: l * 0.55,
          rot: q,
          max: 1.4 + Math.random(),
          r: 0.3,
          g: 0.3,
          b: 0.31,
          drag: 0.5,
        });
      }
      sparks(game, u.x, u.y, 24, 9, a, 2, true);
      game.snd.play("crush", volumeAt(game, u.x, u.y) * 0.8);
    }
  }
  if (u.sp) {
    u.dv += Math.min(60, d * 0.09);
    const l = Math.hypot(u.x - x, u.y - y) || 1;
    u.lx += ((u.x - x) / l) * Math.min(2.4, d * 0.006);
    u.ly += ((u.y - y) / l) * Math.min(2.4, d * 0.006);
  }
  if (u.stun <= 0 && u.poise < 1e8 && !(u === game.p && game.t < game.calmT)) {
    u.stag += imp;
    if (u.stag >= u.poise) {
      u.stag = 0;
      if (u === game.p) {
        game.tip = "stun";
        game.calmT = game.t + 5;
      } else if (by === game.p && u.kind !== "dummy")
        game.tip = game.nu && ["walker", "shield", "sniper"].includes(u.kind) ? "kick" : "break";
      u.stun =
        u === game.p ? (game.lo.body === "tsuchi" ? 0.5 : 1.0) : u.kind === "whale" ? 4 : 2.3;
      u.mel = null;
      game.snd.play("stun", volumeAt(game, u.x, u.y));
      shockRing(game, u.x, u.y, 70, 1, 1, 1);
      flashLight(game, u.x, u.y, 24, 160, 1, 1, 1, 0.3);
      if (u.sp) game.stop = 0.05;
    }
  }
  if (u.hp <= 0) destroyUnit(game, u, by);
}

export function destroyUnit(game: Game, u: Unit, by: Unit | null) {
  if (u.kind === "dummy") {
    u.hp = u.max;
    u.stun = 1.6;
    u.brk = 0;
    shockRing(game, u.x, u.y, 60, 1, 0.9, 0.8);
    game.snd.play("stun", 0.7);
    return;
  }
  if (u.kind === "crowd") {
    u.hp = 0;
    u.dead = true;
    return;
  }
  u.hp = 0;
  u.dead = true;
  if (u.mate) {
    u.mate.stun = 8;
    u.mate.mate = null;
    u.mate = null;
  }
  const big =
    u.kind === "plow"
      ? 90
      : u.kind === "siren"
        ? 56
        : u.kind === "gen"
          ? 95
          : u.kind === "sit"
            ? 80
            : u.kind === "whale" || u.kind === "core"
              ? 130
              : u.sp
                ? 80
                : u.kind === "tank" ||
                    u.kind === "truck" ||
                    u.kind === "wturret" ||
                    u.kind === "gill"
                  ? 62
                  : 36;
  if (
    (u.kind === "walker" || u.kind === "shield" || u.kind === "sniper") &&
    u.z < 5 &&
    game.w.onDeck(u.x, u.y, 8) &&
    Math.random() < 0.55
  ) {
    game.husks.push({ u, t: 0, a: (Math.random() - 0.5) * 1.2 });
    if (game.husks.length > 14) game.husks.shift();
    game.snd.play("slab", volumeAt(game, u.x, u.y) * 0.45);
    sparks(game, u.x, u.y, 20, 8, Math.random() * TAU, 3, true);
    dust(game, u.x, u.y, 4, 9, 0.4);
  } else
    explosion(
      game,
      u.x,
      u.y,
      u.z + 14,
      big,
      u.kind === "drone" ? "air" : u.kind === "truck" || u.kind === "gen" ? "tank" : "",
    );
  if (u.team === 1 && by === game.p) game.kills++;
  if (big > 70) {
    game.stop = 0.12;
    for (let i = 0; i < 7; i++)
      game.late.push([
        0.15 + i * 0.2,
        u.x + (Math.random() - 0.5) * u.r * 1.8,
        u.y + (Math.random() - 0.5) * u.r * 1.8,
        40 + Math.random() * 30,
      ]);
  }
  if (u.kind === "gen") {
    game.w.vents.push({ x: u.x, y: u.y, r: 90 });
    areaDamage(game, u.x, u.y, 130, 320, 120, -1, game.p);
  }
  if (u.kind === "truck") {
    game.w.vents.push({ x: u.x, y: u.y, r: 80 });
    areaDamage(game, u.x, u.y, 90, 260, 120, -1, game.p);
  }
  if (game.target === u) game.target = null;
}

export function areaDamage(
  game: Game,
  x: number,
  y: number,
  rad: number,
  d: number,
  imp: number,
  team: number,
  by: Unit,
) {
  for (const u of game.u) {
    if (u.dead || u.team === team || (team === 1 && u.team === 1)) continue;
    const l = Math.max(0, Math.hypot(u.x - x, u.y - y) - u.r);
    if (l < rad) {
      const k = 1 - (l / rad) * 0.6;
      damageUnit(game, u, d * k, imp * k, x, y, by);
    }
  }
  hitTanks(game, x, y, rad * 0.7, 99);
  for (let i = 0; i < 5; i++)
    digGround(
      game,
      x + (Math.random() - 0.5) * rad * 0.8,
      y + (Math.random() - 0.5) * rad * 0.8,
      rad * 0.42,
      255,
    );
  for (const b of game.w.b)
    if (
      !b.dead &&
      Math.abs(b.x - x) < b.w / 2 + rad * 0.6 &&
      Math.abs(b.y - y) < b.d / 2 + rad * 0.6
    ) {
      game.hv = [b.x - x, b.y - y];
      damageBuilding(game, b, d * 1.6);
    }
}
