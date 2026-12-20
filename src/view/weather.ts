// Earth's weather behind the station (#285): the prevailing winds that drift
// the cloud photo, and the tropical storms that come and go where they really form.
// Pure: from the campaign's seed and the clock alone, so it's tested directly,
// and the globe's shader (backdropView.ts) only draws it. It's for the look
// alone: nothing in the game reads it.
import { nextRandom } from "../sim";

/**
 * The prevailing wind at a latitude (degrees), in degrees of longitude an orbit:
 * negative westward. The trade winds blow west in the tropics, the westerlies
 * east at mid-latitudes, faster, and the polar easterlies west again. An orbit
 * is 92 minutes, so 0.35 degrees an orbit is about 6 m/s at the equator.
 */
export const WIND = { trades: -0.35, westerlies: 0.7, polar: -0.15 } as const;

export function windAt(latitude: number): number {
  const l = Math.abs(latitude);
  return WIND.trades * Math.exp(-((latitude / 18) ** 2)) + WIND.westerlies * Math.exp(-(((l - 48) / 12) ** 2)) + WIND.polar * Math.exp(-(((l - 75) / 8) ** 2));
}

/**
 * The cloud map is drawn twice, each copy drifting for this many orbits while
 * it fades in and out, and back home when it shows most: so clouds move with
 * the wind but the world's cloud patterns stay where they are.
 */
export const DRIFT_ORBITS = 30;

/** Where tropical cyclones form: the photo already has the lows of the stormy belts. */
export type Basin = "atlantic" | "east-pacific" | "west-pacific" | "south-indian";

export interface Storm {
  basin: Basin;
  /** Its centre, in degrees. */
  latitude: number;
  longitude: number;
  /** How far its cloud reaches from the centre, in degrees of arc. */
  radius: number;
  /** 0 as it forms or dies away, 1 at its height. */
  strength: number;
}

interface BasinRule {
  /** Where its storms form, in degrees. */
  latitude: [number, number];
  longitude: [number, number];
  /** How they move, west and poleward, in degrees an orbit. */
  move: [number, number];
  /** How long one lasts and the quiet between, in orbits; its size in degrees. */
  life: [number, number];
  gap: [number, number];
  radius: [number, number];
}

/**
 * Where hurricanes, typhoons and cyclones form, roughly as they really do: over
 * warm seas, drifting west and away from the equator. One at a time in each
 * basin. An orbit is 92 minutes, so 100 orbits is about six days.
 */
export const BASINS: Record<Basin, BasinRule> = {
  atlantic: { latitude: [10, 20], longitude: [-60, -25], move: [-0.35, 0.1], life: [80, 140], gap: [100, 260], radius: [4, 7] },
  "east-pacific": { latitude: [10, 17], longitude: [-120, -100], move: [-0.3, 0.05], life: [60, 110], gap: [120, 280], radius: [3.5, 6] },
  "west-pacific": { latitude: [8, 20], longitude: [130, 165], move: [-0.3, 0.1], life: [80, 150], gap: [70, 200], radius: [5, 8] },
  "south-indian": { latitude: [-18, -10], longitude: [55, 100], move: [-0.25, -0.08], life: [70, 120], gap: [140, 300], radius: [4, 6.5] },
};

/** The most storms there can be at once: one a basin. */
export const MAX_STORMS = Object.keys(BASINS).length;

/** Random numbers for one basin's one storm, from the seed alone. */
function draws(seed: number, slot: number, generation: number, count: number): number[] {
  let state = (seed ^ Math.imul(slot + 1, 0x9e3779b1) ^ Math.imul(generation + 7, 0x85ebca6b)) >>> 0;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const next = nextRandom(state);
    out.push(next.value);
    state = next.state;
  }
  return out;
}

const between = ([lo, hi]: [number, number], t: number) => lo + (hi - lo) * t;
const wrap = (longitude: number) => ((((longitude + 180) % 360) + 360) % 360) - 180;

/** The storms about at this moment: each basin has one storm after another, with quiet between. */
export function stormsAt(seed: number, orbits: number): Storm[] {
  const storms: Storm[] = [];
  (Object.entries(BASINS) as [Basin, BasinRule][]).forEach(([basin, rule], slot) => {
    // Each basin keeps its own rhythm: a fixed cycle of storm and quiet, started at its own point.
    const [cycleDraw, startDraw] = draws(seed, slot, -1, 2);
    const cycle = between(rule.life, 0.5) + between(rule.gap, cycleDraw!);
    const at = orbits + startDraw! * cycle;
    const generation = Math.floor(at / cycle);
    const age = at - generation * cycle;
    const [lifeDraw, latDraw, lonDraw, sizeDraw] = draws(seed, slot, generation, 4);
    const life = Math.min(cycle, between(rule.life, lifeDraw!));
    if (age >= life) return;
    storms.push({
      basin,
      latitude: between(rule.latitude, latDraw!) + rule.move[1] * age,
      longitude: wrap(between(rule.longitude, lonDraw!) + rule.move[0] * age),
      radius: between(rule.radius, sizeDraw!),
      // It builds, holds at its height for a while, and dies away.
      strength: Math.min(1, Math.sin((Math.PI * age) / life) * 1.4),
    });
  });
  return storms;
}
