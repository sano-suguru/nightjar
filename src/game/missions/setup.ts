import { itemAt } from "../../core/collections";
import { OX, OY, Y as SY } from "../../world/shaftmap";
import type { Building } from "../../world/world";
import { convoy } from "../ai/squads";
import type { Game } from "../game";
import { spawnAce, spawnEnemy, spawnNearby, spawnPair } from "../units";
import { placeCivilians } from "./civilians";
import { Hunt } from "./hunt";
import { SpecialMission } from "./special";

export function setupMission(game: Game) {
  game.m.open.forEach((l) => game.say(l[0], l[1]));
  const c = game.m;
  switch (c.type) {
    case "sweep":
      spawnNearby(game, "walker", 1200, 1700, 60);
      spawnNearby(game, "drone", 1200, 1560, 60);
      spawnNearby(game, "walker", 600, 1500, 40);
      spawnNearby(game, "walker", 690, 1500, 40);
      spawnNearby(game, "drone", 1500, 1560, 50);
      spawnNearby(game, "walker", 1500, 1400, 60);
      spawnNearby(game, "turret", 1200, 1440, 30, { guard: Math.PI / 2, aim: Math.PI / 2 });
      break;
    case "convoy":
      game.p.x = 1500;
      game.p.y = 860;
      game.route = [
        [-60, 300],
        [2100, 300],
        [2100, 1500],
        [300, 1500],
        [300, 2100],
        [2470, 2100],
      ];
      if (game.nu) {
        convoy(game);
        break;
      }
      for (let i = 0; i < 5; i++) {
        const truck = spawnEnemy(game, "truck", -60 - i * 150, 300, {
          aim: 0,
          way: 1,
          awake: true,
        });
        spawnNearby(game, "drone", 300 + i * 90, 380, 60, { parent: truck });
        if (i % 2 === 0) spawnNearby(game, "walker", 380 + i * 120, 300, 50, { parent: truck });
      }
      spawnNearby(game, "walker", 1900, 1500);
      spawnNearby(game, "walker", 2100, 700, 80);
      spawnNearby(game, "tank", 1200, 1500, 60);
      spawnNearby(game, "shield", 600, 2000, 80);
      spawnNearby(game, "turret", 1500, 1500, 40);
      spawnNearby(game, "sniper", 700, 1500, 60);
      break;
    case "defend":
    case "last": {
      const last = c.type === "last";
      game.core = spawnEnemy(game, "core", 1200, 1200, {
        team: 0,
        name: last ? "制御核" : "第二熱源",
        aim: 0,
      });
      if (last) game.core.hp = game.core.max = 21000;
      game.p.x = 1200;
      game.p.y = 1340;
      game.timer = 100;
      game.waveT = 4;
      game.w.vents.push({ x: 1040, y: 1290, r: 105 }, { x: 1360, y: 1110, r: 105 });
      break;
    }
    case "collect": {
      const nine = c.id === "n1";
      if (c.id === "k1") {
        for (const [x, y] of [
          [330, 1560],
          [2070, 1560],
          [1200, 380],
        ] as const)
          game.spots.push({ x, y, done: false, p: 0 });
        for (const [k, x, y] of [
          ["drone", 1100, 1800],
          ["walker", 1420, 1700],
          ["drone", 1400, 1420],
          ["walker", 330, 1340],
          ["turret", 330, 1720],
          ["drone", 480, 1500],
          ["shield", 2070, 1380],
          ["walker", 2070, 1760],
          ["turret", 900, 560],
          ["turret", 1500, 560],
          ["drone", 1000, 760],
          ["drone", 1400, 760],
        ] as const)
          spawnNearby(game, k, x, y, 40);
        break;
      }
      const positions: [number, number][] = nine
        ? [
            [560, 1500],
            [1860, 1500],
            [1200, 640],
          ]
        : [
            [560, 1480],
            [1840, 1240],
            [1200, 420],
          ];
      for (const [x, y] of positions) {
        const [a, b] = game.w.near(x, y, 30, game.R);
        game.spots.push({ x: a, y: b, done: false, p: 0 });
      }
      if (nine) {
        const s = itemAt(game.spots, 2),
          b: Building = {
            x: s.x,
            y: s.y,
            w: 54,
            d: 46,
            h: 96,
            hp: 420,
            max: 420,
            ruin: false,
            seed: 0.31,
            tone: 0.42,
            sink: 0,
            dead: false,
            prop: 0,
          };
        game.w.b = game.w.b.filter(
          (o) => !(Math.abs(o.x - s.x) < o.w / 2 + 34 && Math.abs(o.y - s.y) < o.d / 2 + 30),
        );
        game.w.b.push(b);
        game.w.navDirty = true;
        game.cell = b;
      }
      if (nine) {
        spawnNearby(game, "drone", 900, 1900);
        spawnNearby(game, "survey", 900, 1560, 60);
        spawnNearby(game, "walker", 620, 1600, 80);
        spawnNearby(game, "drone", 1500, 1760);
        spawnNearby(game, "survey", 1900, 1620, 80);
        spawnNearby(game, "walker", 1500, 1500, 60);
        spawnPair(game, 1200, 820);
        spawnNearby(game, "drone", 1300, 700);
      } else if (c.id === "m4") {
        spawnNearby(game, "turret", 1050, 520, 40);
        spawnNearby(game, "turret", 1350, 520, 40);
      } else {
        spawnNearby(game, "drone", 700, 1700);
        spawnNearby(game, "drone", 640, 1560);
        spawnNearby(game, "walker", 620, 1400, 80);
        spawnNearby(game, "sniper", 1500, 1480, 60);
        spawnNearby(game, "walker", 1800, 1330, 80);
        spawnNearby(game, "walker", 1760, 1180, 90);
        spawnNearby(game, "turret", 1050, 520, 40);
        spawnNearby(game, "turret", 1350, 520, 40);
        spawnNearby(game, "tank", 1200, 700, 60);
      }
      break;
    }
    case "lift":
      game.valves = [];
      for (const x of [1060, 1340]) spawnEnemy(game, "drone", x, 1000, { awake: true, drop: 420 });
      break;
    case "raid":
      for (const [x, y] of [
        [600, 1750],
        [1800, 1800],
        [600, 640],
        [1800, 640],
      ] as const) {
        const [a, b] = game.w.near(x, y, 40, game.R);
        spawnEnemy(game, "gen", a, b, { aim: 0, awake: true });
        for (let k = 0; k < 2; k++) spawnNearby(game, "turret", a + (k ? 1 : -1) * 90, b + 60, 50);
        spawnNearby(game, "walker", a, b + 130, 70);
        spawnNearby(game, y > 1000 ? "drone" : "shield", a + 60, b - 80, 60);
      }
      spawnNearby(game, "survey", 1200, 1500, 60);
      spawnNearby(game, "drone", 1200, 900);
      break;
    case "duel": {
      game.p.y = 1500;
      const a = (game.boss = spawnAce(
        game,
        "ミミズク",
        1200,
        640,
        { body: "kagami", legs: "saka", right: "mg", left: "blade", back: "vt8", gen: "ro3" },
        [0.19, 0.18, 0.2],
        3.5,
        0.56,
      ));
      a.t = 2;
      break;
    }
    case "boss": {
      game.p.x = 1200;
      game.p.y = 2110;
      game.wh = new Hunt(game);
      break;
    }
    case "sneak":
    case "cold":
    case "march":
    case "quiet":
      game.alt = new SpecialMission(game, c.type);
      break;
    case "range":
      for (const [x, y] of [
        [1090, 2130],
        [1310, 2130],
        [1200, 2085],
        [1200, 1950],
      ] as const)
        spawnEnemy(game, "dummy", x, y, { aim: Math.PI / 2, awake: true });
      game.p.y = 2210;
      game.exit = { x: 1200, y: 2330 };
      break;
    case "cross":
      game.gy = SY.a1 - 130;
      game.chase = SY.a1 + 420;
      spawnNearby(game, "walker", OX - 90, OY - 1760, 20);
      spawnNearby(game, "walker", OX + 90, OY - 1850, 20);
      spawnNearby(game, "survey", OX, OY - 2380, 20);
      break;
  }
  game.objText = c.goal;
  game.safe = [game.p.x, game.p.y];
  if (!["shaft", "mill", "lift"].includes(game.w.kind) && c.type !== "range") {
    game.entry = 0.001;
    game.p.z = 520;
  }
  placeCivilians(game);
}
