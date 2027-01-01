import { fireSounds, type WeaponIndex } from "../../content/equipment";
import { angleDelta, clamp, TAU, CUT_R } from "../../core/geometry";
import { dust, flashLight, particle, shockRing, sparks, volumeAt } from "../effects";
import type { Unit } from "../entities";
import type { Game } from "../game";
import { thru } from "./cover";
import { damageUnit } from "./damage";
import { damageBuilding, debris, digGround, hitTanks } from "./terrain";

export function fireWeapon(game: Game, u: Unit, i: WeaponIndex, a: number, tgt: Unit | null) {
  if (!u.sp) return;
  const w = u.sp.wp[i],
    pl = u === game.p;
  if (pl) game.used.w[i]++;
  u.cd[i] = w.cd * (pl ? 1 : 1.25);
  u.rec[i] = 1;
  if (w.en) {
    u.en -= w.en;
    u.enT = 0.5;
    if (u.en <= 0) {
      u.en = 0;
      u.burn = true;
    }
  }
  if (pl && w.ammo > 0) game.spentAmmo += w.cost * (w.kind === "missile" ? w.n : 1);
  if (w.kind === "melee") {
    const far = !!tgt && Math.hypot(tgt.x - u.x, tgt.y - u.y) > tgt.r + 34;
    u.mel = { t: 0, w, a, hit: new Set(), far };
    game.snd.play(fireSounds[w.vis], volumeAt(game, u.x, u.y));
    return;
  }
  if (w.ammo > 0) u.ammo[i] -= w.kind === "missile" ? w.n : 1;
  const sd = i === 0 ? 13 : i === 1 ? -13 : 9,
    fw = i === 2 ? 26 : 30,
    z = i === 2 ? 32 : 20,
    c = Math.cos(a),
    s = Math.sin(a),
    x = u.x + c * fw - s * sd,
    y = u.y + s * fw + c * sd,
    v = volumeAt(game, u.x, u.y),
    red = u.team === 1;
  game.snd.play(fireSounds[w.vis], v);
  if (pl) game.shake = Math.min(12, game.shake + Math.min(5, (w.dmg * w.n) / 170));
  if (w.kind === "beam") {
    game.src = pl ? w.id : "";
    fireBeam(game, u, x, y, a, w);
    game.src = "";
    return;
  }
  if (w.kind === "missile") {
    for (let k = 0; k < w.n; k++) {
      const q = a + (k - (w.n - 1) / 2) * 0.28,
        loft = w.vis === "vt";
      game.shots.push({
        x: u.x - s * 9,
        y: u.y + c * 9,
        z: 36,
        vx: Math.cos(q) * w.speed * 0.7,
        vy: Math.sin(q) * w.speed * 0.7,
        team: u.team,
        dmg: w.dmg,
        imp: w.imp,
        life: 3.2 + k * 0.03,
        splash: w.splash,
        w: w.id,
        tgt,
        turn: 3.4 + k * 0.16,
        loft,
        own: u,
        big: 1,
        age: -k * 0.05,
      });
    }
    flashLight(game, x, y, z, 120, 1, 0.7, 0.5, 0.2);
    dust(game, u.x - c * 20, u.y - s * 20, 4, 9, 0.35);
    return;
  }
  // 自機と近すぎる壁の中に銃口が出ないよう、中心からの線で確かめる
  const [k] = game.w.ray(u.x, u.y, x, y);
  const ox = u.x + (x - u.x) * k * 0.95,
    oy = u.y + (y - u.y) * k * 0.95;
  const aim = tgt && pl ? Math.atan2(u.y + s * 400 - oy, u.x + c * 400 - ox) : a;
  for (let n = 0; n < w.n; n++) {
    const q =
        aim +
        (Math.random() - 0.5) *
          2 *
          w.spread *
          (pl && game.lo.legs === "futa" && w.n === 1 ? 0.35 : 1),
      sp = w.speed * (pl ? 1 : 0.62) * (w.n > 1 ? 0.85 + Math.random() * 0.3 : 1);
    game.shots.push({
      x: ox,
      y: oy,
      z,
      vx: Math.cos(q) * sp,
      vy: Math.sin(q) * sp,
      team: u.team,
      dmg: w.dmg,
      imp: w.imp,
      life: w.range / sp,
      splash: w.splash,
      w: w.id,
      tgt: null,
      turn: 0,
      loft: false,
      own: u,
      big: w.splash ? 2 : w.dmg > 50 ? 1 : 0,
      age: 0,
      ...(tgt && game.nu && tgt.z > 46 && { up: tgt }),
    });
  }
  const m = w.splash ? 26 : w.n > 1 ? 22 : 13;
  particle(game, 1, x, y, z, {
    len: m,
    wid: m,
    max: 0.06,
    r: 1,
    g: red ? 0.4 : 0.88,
    b: red ? 0.25 : 0.75,
  });
  particle(game, 2, x + c * m * 0.5, y + s * m * 0.5, z, {
    len: m,
    wid: m * 0.3,
    rot: a,
    max: 0.05,
    r: 1,
    g: red ? 0.5 : 0.9,
    b: red ? 0.3 : 0.8,
  });
  flashLight(game, x, y, z, m * 8, 0.9, red ? 0.35 : 0.75, red ? 0.2 : 0.6, 0.07);
  if (w.splash || w.n > 1) {
    dust(game, x, y, 4, 9, 0.3);
    u.vx -= c * 60;
    u.vy -= s * 60;
    u.dv += w.splash ? 55 : 34;
  }
}

