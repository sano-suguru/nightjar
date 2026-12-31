export const variants = {
  alert: 1,
  big: 2,
  blade: 3,
  bladehit: 2,
  boom: 3,
  bz: 1,
  charge: 1,
  chip: 3,
  clamp: 1,
  clash: 2,
  crush: 3,
  cutwire: 1,
  dash: 2,
  dmr: 1,
  empty: 1,
  fell: 1,
  foot: 3,
  gate: 1,
  hit: 3,
  hurt: 2,
  hydro: 1,
  laser: 1,
  line: 1,
  measure: 1,
  mg: 3,
  ms: 1,
  ok: 1,
  pile: 1,
  quake: 1,
  radio: 1,
  ray: 1,
  repair: 1,
  rifle: 3,
  sg: 2,
  slab: 2,
  snipe: 1,
  step: 4,
  stun: 1,
  ui: 1,
  weld: 1,
  wrench: 1,
};
export type Snd = keyof typeof variants;
export type SoundArea = "menu" | "town" | "mission";

const menu = ["ui", "ok", "rifle"] satisfies Snd[];
const town = [
  ...menu,
  "foot",
  "hydro",
  "radio",
  "step",
  "clamp",
  "wrench",
  "weld",
  "quake",
] satisfies Snd[];

function effects(keys?: readonly string[]) {
  return Object.entries(variants).flatMap(([key, count]) =>
    keys && !keys.includes(key) ? [] : Array.from({ length: count }, (_, i) => key + i),
  );
}
const areas = {
  menu: [...effects(menu), "l_wind"],
  town: [...effects(town), "l_wind", "l_town"],
  mission: [...effects(), "l_wind", "l_town", "l_thrust"],
};

export class Samples {
  private readonly requested = new Set<string>();
  private readonly pending: string[] = [];
  private active = 0;
  constructor(private readonly load: (name: string) => Promise<void>) {}

  add(area: SoundArea) {
    for (const name of areas[area]) {
      if (this.requested.has(name)) continue;
      this.requested.add(name);
      this.pending.push(name);
    }
    this.pump();
  }
  private pump() {
    while (this.active < 4) {
      const name = this.pending.shift();
      if (!name) break;
      this.active++;
      this.load(name)
        .catch(() => {
          // 読み込めない音は合成音で代える。
        })
        .finally(() => {
          this.active--;
          this.pump();
        });
    }
  }
}
