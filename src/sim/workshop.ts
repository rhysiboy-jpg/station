// The Workshop (#239, rule R22): a module whose built-in fabricator turns Ore
// from the cargo hold into Spare parts, kg for kg, while it runs and a crew
// member is in the Workshop. "Make an extinguisher" is a job there (jobs.ts).
// Campaign only: in the sandbox the fabricator just draws power.
import { EQUIPMENT_TYPES, type EquipmentType } from "./content";
import { modeFactor } from "./controlCentre";
import { powerOf, type PowerReport } from "./power";
import { isOffline, type ModuleId, type PlacedModule, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** kg of Spare parts a module makes each orbit while working: the sum of its fabricators. Zero for anything but a Workshop. */
export function sparesPerOrbitOf(m: PlacedModule): number {
  return m.slots.reduce((sum, e) => sum + ((e && (EQUIPMENT_TYPES[e] as EquipmentType).sparesPerOrbit) || 0), 0);
}

/** Whether a module is a Workshop: it has a fabricator. */
export const isWorkshop = (m: PlacedModule): boolean => sparesPerOrbitOf(m) > 0;

/** Why a Workshop isn't making parts, in words, or undefined if it is. */
export function whyNotMaking(station: Station, m: PlacedModule, power: PowerReport = powerOf(station)): string | undefined {
  if (m.attachment) return "it isn't hooked up yet";
  if (isOffline(station, m.id)) return "the Workshop is offline";
  const running = power.modules[m.id]?.running.slots ?? [];
  const on = m.slots.some((e, i) => e && (EQUIPMENT_TYPES[e] as EquipmentType).sparesPerOrbit && running[i]);
  if (!on) return "the fabricator is off: no power, or it needs a repair";
  if (m.crew < 1) return "nobody is in it: move a crew member in";
  if ((station.campaign?.cargo.ore ?? 0) <= 0) return "there's no ore in the hold: the Harvester brings it";
  return undefined;
}

/** One tick of every Workshop: ore from the hold becomes Spare parts. */
export function stepWorkshops(station: Station, power: PowerReport): Station {
  const c = station.campaign;
  if (!c || (c.cargo.ore ?? 0) <= 0) return station;
  let ore = c.cargo.ore ?? 0;
  let made = 0;
  for (const m of station.modules) {
    if (!isWorkshop(m) || whyNotMaking(station, m, power) !== undefined) continue;
    // Boost or Economy through a Control centre (#240).
    const kg = Math.min(ore, (sparesPerOrbitOf(m) * (m.slots[0] ? modeFactor(station, m, m.slots[0], "output") : 1)) / TICKS_PER_ORBIT);
    ore -= kg;
    made += kg;
  }
  if (made <= 0) return station;
  const before = c.partsMade ?? 0;
  const news =
    before === 0
      ? [{ tick: station.tick, text: "The Workshop has made its first spare parts from the Harvester's ore. It goes on while someone works in it, with power and ore.", change: 0 }]
      : [];
  return {
    ...station,
    campaign: {
      ...c,
      partsMade: before + made,
      cargo: { ...c.cargo, ore, spares: (c.cargo.spares ?? 0) + made },
      news: news.length > 0 ? [...c.news, ...news] : c.news,
    },
  };
}

/** A Workshop as the inspector shows it (#239). */
export interface WorkshopReading {
  making: boolean;
  why?: string;
  /** kg of Spare parts an orbit while it works. */
  sparesPerOrbit: number;
  /** kg of Ore in the hold. */
  ore: number;
  /** Orbits of work the ore in the hold is worth, at this Workshop's rate. */
  oreOrbits: number;
}

export function workshopReading(station: Station, moduleId: ModuleId): WorkshopReading | undefined {
  const m = station.modules.find((x) => x.id === moduleId);
  if (!m || !station.campaign || !isWorkshop(m)) return undefined;
  const why = whyNotMaking(station, m);
  const ore = station.campaign.cargo.ore ?? 0;
  return { making: why === undefined, ...(why ? { why } : {}), sparesPerOrbit: sparesPerOrbitOf(m), ore, oreOrbits: ore / sparesPerOrbitOf(m) };
}