export function fireBeam(
  game: Game,
  u: Unit,
  x: number,
  y: number,
  a: number,
  w: { range: number; dmg: number; imp: number; vis: string },
) {
  game.hv = [Math.cos(a), Math.sin(a)];
  const c = Math.cos(a),
    s = Math.sin(a),
    big = w.vis === "ray",
    red = u.team === 1,
    hitw = thru(u === game.p ? game.target?.perch : null, () =>
      game.w.ray(x, y, x + c * w.range, y + s * w.range),
    ),
    b = hitw[1],
    k = big ? 1 : hitw[0],
    L = w.range * k;
  if (big) {
    game.cuts.push({ x: x - c * 40, y: y - s * 40, dx: c, dy: s, t: 0 });
    if (game.cuts.length > 4) game.cuts.shift();
    game.w.scar.line(x - c * 30, y - s * 30, c, s, L, CUT_R - 5, 255, 0);
    game.w.scar.line(x, y, c, s, L, 5, 120, 1);
    for (const q of game.w.b)
      if (!q.dead && q.hp < 1e7)
        for (let d = 0; d < L; d += 24)
          if (Math.abs(x + c * d - q.x) < q.w / 2 && Math.abs(y + s * d - q.y) < q.d / 2) {
            damageBuilding(game, q, w.dmg * 0.8);
            break;
          }
    for (let d = 0; d < L; d += 30) {
      hitTanks(game, x + c * d, y + s * d, 24, 99);
      if (d % 90 === 0) {
        dust(game, x + c * d, y + s * d, 2, 20, 0.4);
        debris(game, x + c * d, y + s * d, 60, 2, 150);
      }
    }
  } else if (b) {
    damageBuilding(game, b, w.dmg);
    digGround(game, x + c * (L + 5), y + s * (L + 5), 13, 200);
    for (let i = 0; i < 5; i++)
      particle(game, 1, x + c * L, y + s * L, 20 + Math.random() * 6, {
        vz: -20,
        vx: (Math.random() - 0.5) * 20,
        vy: 6,
        len: 7,
        wid: 7,
        grow: -6,
        max: 0.7 + Math.random() * 0.5,
        r: 1,
        g: 0.42,
        b: 0.14,
        a: 0.8,
      });
    for (let d = 0; d < L; d += 20) hitTanks(game, x + c * d, y + s * d, 3, w.dmg);
  }
  for (const q of game.u.slice()) {
    if (q.dead || q.team === u.team) continue;
    const dx = q.x - x,
      dy = q.y - y,
      f = dx * c + dy * s;
    if (f < -10 || f > L + q.r) continue;
    if (Math.abs(-dx * s + dy * c) < q.r + (big ? 14 : 5)) {
      damageUnit(game, q, w.dmg, w.imp, x + c * f, y + s * f, u);
      sparks(game, q.x, q.y, 20, big ? 12 : 5, a, 1.6, red);
    }
  }
  for (let d = 0; d < L; d += big ? 14 : 22)
    game.groundMarks.push([
      x + c * d,
      y + s * d,
      big ? 30 : 12,
      big ? 26 : 9,
      a,
      big ? 0.3 : 0.1,
      0,
    ]);
  const g = red ? 0.3 : 0.88,
    bl = red ? 0.16 : 1,
    r = red ? 1 : 0.8;
  particle(game, 2, x + (c * L) / 2, y + (s * L) / 2, 20, {
    len: L / 2,
    wid: big ? 13 : 3.6,
    rot: a,
    max: big ? 0.4 : 0.16,
    r,
    g,
    b: bl,
    drag: 0,
  });
  for (let d = 0; d < L; d += 90)
    flashLight(game, x + c * d, y + s * d, 20, big ? 170 : 90, r, g, bl, big ? 0.4 : 0.14);
  if (hitw[0] < 1 && !big) {
    sparks(game, x + c * L, y + s * L, 20, 8, a + 3.14, 2, red);
    dust(game, x + c * L, y + s * L, 2, 8, 0.4);
  }
}

