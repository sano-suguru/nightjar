import { itemAt } from "../../core/collections";
import { clamp, TAU } from "../../core/geometry";
import { OX, OY, SLABS, Y as SY } from "../../world/shaftmap";
import { dust, shockRing } from "../effects";
import type { FoeKind } from "../entities";
import type { Game } from "../game";
import { spawnEnemy, spawnPair } from "../units";

function liftFloor(game: Game) {
  return Math.min(112, 1 + Math.round(game.w.rise / 135));
}

function dropEnemy(game: Game, k: FoeKind) {
  const a = game.R() * TAU,
    q = 120 + game.R() * 170,
    x = clamp(1200 + Math.cos(a) * q, 900, 1500),
    y = clamp(1200 + Math.sin(a) * q, 900, 1500);
  spawnEnemy(game, k, x, y, { awake: true, drop: k === "drone" ? 200 : 380 });
}

export function updateLift(game: Game, dt: number) {
  const w = game.w,
    f = liftFloor(game),
    left = game.foes().length,
    go = (to: number, v: number) => {
      const end = (to - 1) * 135,
        on = w.rise < end;
      game.lv +=
        ((on ? Math.min(v, (end - w.rise) * 1.6 + 30) : 0) - game.lv) * Math.min(1, dt * 2.2);
      if (on) w.rise = Math.min(end, w.rise + game.lv * dt);
      return !on;
    },
    stop = () => {
      game.lv = 0;
      game.shake = 11;
      game.snd.play("fell", 0.7);
      game.snd.play("clamp");
    };
  game.waveT -= dt;
  const drip = (l: FoeKind[], max: number, gap: number) => {
    if (game.waveT <= 0 && left < max) {
      game.waveT = gap;
      for (const k of l) dropEnemy(game, k);
      game.snd.play("dash", 0.5);
    }
  };
  if (game.ph === 0) {
    game.objText = `昇降機で上がる ${f}階`;
    drip(f < 14 ? ["walker", "drone"] : ["walker", "shield", "drone"], 5, 6);
    if (go(30, 210)) {
      stop();
      game.ph = 1;
      game.mid(0);
      for (const x of [900, 1500])
        game.valves.push({ x, y: x < 1200 ? 1470 : 930, p: 0, done: false });
      game.waveT = 1.5;
    }
  } else if (game.ph === 1) {
    const v = game.valves.filter((q) => !q.done);
    game.objText = `錘の留め具を外す 残り${v.length}か所`;
    drip(["walker", "drone", "drone"], 6, 7);
    for (const q of v) {
      if (Math.hypot(q.x - game.p.x, q.y - game.p.y) < 58) {
        q.p += dt / 2.2;
        if (q.p >= 1) {
          q.done = true;
          game.snd.play("clamp", 1.2);
          shockRing(game, q.x, q.y, 80, 0.9, 0.92, 0.95);
          game.shake = 6;
        }
      } else q.p = Math.max(0, q.p - dt * 0.4);
    }
    if (!v.length) {
      game.ph = 2;
      game.waveT = 2;
      game.snd.play("gate");
      game.resupply();
    }
  } else if (game.ph === 2) {
    game.objText = `昇降機で上がる ${f}階`;
    drip(f < 52 ? ["shield", "walker", "drone"] : ["sniper", "walker", "drone"], 6, 7);
    game.placeT -= dt;
    if (f > 34 && f < 72 && Math.random() < dt * 0.42 && game.marks.length < 2)
      game.marks.push({
        x: clamp(game.p.x + (Math.random() - 0.5) * 160, 920, 1480),
        y: clamp(game.p.y + (Math.random() - 0.5) * 160, 920, 1480),
        t: 1.1,
        s: 24,
      });
    if (f > 46)
      game.once("lk", () => {
        spawnPair(game, 1200, 1000, { awake: true });
      });
    if (go(75, 230)) {
      stop();
      game.ph = 3;
      game.mid(1);
      game.dark = 40;
      game.waveT = 99;
      for (const k of ["tank", "walker", "walker", "shield"] as const) dropEnemy(game, k);
    }
  } else if (game.ph === 3) {
    game.objText = `降りてきた敵を倒す 残り${left}機`;
    game.dark = Math.max(3, game.dark - dt);
    if (game.t > 0 && !left) {
      game.once("more", () => {
        for (const k of ["sniper", "drone", "drone", "shield"] as const) dropEnemy(game, k);
      });
      if (!game.foes().length) {
        game.ph = 4;
        game.dark = 1.2;
        game.snd.play("gate");
        checkpoint(game);
        game.cut();
      }
    }
  } else if (game.ph === 4) {
    game.dark = Math.max(0, game.dark - dt);
    game.objText = `昇降機で上がる ${f}階`;
    if (f >= 88) game.once("q1", () => game.mid(2));
    if (f >= 97) game.once("q2", () => game.mid(3));
    if (go(112, 190)) {
      game.ph = 5;
      game.shake = 4;
      game.snd.play("clamp");
      game.mid(4);
      game.spots.push({ x: 1200, y: 920, done: false, p: 0 });
    }
  } else {
    const q = itemAt(game.spots, 0);
    game.objText = "住民の原簿を取り出す";
    if (Math.hypot(q.x - game.p.x, q.y - game.p.y) < 62) {
      q.p += dt / 3;
      if (q.p >= 1 && !q.done) {
        q.done = true;
        game.snd.play("ok");
        game.end(true, "十一万の名前を持ち帰った");
      }
    } else q.p = Math.max(0, q.p - dt * 0.5);
  }
}

