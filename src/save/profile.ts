import * as v from "valibot";

import { ACH } from "../content/ach";
import { LISTS, PAINT, SLOTS, START } from "../content/equipment";
import { COND, MISSIONS } from "../content/missions";
import { RECORDS } from "../content/story";
import { DEFAULT_KEYS, canBind } from "../platform/keys";

const choices = [
  ["spare", "kill"],
  ["mute", "voice"],
  ["whole", "part"],
];
export function withChoice(flags: string[], choice: string) {
  const group = choices.find((pair) => pair.includes(choice));
  return group ? [...flags.filter((flag) => !group.includes(flag)), choice] : flags;
}

const idList = (ids: string[]) =>
  v.pipe(
    v.array(v.picklist(ids)),
    v.check((items) => items.length === new Set(items).size),
  );
const count = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
const volume = v.pipe(count, v.maxValue(10));
const key = v.pipe(v.string(), v.check(canBind));
const missions = MISSIONS.map((m) => m.id);
const mission = v.picklist(missions);
const profile = v.pipe(
  v.strictObject({
    version: v.literal(1),
    money: count,
    own: idList(SLOTS.flatMap(({ id }) => LISTS[id].map((p) => p.id))),
    lo: v.strictObject({
      body: v.string(),
      legs: v.string(),
      right: v.string(),
      left: v.string(),
      back: v.string(),
      gen: v.string(),
    }),
    done: idList([...missions, "z2"]),
    tut: count,
    rank: v.record(mission, v.picklist(["S", "A", "B", "C"])),
    read: v.pipe(count, v.maxValue(RECORDS.length)),
    heard: v.array(v.string()),
    wear: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    lost: count,
    flag: v.pipe(
      idList(choices.flat()),
      v.check((flags) => choices.every((pair) => !pair.every((f) => flags.includes(f)))),
    ),
    cond: idList(COND.map((c) => c.id)),
    best: v.record(mission, count),
    paint: v.picklist(PAINT.map((p) => p.id)),
    ach: idList(ACH.map((a) => a.id)),
    past: idList([...missions, "z2"]),
    lap: v.pipe(count, v.minValue(1)),
    set: v.strictObject({
      auto: v.boolean(),
      calm: v.boolean(),
      easy: v.boolean(),
      mute: v.boolean(),
      bgm: volume,
      sfx: volume,
      vibe: v.boolean(),
      lite: v.boolean(),
      keys: v.pipe(
        v.strictObject({
          up: key,
          left: key,
          down: key,
          right: key,
          dash: key,
          back: key,
          melee: key,
          fix: key,
        }),
        v.check((keys) => {
          const codes = Object.values(keys);
          return codes.length === new Set(codes).size;
        }),
      ),
      lang: v.picklist(["ja", "en", "zh"]),
    }),
  }),
  v.check(({ lo, own }) =>
    SLOTS.every(({ id }) => own.includes(lo[id]) && LISTS[id].some((part) => part.id === lo[id])),
  ),
);

export type Save = v.InferOutput<typeof profile>;
export type Settings = Save["set"];

export function fresh(language: string, calm: boolean): Save {
  return {
    version: 1,
    money: 0,
    own: SLOTS.map(({ id }) => START[id]),
    lo: { ...START },
    done: [],
    tut: 0,
    rank: {},
    read: 0,
    heard: [],
    wear: 0.35,
    lost: 0,
    flag: [],
    cond: [],
    best: {},
    paint: "bone",
    ach: [],
    past: [],
    lap: 1,
    set: {
      auto: true,
      calm,
      easy: false,
      mute: false,
      bgm: 8,
      sfx: 8,
      vibe: true,
      lite: false,
      keys: { ...DEFAULT_KEYS },
      lang: language.startsWith("ja") ? "ja" : language.startsWith("zh") ? "zh" : "en",
    },
  };
}

export function parseSave(text: string) {
  try {
    const data: unknown = JSON.parse(text);
    const result = v.safeParse(profile, data);
    return result.success ? result.output : null;
  } catch {
    return null;
  }
}

export function serializeSave(data: Save) {
  return JSON.stringify(v.parse(profile, data));
}