export function fireShot(
  game: Game,
  u: Unit,
  a: number,
  sp: number,
  d: number,
  imp: number,
  o: {
    splash?: number;
    range?: number;
    big?: number;
    off?: number;
    side?: number;
    z?: number;
  } = {},
) {
  const c = Math.cos(a),
    s = Math.sin(a),
    f = o.off ?? 24,
    sd = o.side ?? 0;
  const x = u.x + c * f - s * sd,
    y = u.y + s * f + c * sd,
    z = o.z ?? (u.kind === "drone" ? 34 : 18);
  game.shots.push({
    x,
    y,
    z,
    vx: c * sp,
    vy: s * sp,
    team: u.team,
    dmg: d,
    imp,
    life: (o.range ?? 620) / sp,
    splash: o.splash ?? 0,
    tgt: null,
    turn: 0,
    loft: false,
    own: u,
    big: o.big ?? 0,
    age: 0,
  });
  const m = o.splash ? 22 : 9;
  particle(game, 1, x, y, z, { len: m, wid: m, max: 0.07, g: 0.4, b: 0.24 });
  flashLight(game, x, y, z, m * 8, 0.9, 0.3, 0.16, 0.07);
  u.rec[0] = 1;
}

export function startSlash(game: Game, u: Unit, m: NonNullable<Unit["mel"]>, pile: boolean) {
  game.src = u === game.p ? m.w.id : "";
  resolveSlash(game, u, m, pile);
  game.src = "";
}