function checkpoint(game: Game) {
  game.p.hp = Math.min(game.p.max, game.p.hp + game.p.max * 0.4);
  game.p.kits = Math.min(3, game.p.kits + 1);
  game.resupply();
  game.say("ツグミ", "補給を落とした。弾と修理剤、受け取って。");
  game.snd.play("repair");
}

export function updateCrossing(game: Game, dt: number) {
  const p = game.p,
    y = p.y - OY,
    mob = game.u.filter((u) => u.team === 1 && !u.dead && u.kind !== "sit").length,
    dropIn = (k: FoeKind, x: number, yy: number, h: number) =>
      spawnEnemy(game, k, OX + x, OY + yy, { awake: true, drop: h }),
    sit = game.u.find((u) => u.kind === "sit");
  game.machT += dt;
  if (game.ph === 0) {
    game.objText = "橋を渡る";
    if (y < SY.edge + 8) {
      game.ph = 1;
      game.cine = 0.001;
      game.snd.play("quake");
    }
  } else if (game.ph === 1) {
    if (game.cine < 6) game.cine += dt;
    if (
      game.u.some((u) => u.kind === "survey" && !u.dead && Math.hypot(u.x - p.x, u.y - p.y) < 500)
    )
      game.once("s", () => game.mid(0));
    if (y < -2760) {
      game.ph = 2;
      game.lead = 0;
    }
  } else if (game.ph === 2) {
    game.objText = "足場を確保する";
    if (game.lead === 0 && y < -2840) {
      game.lead = 1;
      dropIn("walker", -150, -3240, 380);
      dropIn("walker", 40, -3320, 460);
      dropIn("shield", 210, -3200, 540);
      game.snd.play("alert");
    } else if (game.lead === 1 && !mob) {
      game.lead = 2;
      game.wait(0.8, () => {
        const a = spawnPair(game, OX, OY - 3230, { awake: true, drop: 420 });
        a.mate.drop = 440;
        dropIn("survey", 220, -3340, 540);
        dropIn("drone", -160, -3380, 0);
        game.lead = 3;
      });
    } else if (game.lead === 3 && !mob) {
      game.ph = 3;
      game.lead = 0;
      game.mach = 0;
      checkpoint(game);
      game.mid(1);
    }
  } else if (game.ph === 3) {
    game.objText = "建設機を待つ";
    game.mach += dt;
    if (game.mach > 2) {
      game.once("q", () => game.snd.play("quake"));
      game.shake = Math.max(game.shake, 2.4);
    }
    if (game.mach > 7) {
      game.ph = 4;
      game.lead = 0;
      game.mid(2);
    }
  } else if (game.ph === 4) {
    game.objText = "床が落ちる前に走る";
    const n = SLABS[game.lead],
      sp = n ? clamp(300 + (game.gy + 780 - y) * 1.1, 190, 560) : 420;
    game.gy -= sp * dt;
    game.shake = Math.max(game.shake, 0.8);
    if (n && game.gy < n.y) {
      const w = n.w + 34;
      game.slabs.push({
        x: n.x + OX,
        y: n.y + OY,
        w,
        z: 232,
        vz: 0,
        s: 1,
        r: { x0: n.x + OX - w / 2, x1: n.x + OX + w / 2, y0: n.y + OY - 126, y1: n.y + OY + 126 },
      });
      const via = (m: typeof n | undefined) =>
          m
            ? (Math.max(m.x - m.w / 2, n.x - n.w / 2) + Math.min(m.x + m.w / 2, n.x + n.w / 2)) / 2
            : n.x,
        e0 = via(SLABS[game.lead - 1]),
        e1 = via(SLABS[game.lead + 1]),
        room = (x: number) => Math.min(Math.abs(x - e0), Math.abs(x - e1)),
        left = n.x - n.w / 2 + 30,
        right = n.x + n.w / 2 - 30,
        x = room(left) >= room(right) ? left : right;
      if ([3, 5, 8, 10, 12, 13, 15, 17, 19].includes(game.lead) && room(x) > 88)
        game.wait(0.6, () => game.marks.push({ x: x + OX, y: n.y + OY - 10, t: 0.7, s: 29 }));
      game.lead++;
    }
    if (game.slabs.length > 2 && y < SY.a1 - 60)
      game.chase -= clamp((game.chase - y - 380) * 1.4 + 230, 130, 420) * dt;
    for (const s of game.slabs)
      if (s.s === 3 && s.y - OY - 122 > game.chase) {
        s.s = 2;
        s.vz = 0;
        game.w.decks = game.w.decks.filter((d) => d !== s.r);
        game.snd.play("crush", clamp(1 - Math.abs(s.y - p.y) / 900, 0.1, 0.8));
        dust(game, s.x, s.y, 6, 26, 0.4);
      }
    if (y < SY.b0 - 60) {
      game.ph = 5;
      game.lead = 0;
      checkpoint(game);
      spawnEnemy(game, "sit", OX, OY - 9140, { st: -1, aim: Math.PI / 2 });
      game.mid(3);
    }
  } else if (game.ph === 5) {
    game.objText = game.lead < 4 ? "広場の敵を倒す" : "座者を退ける";
    if (game.lead === 0 && y < SY.b0 - 110) {
      game.lead = 1;
      (
        [
          [-230, -9270],
          [210, -9240],
          [-60, -9400],
          [250, -8950],
        ] as const
      ).forEach(([x, q], i) => dropIn(i === 1 ? "shield" : "walker", x, q, 380 + i * 60));
      game.snd.play("alert");
    } else if (game.lead === 1 && !mob) {
      game.lead = 2;
      game.wait(0.8, () => {
        const a = spawnPair(game, OX + 60, OY - 9330, { awake: true, drop: 440 });
        a.mate.drop = 460;
        dropIn("survey", -240, -9200, 520);
        dropIn("sniper", 300, -9450, 560);
        dropIn("drone", 0, -9400, 0);
        dropIn("drone", 120, -9420, 0);
        game.lead = 3;
      });
    } else if (game.lead === 3 && !mob) {
      game.lead = 4;
      checkpoint(game);
      game.mid(4);
      game.wait(1.8, () => {
        if (sit) {
          sit.st = 0;
          sit.t = 1;
          game.boss = sit;
        }
      });
    }
    if (sit?.dead) {
      game.ph = 6;
      game.mid(5);
      game.wait(1.2, () => game.snd.play("quake"));
    }
  } else if (game.ph === 6) {
    game.objText = "地下門へ入る";
    game.gate = Math.min(1, game.gate + dt * 0.34);
    if (game.gate < 1) {
      game.shake = Math.max(game.shake, 2);
      if (game.gate > 0.5)
        for (const b of game.w.b)
          if (b.prop === 8 && Math.abs(b.x - OX) < 20 && b.w < 300) {
            b.dead = true;
            game.w.navDirty = true;
          }
    }
    game.exit = { x: OX, y: OY + SY.b1 - 320 };
    if (Math.hypot(game.exit.x - p.x, game.exit.y - p.y) < 90)
      game.end(true, "アズマの地下門へたどり着いた");
  }
  for (const s of game.slabs) {
    if (s.s === 1) {
      s.vz -= 1500 * dt;
      s.z += s.vz * dt;
      if (s.z <= 0) {
        s.z = 0;
        s.s = 3;
        game.w.decks.push(s.r);
        game.snd.play("slab", clamp(1.1 - Math.abs(s.y - p.y) / 1500, 0.2, 1));
        for (const q of [-1, 1]) dust(game, s.x + q * s.w * 0.45, s.y + 110, 4, 18, 0.4);
      }
    } else if (s.s === 2) {
      s.vz -= 420 * dt;
      s.z += s.vz * dt;
    }
  }
  game.slabs = game.slabs.filter((s) => s.z > -5200);
}
