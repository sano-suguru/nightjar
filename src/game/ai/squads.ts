import { itemAt } from "../../core/collections";
import { TAU } from "../../core/geometry";
import type { FoeKind, Unit } from "../entities";
import type { Game } from "../game";
import { spawnEnemy, spawnNearby } from "../units";

const { sin, cos, hypot } = Math;
const bond = (a: Unit, b: Unit) => {
  a.buddy = b;
  b.buddy = a;
  a.sd = 1;
  b.sd = -1;
};

/** 増援を、役割の合う組に分ける */
export function squads(list: FoeKind[]): FoeKind[][] {
  const l = [...list],
    out: FoeKind[][] = [],
    take = (k: FoeKind) => {
      const i = l.indexOf(k);
      return i < 0 ? null : l.splice(i, 1)[0];
    };
  while (l.length) {
    const q: FoeKind[] = [],
      big = take("tank") || take("sniper") || take("plow");
    if (big) {
      q.push(big);
      const s = big === "tank" ? take("shield") : null;
      if (s) q.push(s);
    } else {
      const s = take("shield");
      if (s) q.push(s);
      for (let i = 0; i < 2; i++) {
        const w = take("walker");
        if (w) q.push(w);
      }
    }
    const d = take("drone");
    if (d) q.push(d);
    if (!q.length) {
      const first = l.shift();
      if (first) q.push(first);
    }
    out.push(q);
  }
  return out;
}
/** 相方のいない歩兵を、近い者どうしで組ませる */
export function mate(g: Game) {
  const l = g.u.filter(
    (u) => u.kind === "walker" && !u.dead && u.team === 1 && !(u.buddy && !u.buddy.dead),
  );
  for (const a of l) {
    if (a.buddy && !a.buddy.dead) continue;
    let b: Unit | null = null,
      bs = 260;
    for (const q of l)
      if (q !== a && !(q.buddy && !q.buddy.dead)) {
        const d = hypot(q.x - a.x, q.y - a.y);
        if (d < bs) {
          bs = d;
          b = q;
        }
      }
    if (b) bond(a, b);
  }
}
/** 二つ目の任務の置き方。一組ずつ、解き方の違う相手を置く */
export function convoy(g: Game) {
  // 一組ごとに間を空けて来る。二機組、盾、屋根の狙撃の順に覚えられる
  const T = [0, 170, 760, 930, 1560].map((q) =>
    spawnEnemy(g, "truck", -60 - q, 300, { aim: 0, way: 1, awake: true }),
  );
  const by = (k: "walker" | "drone" | "shield", i: number, dx: number, dy: number) => {
    const parent = itemAt(T, i);
    return spawnEnemy(g, k, parent.x + dx, 300 + dy, { parent, aim: 0 });
  };
  bond(by("walker", 0, 60, -34), by("walker", 0, 60, 34));
  by("drone", 1, 0, 40);
  by("shield", 2, 40, 44);
  by("drone", 3, 0, 40);
  spawnNearby(g, "turret", 1010, 390, 24, { guard: -1.9, aim: -1.9 });
  bond(by("walker", 4, 60, -34), by("walker", 4, 60, 34));
  by("drone", 4, 0, 40);
  spawnNearby(g, "sniper", 1090, 560, 40);
  spawnNearby(g, "turret", 1990, 860, 30, { guard: -1.2, aim: -1.2 });
  spawnNearby(g, "drone", 2000, 1180, 50);
}
/** 追手。盾に守られた戦車と、屋根の狙撃に守られた二機。二組に分けて来る */
export function chase(g: Game, n: number) {
  const p = g.p,
    a = g.R() * TAU;
  let bx = 1200,
    by = 1200;
  for (let i = 0; i < 24; i++) {
    const q = a + (i / 24) * TAU,
      x = p.x + cos(q) * 600,
      y = p.y + sin(q) * 600;
    if (x > 120 && y > 120 && x < 2280 && y < 2280 && g.w.free(x, y, 40)) {
      bx = x;
      by = y;
      break;
    }
  }
  const o = { awake: true },
    rest = g.foes().filter((u) => !u.dead).length;
  if (!n) {
    if (rest < 3) spawnNearby(g, "tank", bx, by, 30, o);
    if (rest < 5) spawnNearby(g, "shield", bx, by, 70, o);
    spawnNearby(g, "drone", bx, by, 60, o);
  } else {
    bond(spawnNearby(g, "walker", bx, by, 40, o), spawnNearby(g, "walker", bx, by, 80, o));
    spawnNearby(g, "sniper", bx, by, 60, o);
    spawnNearby(g, "drone", bx, by, 60, o);
    g.cut();
    g.say("ツグミ", "もう一組来る。屋根の上にもいるよ。");
  }
  g.snd.play("alert");
}
