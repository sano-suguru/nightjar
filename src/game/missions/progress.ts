import { COND, type Mission } from "../../content/missions";
export const TRIAL = ["m1", "m2", "n1", "q1"];
const endings = ["f1", "f2", "f3"];
const choices = [["r1", "r2"], endings];

export function hasEnding(done: string[]) {
  return endings.some((id) => done.includes(id));
}
export function pendingChoice(id: string, done: string[]) {
  return choices.some((group) => group.includes(id) && group.every((key) => !done.includes(key)));
}
export function unlocked(mission: Mission, done: string[], demo: boolean) {
  const { id, need } = mission;
  if (demo && !TRIAL.includes(id)) return false;
  const required = demo && id === "q1" ? ["n1"] : need;
  if (!required.every((key) => done.includes(key) || (key === "r1" && done.includes("r2"))))
    return false;
  return !choices.some(
    (group) => group.includes(id) && group.some((key) => key !== id && done.includes(key)),
  );
}
export function contract(mission: Mission, progress: { done: string[]; cond: string[] }) {
  const replay = progress.done.includes(mission.id);
  const conditions = replay ? progress.cond : [];
  const bonus = 1 + COND.reduce((sum, c) => (conditions.includes(c.id) ? sum + c.bonus : sum), 0);
  const rate = !replay ? 1 : conditions.length ? 0.6 : 0.4;
  return { conditions, bonus, pay: Math.round(mission.pay * rate * bonus) };
}
