import type { Mission } from "../../content/missions";
import { withChoice, type Save } from "../../save/profile";
import type { Result } from "../entities";
import { contract } from "./progress";

interface Debrief {
  maxHp: number;
  kits: number;
  log: [string, string][];
  special: { kind: string; alarms: number } | null;
}

const grades = [
  { rank: "S", minimum: 78 },
  { rank: "A", minimum: 58 },
  { rank: "B", minimum: 34 },
] as const;

function assess(mission: Mission, res: Result, { maxHp, kits, special }: Debrief) {
  const objective = special ? Math.round(special.alarms * 16 + (1 - (res.share ?? 1)) * 60) : 0;
  const damage = (res.dmg / maxHp) * 45;
  const time = Math.max(0, res.time / mission.par - 1) * 60;
  const repair = (3 - kits) * 5;
  const score = 100 - objective - damage - time - repair;
  const rank = grades.find((grade) => score >= grade.minimum)?.rank ?? "C";
  const next = grades.findLast((grade) => score < grade.minimum);
  return {
    rank,
    score: Math.round(score),
    next,
    penalty: {
      objective,
      sneak: special?.kind === "sneak",
      damage: Math.round(damage),
      time: Math.round(time),
      repair,
    },
  } as const;
}

export function settleMission(save: Save, mission: Mission, res: Result, debrief: Debrief) {
  const { id } = mission;
  const first = !save.done.includes(id);
  const rating = assess(mission, res, debrief);
  const terms = contract(mission, save);
  const pay = res.win
    ? Math.round(terms.pay * (res.share ?? 1))
    : Math.round(Math.min(first ? mission.pay * 0.3 : 4000, res.kills * 900));
  const fix = Math.round(res.dmg * 1.4);
  const net = res.win ? Math.max(0, pay - res.ammo - fix) : pay;

  save.money += net;
  save.wear = Math.min(0.95, 0.12 + (res.dmg / debrief.maxHp) * 0.55 + (res.win ? 0 : 0.3));
  if (res.win) {
    const previous = save.rank[id];
    if (!previous || "SABC".indexOf(rating.rank) < "SABC".indexOf(previous))
      save.rank[id] = rating.rank;
    const bonus = Math.round((terms.bonus - 1) * 100);
    if (bonus > (save.best[id] ?? 0)) save.best[id] = bonus;
    if (res.flag) save.flag = withChoice(save.flag, res.flag);
    if (first) save.done.push(id);
    save.lost = 0;
  } else {
    save.lost++;
    save.heard = save.heard.filter((key) => !/:x\d/.test(key));
  }

  return { res, pay, net, fix, first, log: debrief.log, ...rating };
}

export type Report = ReturnType<typeof settleMission>;
