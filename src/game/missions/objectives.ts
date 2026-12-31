import { fullAmmo } from "../../content/equipment";
import { KANJI } from "../../content/names";
import { TAU } from "../../core/geometry";
import { ROADS } from "../../world/roads";
import { chase } from "../ai/squads";
import { damageUnit, destroyUnit } from "../combat/damage";
import { particle, shockRing } from "../effects";
import type { FoeKind } from "../entities";
import type { Game } from "../game";
import { spawnAce, spawnEnemy, spawnNearby, spawnPair } from "../units";
import { updateFlare } from "./hazards";
import { updateCrossing, updateLift } from "./shaft";
import { spawnWave } from "./waves";

export function advanceMission(game: Game, dt: number) {
  const T = "ツグミ",
    left = game.foes().length;
  switch (game.m.type) {
    case "sweep":
      game.objText = `警備機を倒す 残り${left}機`;
      if (game.ph === 0 && !left) {
        game.ph = 1;
        game.mid(0);
        game.p.kits = Math.min(3, game.p.kits + 1);
        game.resupply();
        game.tip = "supply";
        game.snd.play("repair");
        game.snd.play("alert");
        for (const [x, y] of [
          [560, 860],
          [1860, 1010],
        ] as const) {
          const [a, b] = game.w.near(x, y, 60, game.R);
          spawnEnemy(game, "siren", a, b, { awake: true, t: 2.5 });
          spawnNearby(game, "walker", a, b + 120, 60, { awake: false });
        }
        spawnNearby(game, "walker", 1160, 980, 60);
        spawnNearby(game, "walker", 1240, 980, 60);
      } else if (game.ph === 1) {
        const n = game.u.filter((u) => u.kind === "siren" && !u.dead).length;
        game.objText = `警報塔サイレンを倒す 残り${n}本`;
        if (!n) {
          game.ph = 2;
          game.mid(1);
          game.mid(2);
          game.p.kits = Math.min(3, game.p.kits + 1);
          game.resupply();
          game.tip = "supply";
          game.snd.play("quake");
          const x = ROADS[game.p.x < 1200 ? 2 : 1],
            y = game.p.y > 1200 ? 300 : 2050;
          game.boss = spawnEnemy(game, "plow", x, y, {
            awake: true,
            t: 3,
            aim: y < 1200 ? Math.PI / 2 : -Math.PI / 2,
          });
        }
      } else if (game.ph === 2) {
        game.objText =
          game.activeBoss.stun > 0
            ? "今だ。むき出しの砕氷車を叩く"
            : "砕氷車グラインダーを建物にぶつける";
        if (game.activeBoss.dead) {
          for (const u of game.foes()) damageUnit(game, u, 1e5, 0, u.x + 5, u.y, game.p);
          game.end(true, "配管区が静かになった");
        }
      }
      break;
    case "convoy": {
      const trucks = game.u.filter((u) => u.kind === "truck" && !u.dead),
        dead = 5 - trucks.length - game.lost;
      if (game.ph) {
        game.objText = `公社の追手を退ける ${game.nu && game.said.has("w2") ? 2 : 1}/2組 残り${left}機`;
        for (const u of game.u) if (u.kind === "truck" && !u.dead) u.stun = 9;
        if (game.nu && game.waveT < -4 && (left <= 1 || game.waveT < -45))
          game.once("w2", () => {
            chase(game, 1);
            game.waveT = 2;
          });
        if (!left && game.waveT < 0 && (!game.nu || game.said.has("w2")))
          game.end(true, "車列を止め、追手を退けた");
        game.waveT -= dt;
        break;
      }
      game.objText = `輸送車を止める ${dead}/4両` + (game.lost ? ` 逃走${game.lost}` : "");
      if (dead >= 1) game.once("a", () => game.mid(0));
      if (game.lost === 1)
        game.once("b", () => {
          game.mid(0);
          game.mid(1);
          game.snd.play("alert");
        });
      if (dead >= 4) {
        game.ph = 1;
        game.waveT = 1;
        for (const u of game.u)
          if (
            u.team === 1 &&
            u.kind !== "truck" &&
            !u.dead &&
            Math.hypot(u.x - game.p.x, u.y - game.p.y) > 700
          )
            u.dead = true;
        for (const u of game.u)
          if (u.kind === "truck" && !u.dead) {
            u.team = 0;
            u.vx = u.vy = 0;
          }
        game.p.kits = Math.min(3, game.p.kits + 1);
        game.resupply();
        game.mid(2);
        game.snd.play("alert");
        if (game.nu) {
          chase(game, 0);
          for (const u of game.foes()) u.awake = true;
        } else
          spawnWave(
            game,
            ["tank", "shield", "shield", "sniper", "walker", "walker", "drone", "drone", "drone"],
            0,
            true,
          );
      } else if (game.lost >= 2) game.end(false, "輸送車に逃げられた");
      break;
    }
    case "defend":
    case "last": {
      const last = game.m.type === "last",
        c = game.objectiveCore;
      game.objText = `${c.name}を守る`;
      if (!last && game.ph === 0) {
        if (game.timer < 68)
          game.once("leak", () => {
            for (const [x, y] of [
              [700, 1190],
              [1690, 1210],
            ] as const) {
              const [a, b] = game.w.near(x, y, 40, game.R);
              game.valves.push({ x: a, y: b, p: 0, done: false });
            }
            game.cut();
            game.say(
              "公社の担当者",
              "熱管が二本、外れました。漏れているあいだは、熱源がもちません。弁を閉めてください。",
            );
            game.snd.play("fell", 0.7);
            game.shake = 8;
            game.tip = "valve";
          });
        const open = game.valves.filter((v) => !v.done);
        if (open.length) {
          game.objText = `外れた熱管の弁を閉める 残り${open.length}か所`;
          c.hp -= 24 * open.length * dt;
          if (c.hp <= 0) destroyUnit(game, c, null);
          for (const v of open) {
            if (Math.hypot(v.x - game.p.x, v.y - game.p.y) < 58) {
              v.p += dt / 1.7;
              if (v.p >= 1) {
                v.done = true;
                game.snd.play("clamp", 1.2);
                shockRing(game, v.x, v.y, 80, 0.9, 0.92, 0.95);
                if (game.valves.every((q) => q.done))
                  game.once("shut", () => game.say(T, "止まった。圧、戻ってる。"));
              }
            } else v.p = Math.max(0, v.p - dt * 0.4);
            if (Math.random() < dt * 40)
              particle(game, 0, v.x, v.y, 8, {
                vx: (Math.random() - 0.5) * 60,
                vy: -50 - Math.random() * 70,
                vz: 60,
                len: 12,
                wid: 12,
                grow: 40,
                max: 1.2,
                r: 0.86,
                g: 0.84,
                b: 0.82,
                a: 0.6,
              });
          }
        }
        if (game.timer < 31)
          game.once("ram", () => {
            game.cut();
            game.say(T, "砕氷車! 熱源に、まっすぐ向かってる。横から崩すか、手前の建物にぶつけて!");
            const y = game.p.y > 1200 ? 300 : 2080,
              u = spawnEnemy(game, "plow", 1200, y, {
                awake: true,
                obj: true,
                t: 4,
                aim: y < 1200 ? Math.PI / 2 : -Math.PI / 2,
              });
            game.boss = u;
            game.tip = "ram";
            game.snd.play("quake");
          });
        if (game.boss && !game.boss.dead && !open.length)
          game.objText = "熱源へ突っ込む砕氷車を止める";
      }
      if (game.ph === 0) {
        game.timer = Math.max(0, game.timer - dt);
        game.waveT -= dt;
        if (game.waveT <= 0 && game.timer > 8) {
          const n = (100 - game.timer) / 100;
          game.waveT = last ? 11.5 : 13.5;
          let l: FoeKind[] = ["drone", "drone", "walker"];
          if (last) {
            const north = n < 0.5;
            l = north
              ? ["drone", "drone", "drone", "walker", "walker", n > 0.25 ? "sniper" : "drone"]
              : ["walker", "shield", "shield", "tank", n > 0.75 ? "tank" : "walker"];
            if (left < 13) spawnWave(game, l, 0.5, true, north, !north);
            if (!north)
              game.once("union", () => {
                game.cut();
                game.say("機構の声", "北が引きました。……南、組合です。砕氷車を持ち出しています。");
                spawnEnemy(game, "plow", 1200, 2100, {
                  awake: true,
                  obj: true,
                  t: 5,
                  aim: -Math.PI / 2,
                });
              });
            return;
          }
          if (game.boss && !game.boss.dead) {
            if (left < 9) spawnWave(game, ["drone", "walker"], 0.45, true);
            return;
          }
          if (n > 0.15) l.push("walker", "drone");
          if (n > 0.3) l.push("shield");
          if (n > 0.42) l.push("tank");
          if (n > 0.6) l.push("sniper", "drone");
          if (left < 12) spawnWave(game, l, 0.45, true);
        }
        if (game.timer < 50)
          game.once("h", () => {
            game.mid(0);
            game.resupply();
            game.snd.play("repair");
          });
        if (!last && game.timer < 24) game.once("h2", () => game.mid(1));
        if (c.hp < c.max * 0.4)
          game.once("c", () => {
            game.say(T, `${c.name}がもたない! 近くの敵を先に!`);
            game.snd.play("alert");
          });
        if (game.timer <= 0) {
          if (!last) game.end(true, "熱源を守り抜いた");
          else {
            game.ph = 1;
            game.timer = -1;
            for (const u of game.u) {
              u.obj = false;
              if (u.team === 1 && Math.hypot(u.x - game.p.x, u.y - game.p.y) > 420) u.dead = true;
            }
            game.p.kits = 3;
            game.resupply();
            game.mid(1);
            game.snd.play("alert");
            if (game.flags.includes("spare")) {
              const o = spawnAce(
                game,
                "ミミズク",
                game.p.x + 90,
                game.p.y + 60,
                {
                  body: "kagami",
                  legs: "saka",
                  right: "mg",
                  left: "blade",
                  back: "vt8",
                  gen: "ro3",
                },
                [0.19, 0.18, 0.2],
                2,
                0.55,
              );
              o.team = 0;
              game.say("ミミズク", "夜番だ。……一人で足りるなら、帰る。");
            }
            game.boss = spawnAce(
              game,
              "公社監査官 シラサギ",
              1200,
              420,
              {
                body: "hari",
                legs: "yotsu",
                right: "laser",
                left: "blade",
                back: "ms4",
                gen: "ro3",
              },
              [0.38, 0.38, 0.41],
              1.15,
              0.32,
            );
          }
        }
      } else {
        game.objText = "最後の2機を退ける";
        const a = game.u.filter((x) => x.kind === "ace" && !x.dead && x.team === 1);
        if (game.ph === 1 && game.activeBoss.hp < game.activeBoss.max * 0.4) {
          game.ph = 2;
          game.mid(2);
          game.resupply();
          game.tip = "supply";
          game.snd.play("alert");
          a.push(
            spawnAce(
              game,
              "組合頭 ヤマセミ",
              1200,
              1990,
              { body: "tsuchi", legs: "kuta", right: "bz", left: "sgL", back: "hg", gen: "ro2" },
              [0.34, 0.27, 0.24],
              0.62,
              0.3,
            ),
          );
          game.p.kits = Math.min(3, game.p.kits + 1);
        }
        if (a[0]) game.boss = game.boss && a.includes(game.boss) ? game.boss : a[0];
        else game.end(true, "制御核を守り抜いた");
      }
      if (c.dead) game.end(false, `${c.name}が失われた`);
      break;
    }
    case "collect": {
      const nine = game.m.id === "n1",
        n = game.spots.filter((s) => s.done).length;
      const shut = nine && !!game.cell && !game.cell.dead;
      const mill = game.m.id === "k1";
      if (mill) game.w.run = n;
      const thing = mill ? "軸" : nine ? "発信機" : game.m.id === "r2" ? "帳簿" : "記録装置";
      game.objText =
        n < 3
          ? nine && n === 2 && game.spots[2]?.done === false
            ? shut
              ? "柱を削って、中の人を助け出す"
              : "ハツのそばで止まる"
            : mill
              ? `軸を起こす ${n}/3`
              : `${thing}を回収する ${n}/3`
          : "帰投地点へ戻る";
      if (nine && !shut && game.spots[2]?.done === false) game.hatsu = 1;
      if (game.m.id === "m4") {
        const q = game.marksT.find((m) => Math.hypot(m.x - game.p.x, m.y - game.p.y) < m.r);
        if (q && game.heat <= 0 && !game.radio.length) {
          game.marksT = game.marksT.filter((m) => m !== q);
          game.say(q.l[0], q.l[1]);
        }
        const want = (game.posts.length * n) / 3;
        game.posts.forEach((o, i) => {
          if (i < want) o.on = Math.min(1, o.on + dt * 0.7);
        });
      }
      for (const s of game.spots)
        if (!s.done && !(shut && s === game.spots[2])) {
          const d = Math.hypot(s.x - game.p.x, s.y - game.p.y);
          if (d < 58) {
            s.p += dt / 2.6;
            if (s.p >= 1) {
              s.done = true;
              game.snd.play("ok");
              shockRing(game, s.x, s.y, 80, 0.9, 0.92, 0.95);
              const k = game.spots.filter((q) => q.done).length;
              if (nine && s === game.spots[2]) {
                game.hatsu = 2;
                game.say("ハツ", "……外だ。外の音だ。");
              } else game.mid(nine ? (game.said.has("r1") ? 1 : 0) : k - 1);
              if (nine && s !== game.spots[2]) game.said.add("r1");
              if (nine && k === 2 && game.spots[2]?.done === false) game.mid(2);
              if (k === 3 && game.m.id !== "r2") game.mid(3);
              if (game.m.id === "r2" && k === 2) {
                game.mid(3);
                spawnNearby(game, "plow", s.x, s.y - 200, 240, { awake: true, t: 3 });
              }
              const l: FoeKind[] = nine
                ? k === 1
                  ? ["walker", "drone", "survey"]
                  : k === 2
                    ? ["shield", "walker", "drone"]
                    : ["survey", "shield", "walker", "drone", "drone"]
                : game.m.id === "m4"
                  ? k === 1
                    ? ["walker", "walker", "drone"]
                    : k === 2
                      ? ["shield", "walker", "sniper", "drone"]
                      : ["tank", "shield", "sniper", "drone", "drone"]
                  : k === 1
                    ? ["walker", "drone", "drone"]
                    : k === 2
                      ? ["shield", "walker", "drone", "drone"]
                      : ["tank", "shield", "drone", "drone", "sniper"];
              for (const q of l) spawnNearby(game, q, s.x, s.y, 330, { awake: true });
              if (k === 2 || (nine && k === 3)) spawnPair(game, s.x, s.y + 160, { awake: true });
              game.snd.play("alert");
              if (k === 3) game.exit = { x: 1200, y: 2270 };
            }
          } else s.p = Math.max(0, s.p - dt * 0.5);
        }
      if (game.exit && Math.hypot(game.exit.x - game.p.x, game.exit.y - game.p.y) < 80)
        game.end(
          true,
          nine
            ? "ハツを連れて帰った"
            : game.m.id === "k1"
              ? "軸が三本とも、回りだした"
              : game.m.id === "r2"
                ? "帳簿を三冊とも持ち出した"
                : "記録をすべて持ち帰った",
        );
      break;
    }
    case "lift":
      updateLift(game, dt);
      break;
    case "raid": {
      const g = game.u.filter((u) => u.kind === "gen" && !u.dead).length,
        n = 4 - g;
      game.objText = `増熱炉を破壊する ${n}/4基`;
      if (n > game.ph) {
        game.ph = n;
        game.mid(n - 1);
        game.snd.play("alert");
        if (n < 4)
          spawnWave(
            game,
            n === 1
              ? ["walker", "drone", "plow"]
              : n === 2
                ? ["shield", "walker", "sniper", "drone", "drone"]
                : ["tank", "shield", "walker", "walker", "drone", "drone"],
            0,
            true,
          );
        if (n === 2) spawnPair(game, 1200, 1200, { awake: true });
        game.resupply();
        if (n === 2) game.p.kits = Math.min(3, game.p.kits + 1);
      }
      if (!g) game.end(true, "増熱炉をすべて止めた");
      break;
    }
    case "duel": {
      const b = game.activeBoss;
      game.objText = "ミミズクを撃破する";
      if (b.hp < b.max * 0.72)
        game.once("a", () => {
          game.cut();
          game.resupply();
          game.say("ミミズク", "足もとを見ろ。ここはもう、街じゃない。");
          game.tip = "pit";
          game.snd.play("fell");
          game.shake = 12;
          for (const r of [
            { x0: 800, x1: 1040, y0: 640, y1: 850 },
            { x0: 1360, x1: 1600, y0: 640, y1: 850 },
            { x0: 1090, x1: 1310, y0: 960, y1: 1150 },
          ]) {
            game.pit.push({ r, t: 3.2 });
            game.w.holes++;
            const cx = (r.x0 + r.x1) / 2,
              cy = (r.y0 + r.y1) / 2;
            for (let i = 0; i < 9; i++) {
              const a = (i / 9) * TAU;
              game.w.scar.line(cx, cy, Math.cos(a), Math.sin(a), 110, 4, 220, 1);
            }
          }
        });
      if (b.hp < b.max * 0.42)
        game.once("b", () => {
          game.mid(1);
          game.say("ツグミ", "灯が落ちた。……目だけ追って。赤いのが、彼。");
          game.dark = 17;
          game.snd.play("gate");
        });
      game.dark = Math.max(0, game.dark - dt);
      if (game.mercy) game.dark = 0;
      updateFlare(game, b, dt);
      {
        const p = game.p,
          dx = p.x - b.x,
          dy = p.y - b.y,
          d = Math.hypot(dx, dy) || 1;
        if (d < 40 && !p.mel) {
          const k = ((40 - d) * Math.min(1, dt * 14)) / d;
          p.x += dx * k;
          p.y += dy * k;
          game.w.push(p, () => {});
        }
      }
      if (b.dead) {
        game.end(true, "ミミズク、沈黙");
        if (game.result) game.result.flag = "kill";
        break;
      }
      if (!game.mercy && b.hp <= b.max * 0.125) {
        game.mercy = b;
        game.mercyT = 0;
        game.flare = null;
        game.tip = "mercy";
        game.shots = [];
        game.cut();
        game.mid(2);
        game.mid(3);
        b.stun = 99;
        b.vx = b.vy = 0;
        game.target = null;
      }
      if (game.mercy) {
        game.mercyT += dt;
        b.stun = 99;
        game.objText = `とどめを刺すか、離れて見逃すか ${Math.max(0, Math.ceil(12 - game.mercyT))}`;
        if (
          game.mercyT > 12 ||
          (game.mercyT > 2.5 && Math.hypot(b.x - game.p.x, b.y - game.p.y) > 430)
        ) {
          game.end(true, "ミミズクを残して、街へ戻った");
          if (game.result) game.result.flag = "spare";
        }
      }
      break;
    }
    case "boss": {
      if (!game.wh) throw new Error("追跡戦が未設定です");
      game.wh.step(dt);
      break;
    }
    case "range":
      game.p.ammo = fullAmmo(game.spec);
      game.p.hp = game.p.max;
      game.last5 -= dt;
      if (game.last5 < 0) game.sum = 0;
      game.objText = game.sum
        ? `的に与えた損傷 ${Math.round(game.sum)}`
        : "的を撃つ。白い輪でドックへ戻る";
      if (Math.hypot(1200 - game.p.x, 2330 - game.p.y) < 46) game.end(true, "");
      break;
    case "sneak":
    case "cold":
    case "march":
    case "quiet":
      if (!game.alt) throw new Error("特殊任務が未設定です");
      game.alt.step(dt);
      break;
    case "cross":
      updateCrossing(game, dt);
      break;
  }
  if (game.p.dead)
    game.end(
      false,
      game.killer
        ? `決め手は${KANJI[game.killer] ? KANJI[game.killer] + " " : ""}${game.killer}の一撃だった`
        : "機体大破",
    );
}