function resolveSlash(game: Game, u: Unit, m: NonNullable<Unit["mel"]>, pile: boolean) {
  const c = Math.cos(m.a),
    s = Math.sin(m.a),
    rg = pile ? 58 : 66;
  if (!pile) {
    const k = clamp((m.t - 0.09) / 0.21, 0, 1),
      q = m.a + (k - 0.5) * 2.4;
    for (const l of [34, 50, 62])
      particle(game, 2, u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, 23, {
        len: 15,
        wid: 2.6,
        rot: q + 1.57,
        max: 0.13,
        r: 1,
        g: 0.78,
        b: 0.6,
        drag: 0,
      });
    flashLight(game, u.x + c * 40, u.y + s * 40, 20, 140, 1, 0.6, 0.4, 0.08);
  }
  for (const q of game.u.slice()) {
    if (q === u || q.dead || q.team === u.team || m.hit.has(q)) continue;
    const near =
      Math.hypot(q.x - u.x, q.y - u.y) < rg + q.r &&
      Math.abs(angleDelta(m.a, Math.atan2(q.y - u.y, q.x - u.x))) < (pile ? 0.7 : 1.25);
    if (near && !q.perch && q.drop < 40 && !(q.st < 0)) {
      m.hit.add(q);
      m.far = false;
      if (q.kind === "sit" && q.st === 2 && q.wd > 0.15 && q.stun <= 0) {
        q.stun = 2.4;
        q.st = 0;
        q.wd = 0;
        q.t = 1.2;
        game.stop = 0.16;
        game.shake += 9;
        game.snd.play("clash");
        sparks(game, (q.x + u.x) / 2, (q.y + u.y) / 2, 34, 34, 0, TAU, false);
        shockRing(game, (q.x + u.x) / 2, (q.y + u.y) / 2, 110, 1, 0.95, 0.9);
        continue;
      }
      const hx = u.x + c * 40,
        hy = u.y + s * 40;
      if (pile) {
        game.snd.play("pile", volumeAt(game, u.x, u.y));
        shockRing(game, hx, hy, 80, 1, 0.8, 0.6);
        dust(game, hx, hy, 8, 14, 0.5);
        game.shake = Math.min(16, game.shake + 9);
      }
      game.stop = Math.max(game.stop, pile ? 0.1 : 0.05);
      sparks(game, hx, hy, 22, pile ? 22 : 12, m.a, 1.8, false);
      damageUnit(game, q, m.w.dmg, m.w.imp, u.x, u.y, u);
      if (q.poise < 1e4 && q.kind !== "whale" && q.kind !== "sit" && q.kind !== "turret") {
        q.vx += c * 420;
        q.vy += s * 420;
      }
      shockRing(game, hx, hy, 46, 1, 0.9, 0.8);
    }
  }
  if (pile) {
    if (!m.hit.has(u)) {
      m.hit.add(u);
      digGround(game, u.x + c * 46, u.y + s * 46, 34, 255);
      game.w.scar.line(u.x + c * 20, u.y + s * 20, c, s, 60, 5, 120, 1);
    }
  } else {
    const q = m.a + (clamp((m.t - 0.09) / 0.21, 0, 1) - 0.5) * 2.4,
      wide = m.w.vis === "nata" ? 21 : 14;
    for (const l of [34, 56]) {
      digGround(game, u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, wide, 120);
      game.w.scar.stamp(u.x + Math.cos(q) * l, u.y + Math.sin(q) * l, 3, 30, 1);
    }
  }
  hitTanks(game, u.x + c * 44, u.y + s * 44, 22, 99);
  for (const q of game.shots)
    if (
      q.team !== u.team &&
      !q.splash &&
      !q.loft &&
      q.life > 0 &&
      Math.hypot(q.x - u.x - c * 34, q.y - u.y - s * 34) < 44
    ) {
      q.life = 0;
      sparks(game, q.x, q.y, 22, 4, m.a, 2, false);
    }
  for (const q of game.u)
    if (q.kind === "link" && q.mate && q.sd > 0 && !q.dead && q.team !== u.team && q.drop < 5) {
      const e = q.mate,
        dx = e.x - q.x,
        dy = e.y - q.y,
        hx = u.x + c * 36,
        hy = u.y + s * 36,
        v = clamp(((hx - q.x) * dx + (hy - q.y) * dy) / (dx * dx + dy * dy), 0.08, 0.92),
        X = q.x + dx * v,
        Yy = q.y + dy * v;
      if (Math.hypot(X - hx, Yy - hy) < 44) severLink(game, q, X, Yy);
    }
  const b = game.w.at(u.x + c * 44, u.y + s * 44);
  if (b && m.t < 0.2) game.hv = [c, s];
  if (b && m.t < 0.2) damageBuilding(game, b, m.w.dmg * 0.25);
}

function severLink(game: Game, q: Unit, x: number, y: number) {
  const e = q.mate;
  if (!e) return;
  q.mate = e.mate = null;
  q.stun = e.stun = 5;
  game.snd.play("cutwire");
  game.stop = 0.08;
  const a = Math.atan2(e.y - q.y, e.x - q.x);
  sparks(game, x, y, 34, 22, a, 0.5, true);
  sparks(game, x, y, 34, 22, a + Math.PI, 0.5, true);
  flashLight(game, x, y, 30, 220, 1, 0.4, 0.2, 0.3);
}
