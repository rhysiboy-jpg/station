// The simulation clock (ADR 0002): fixed ticks, a repeating orbit of Day and Eclipse.
import { ORBITS } from "./content";
import type { Station } from "./station";

/** Ticks per real second at 1x. Speed controls run more ticks per second, never bigger ones. */
export const TICKS_PER_SECOND_AT_1X = 10;

/** One orbit is two minutes at 1x. */
export const TICKS_PER_ORBIT = 1200;

/**
 * Ticks of each orbit in sunlight, by the station's orbit type (#245): low Earth orbit is about 60% day,
 * 40% eclipse; geostationary is all day, with no Eclipse.
 */
export const dayTicks = (station: Pick<Station, "orbit">): number => Math.round(TICKS_PER_ORBIT * ORBITS[station.orbit].dayFraction);

/**
 * Simulated seconds per tick. A real low Earth orbit is about 92 minutes, so each
 * tick stands for 92 * 60 / 1200 = 4.6 seconds. Power and life support use this, so
 * real-world rates (kW, kg per day) carry over without rescaling.
 */
export const SECONDS_PER_TICK = (92 * 60) / TICKS_PER_ORBIT;

export type OrbitPhase = "day" | "eclipse";

export interface OrbitState {
  /** 1 for the first orbit. */
  orbit: number;
  phase: OrbitPhase;
  ticksToNextPhase: number;
  /** 0 to 1 through the current orbit. */
  progress: number;
}

/** Whether the station's orbit has an Eclipse at all (#245). */
export const hasEclipse = (station: Pick<Station, "orbit">): boolean => dayTicks(station) < TICKS_PER_ORBIT;

export function orbitOf(station: Station): OrbitState {
  const inOrbit = station.tick % TICKS_PER_ORBIT;
  const dayEnds = dayTicks(station);
  const day = inOrbit < dayEnds;
  return {
    orbit: Math.floor(station.tick / TICKS_PER_ORBIT) + 1,
    phase: day ? "day" : "eclipse",
    ticksToNextPhase: day ? dayEnds - inOrbit : TICKS_PER_ORBIT - inOrbit,
    progress: inOrbit / TICKS_PER_ORBIT,
  };
}

/** Orbits in a 24-hour day: about 15.65. */
export const ORBITS_PER_DAY = 86_400 / (SECONDS_PER_TICK * TICKS_PER_ORBIT);
