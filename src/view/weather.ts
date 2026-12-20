// Earth's weather behind the station (#285): the prevailing winds that drift
// the cloud, and the ordinary storms that come and go where they really form.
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
 * Each of the two cloud maps drifts for this many orbits while it fades in
 * and out, and is back home when it shows most: so clouds move with the wind
 * but the world's cloud patterns stay where they are.
 */
export const DRIFT_ORBITS = 30;

export type Basin = "atlantic" | "east-pacific" | "west-pacific" | "bay-of-bengal" | "south-indian" | "north-atlantic-low" | "north-pacific-low" | "southern-ocean-low";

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
  /** How they move, in degrees an orbit, and how their path curves (degrees of longitude an orbit, per orbit). */
  move: [number, number];
  curve: number;
  /** How long one lasts and the quiet between, in orbits; its size in degrees. */
  life: [number, number];
  gap: [number, number];
  radius: [number, number];
  /** How many can be about at once. */
  slots: number;
}

/**
 * Where storms form and how they go, roughly as they really do. Tropical
 * cyclones form over warm seas and drift west and poleward, the Atlantic's
 * curving back north-east; mid-latitude lows ride the westerlies east. An
 * orbit is 92 minutes, so 100 orbits is about six days.
 */
export const BASINS: Record<Basin, BasinRule> = {
  atlantic: { latitude: [10, 20], longitude: [-60, -25], move: [-0.4, 0.1], curve: 0.003, life: [80, 140], gap: [100, 260], radius: [4, 7], slots: 2 },
  "east-pacific": { latitude: [10, 17], longitude: [-120, -100], move: [-0.3, 0.05], curve: 0, life: [60, 110], gap: [120, 280], radius: [3.5, 6], slots: 1 },
  "west-pacific": { latitude: [8, 20], longitude: [130, 165], move: [-0.3, 0.12], curve: 0.002, life: [80, 150], gap: [70, 200], radius: [5, 8], slots: 2 },
  "bay-of-bengal": { latitude: [10, 16], longitude: [85, 92], move: [-0.08, 0.08], curve: 0, life: [50, 90], gap: [180, 400], radius: [3.5, 5.5], slots: 1 },
  "south-indian": { latitude: [-18, -10], longitude: [55, 100], move: [-0.25, -0.08], curve: 0, life: [70, 120], gap: [140, 300], radius: [4, 6.5], slots: 1 },
  "north-atlantic-low": { latitude: [45, 58], longitude: [-55, -25], move: [0.6, 0.05], curve: 0, life: [40, 80], gap: [30, 90], radius: [5, 8], slots: 1 },
  "north-pacific-low": { latitude: [40, 55], longitude: [155, 185], move: [0.6, 0.05], curve: 0, life: [40, 80], gap: [30, 90], radius: [5, 8], slots: 1 },
  "southern-ocean-low": { latitude: [-60, -45], longitude: [-180, 180], move: [0.7, 0], curve: 0, life: [40, 80], gap: [15, 60], radius: [6, 9], slots: 3 },
};

/** The most storms there can be at once: one for each slot of every basin. */
export const MAX_STORMS = Object.values(BASINS).reduce((sum, b) => sum + b.slots, 0);

/** Random numbers for one slot's one storm, from the seed alone. */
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

/** The storms about at this moment: each slot has one storm after another, with quiet between. */
export function stormsAt(seed: number, orbits: number): Storm[] {
  const storms: Storm[] = [];
  let slot = 0;
  for (const [basin, rule] of Object.entries(BASINS) as [Basin, BasinRule][]) {
    for (let s = 0; s < rule.slots; s++, slot++) {
      // Each slot keeps its own rhythm: a fixed cycle of storm and quiet, started at its own point.
      const [cycleDraw, startDraw] = draws(seed, slot, -1, 2);
      const cycle = between(rule.life, 0.5) + between(rule.gap, cycleDraw!);
      const at = orbits + startDraw! * cycle;
      const generation = Math.floor(at / cycle);
      const age = at - generation * cycle;
      const [lifeDraw, latDraw, lonDraw, sizeDraw] = draws(seed, slot, generation, 4);
      const life = Math.min(cycle, between(rule.life, lifeDraw!));
      if (age >= life) continue;
      storms.push({
        basin,
        latitude: between(rule.latitude, latDraw!) + rule.move[1] * age,
        longitude: wrap(between(rule.longitude, lonDraw!) + rule.move[0] * age + rule.curve * age * age),
        radius: between(rule.radius, sizeDraw!),
        // It builds, holds at its height for a while, and dies away.
        strength: Math.min(1, Math.sin((Math.PI * age) / life) * 1.4),
      });
    }
  }
  return storms;
}
