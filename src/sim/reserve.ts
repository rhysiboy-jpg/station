// The Reserve (#168, rule R11): how many orbits the station could last with no
// launches at all, the shortest of its food and water, its spare parts and its
// extinguishers. Spare parts allow for the Wear the station can expect (a
// service for every piece each time it reaches half worn, plus any repairs
// owed now); extinguishers for the fires it can expect from failures and bursts.
import { DIFFICULTIES, EQUIPMENT_TYPES, FIRE, NOMINAL_TEMPERATURE, REFIT_SPARES, RESERVE, REPAIR_SPARES, SERVICE_SPARES, WEAR } from "./content";
import type { Level } from "./levels";
import type { Station } from "./station";
import { burstChancePerOrbit, failureChancePerOrbit, wearRuns, wornPieces } from "./wear";
import { remembered } from "./memo";
import { stationReadings } from "./readings";

export type ReserveSupply = "food" | "water" | "spares" | "extinguishers";

export interface Reserve {
  /** Orbits the shortest supply lasts; Infinity if nothing runs down. */
  orbits: number;
  /** The supply that runs out first. */
  shortest: ReserveSupply;
  level: Level;
}

export const reserveLevel = (orbits: number): Level => (orbits < RESERVE.red ? "red" : orbits < RESERVE.yellow ? "yellow" : "ok");

/** Orbits a stock lasts at a rate, after what's owed now. */
const lasts = (stock: number, owed: number, perOrbit: number): number => {
  const left = stock - owed;
  if (left <= 0) return 0;
  return perOrbit > 0 ? left / perOrbit : Infinity;
};

/** Spare parts a piece of equipment costs per orbit of running, serviced each time it reaches half worn. */
const SPARES_PER_PIECE_ORBIT = SERVICE_SPARES / (WEAR.safeBelow * WEAR.orbitsToWearOut);

/** The station's Reserve: from chapter 4, while Wear runs; null before then. */
export const reserveOf: (station: Station) => Reserve | null = remembered(reserveFor);

function reserveFor(station: Station): Reserve | null {
  const c = station.campaign;
  // The tick's readings, not the campaign worked out again (#228).
  const report = stationReadings(station).campaign;
  if (!c || !report || !wearRuns(station)) return null;
  const pieces = wornPieces(station);
  const working = pieces.filter((p) => !p.damaged);
  // Spare parts: services as everything wears, and repairs owed now.
  // Jobs already queued have taken what they need from the hold: those aren't owed again.
  const queued = (kind: string, p: { moduleId: number; mount?: { kind: string; index: number } }) =>
    c.jobs.some((j) => j.kind === kind && j.moduleId === p.moduleId && (p.mount === undefined || (j.mount?.kind === p.mount.kind && j.mount.index === p.mount.index)));
  // A burnt-out module is owed once, as its Refit, which repairs its pieces too; nothing once that's queued (#221).
  const burnt = new Set(station.burntOut);
  const repairs = pieces.filter((p) => p.damaged && !burnt.has(p.moduleId) && !queued("repair", p)).reduce((sum, p) => sum + (REPAIR_SPARES[p.equipment] ?? 0), 0);
  const refits = [...burnt].filter((moduleId) => !queued("refit", { moduleId })).length * REFIT_SPARES;
  const owed = repairs + refits;
  const spares = lasts(c.cargo.spares ?? 0, owed, working.length * SPARES_PER_PIECE_ORBIT);
  // Extinguishers: fires burning now, and those failures and bursts can be expected to start.
  const burning = station.fires.filter((f) => !queued("fight-fire", f)).reduce((sum, f) => sum + FIRE.extinguishers[f.size], 0);
  const firesPerOrbit = working.reduce((sum, p) => {
    const type = EQUIPMENT_TYPES[p.equipment] as { draw: number; storage?: number };
    const battery = type.storage ? burstChancePerOrbit(p.wear, station.temperature[p.moduleId] ?? NOMINAL_TEMPERATURE, DIFFICULTIES[station.difficulty].bursts) : 0;
    const failing = p.mount.kind === "slot" && type.draw > 0 ? failureChancePerOrbit(p.wear, DIFFICULTIES[station.difficulty].failures) * FIRE.startChance : 0;
    return sum + battery + failing;
  }, 0);
  const extinguishers = lasts(c.cargo.extinguishers ?? 0, burning, firesPerOrbit * FIRE.extinguishers.small);
  const all: [ReserveSupply, number][] = [
    ["food", report.foodOrbitsLeft ?? Infinity],
    ["water", report.waterOrbitsLeft ?? Infinity],
    ["spares", spares],
    ["extinguishers", extinguishers],
  ];
  const [shortest, orbits] = all.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { orbits, shortest, level: reserveLevel(orbits) };
}
