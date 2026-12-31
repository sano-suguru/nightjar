import type { Loadout } from "../content/data";
import type { Lang } from "../i18n/i18n";
import type { Bindings } from "../platform/keys";

export interface Save {
  money: number;
  own: string[];
  lo: Loadout;
  done: string[];
  tut: number;
  rank: Record<string, string>;
  read: number;
  heard: string[];
  wear: number;
  lost: number;
  flag: string[];
  cond: string[];
  best: Record<string, number>;
  paint: string;
  ach: string[];
  /** 前の冬までに果たした任務 */ past: string[];
  lap: number;
  set: {
    auto: boolean;
    calm: boolean;
    easy: boolean;
    mute: boolean;
    bgm: number;
    sfx: number;
    vibe: boolean;
    lite: boolean;
    keys: Bindings;
    lang: Lang;
  };
}
export type Settings = Save["set"];
