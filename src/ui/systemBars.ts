// What each system's bar in the status panel shows (#369): only the systems
// where a level means something have one. Power is the batteries' charge, with
// the shedding floors marked; Heat the share of the cooling in use; Water and
// Food the orbits left, full at 10. Every figure is the simulation's own.
// Pure: no DOM, so it's tested directly.
import { type Station, stationReadings } from "../sim";
import { floorLabels, powerGauge } from "./powerGauge";
import type { SystemId } from "./systems";

/** Water and food fill their bars at this many orbits. */
export const FULL_AT_ORBITS = 10;

export interface SystemBar {
  /** How full, 0 to 1. */
  fill: number;
  /** What the level means, in words. */
  title: string;
  /** Marks along it, 0 to 1: where equipment starts being shed. */
  marks?: number[];
  /** When the level itself is trouble. */
  level?: "warn" | "bad";
}

const percent = (n: number) => `${Math.round(n * 100)}%`;
const upTo1 = (n: number) => Math.min(1, Math.max(0, n));

function lasting(what: string, orbits: number | null): SystemBar | null {
  if (orbits === null) return null;
  return { fill: upTo1(orbits / FULL_AT_ORBITS), title: orbits >= FULL_AT_ORBITS ? `${what} for ${FULL_AT_ORBITS} orbits or more.` : `${what} for ${orbits.toFixed(1)} of ${FULL_AT_ORBITS} orbits.` };
}

/** This system's bar; null where a level means nothing, or there's nothing to measure yet. */
export function systemBar(id: SystemId, station: Station): SystemBar | null {
  const r = stationReadings(station);
  if (id === "power") {
    const gauge = powerGauge(r.power);
    if (gauge.charge === null) return null;
    return { fill: upTo1(gauge.charge), title: gauge.title, marks: floorLabels().map((f) => f.at), ...(gauge.level === "good" ? {} : { level: gauge.level }) };
  }
  if (id === "heat") {
    const load = r.heat.networks.reduce((sum, n) => sum + n.load, 0);
    const capacity = r.heat.networks.reduce((sum, n) => sum + n.capacity, 0);
    if (capacity <= 0) return null;
    return load > capacity ? { fill: 1, title: "All the cooling in use, and more wanted.", level: "warn" } : { fill: upTo1(load / capacity), title: `${percent(load / capacity)} of the cooling in use.` };
  }
  if (id === "water") {
    if (r.campaign) return r.campaign.waterAboard <= 0 ? { fill: 0, title: "No water left.", level: "bad" } : lasting("Water", r.campaign.waterOrbitsLeft);
    const { stored, capacity } = r.lifeSupport.water;
    return capacity > 0 ? { fill: upTo1(stored / capacity), title: `Tanks ${percent(stored / capacity)} full.` } : null;
  }
  if (id === "food" && r.campaign) return lasting("Food", r.campaign.foodOrbitsLeft);
  return null;
}
