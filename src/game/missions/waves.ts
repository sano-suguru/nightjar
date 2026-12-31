import { itemAt } from "../../core/collections";
import { clamp, TAU } from "../../core/geometry";
import { ROADS } from "../../world/roads";
import { squads } from "../ai/squads";
import type { FoeKind } from "../entities";
import type { Game } from "../game";
import { spawnNearby } from "../units";

function waveOrigin(game: Game): [number, number] {
  const a = itemAt(ROADS, (game.R() * ROADS.length) | 0),
    s = (game.R() * 4) | 0;
  return s === 0 ? [a, 40] : s === 1 ? [a, 2360] : s === 2 ? [40, a] : [2360, a];
}

export function spawnWave(
  game: Game,
  list: FoeKind[],
  obj: number,
  near = false,
  north = false,
  south = false,
) {
  for (const q of squads(list)) {
    let [x, y] = waveOrigin(game);
    if (near) {
      const a = north
        ? -Math.PI / 2 + (game.R() - 0.5) * 1.5
        : south
          ? Math.PI / 2 + (game.R() - 0.5) * 1.5
          : game.R() * TAU;
      [x, y] = game.w.near(
        clamp(1200 + Math.cos(a) * 760, 60, 2340),
        clamp(1200 + Math.sin(a) * 760, 60, 2340),
        40,
        game.R,
      );
    }
    const o = game.R() < obj;
    for (const k of q) spawnNearby(game, k, x, y, q.length > 1 ? 60 : 30, { awake: true, obj: o });
  }
}
