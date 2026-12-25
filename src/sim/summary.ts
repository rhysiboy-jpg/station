// What a list of saved games shows of a station (#355). It's kept beside each
// save, so that showing the list doesn't mean loading every station in it.
import { DIFFICULTIES, ORBITS, type Difficulty, type OrbitType } from "./content";
import { readMission, type MissionPatch } from "./mission";
import { boolean, checked, nullable, oneOf, shape, wholeNumber, type Reader } from "./schema";
import type { Station } from "./station";
import { orbitOf } from "./time";

export interface StationSummary {
  mission: MissionPatch;
  /** How far the campaign has got: its chapter, and whether it's complete. Null in the sandbox. */
  campaign: { chapter: number; complete: boolean } | null;
  difficulty: Difficulty;
  orbitType: OrbitType;
  /** The orbit it's on, 1 for the first. */
  orbit: number;
  abandoned: boolean;
}

export function summaryOf(station: Station): StationSummary {
  const c = station.campaign;
  return {
    mission: station.mission,
    campaign: c && { chapter: c.chapter, complete: c.complete !== undefined },
    difficulty: station.difficulty,
    orbitType: station.orbit,
    orbit: orbitOf(station).orbit,
    abandoned: station.abandoned,
  };
}

const keys = <T extends string>(table: Record<T, unknown>) => Object.keys(table) as T[];

/** Reads a summary that was kept, checking it as a save is checked. */
export const readSummary: Reader<StationSummary> = shape<StationSummary>({
  mission: readMission,
  campaign: nullable(shape<{ chapter: number; complete: boolean }>({ chapter: wholeNumber, complete: boolean })),
  difficulty: oneOf(...keys(DIFFICULTIES)),
  orbitType: oneOf(...keys(ORBITS)),
  orbit: checked(wholeNumber, (n) => (n < 1 ? "is below one" : null)),
  abandoned: boolean,
});
