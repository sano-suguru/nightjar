export const ROADS = [300, 900, 1500, 2100] as const;
export const ROAD_WIDTH = 96;
export const CITY_SIZE = 2400;
const landing = [1200, 2250, 170] as const;
export const districts = {
  city: { plazas: [landing], paving: 0 },
  deep: { plazas: [landing], paving: 0 },
  plant: { plazas: [landing, [1200, 1200, 300]], paving: 112 },
  tower: { plazas: [landing, [1200, 620, 420]], paving: 0 },
  nine: { plazas: [landing, [1200, 640, 150]], paving: 160 },
} as const;
export type District = keyof typeof districts;

const edges = [0, ...ROADS, CITY_SIZE];
export function blockEdge(n: number, upper: boolean) {
  for (const [i, lo] of edges.entries()) {
    const hi = edges[i + 1];
    if (hi !== undefined && n >= lo && n <= hi)
      return upper ? hi - (i < ROADS.length ? 58 : 14) : lo + (i ? 58 : 14);
  }
  return n;
}
