// What a removed module leaves behind (#228): the station keeps records per
// module (its temperature, air, pressure, time in red...) and closed hatches by
// the ports they join. Once the module has gone, those go too: a module joined
// at the same port later starts fresh, its hatch open.
import { parseMountKey } from "./equipment";
import { connectionsOf, hatchKey } from "./placement";
import type { ModuleId, Station } from "./station";

const keep = <T>(record: Record<ModuleId, T>, here: Set<ModuleId>): Record<ModuleId, T> => {
  const entries = Object.entries(record).filter(([id]) => here.has(Number(id)));
  return entries.length === Object.keys(record).length ? record : (Object.fromEntries(entries) as Record<ModuleId, T>);
};

/** The station without anything kept for modules no longer on it. Unchanged (the same object) when nothing is. */
export function withoutLeftovers(station: Station): Station {
  const here = new Set(station.modules.map((m) => m.id));
  const joined = new Set(connectionsOf(station).map(hatchKey));
  const onHere = (key: string) => {
    const at = parseMountKey(key);
    return at !== null && here.has(at.moduleId);
  };
  const next: Station = {
    ...station,
    temperature: keep(station.temperature, here),
    water: keep(station.water, here),
    air: keep(station.air, here),
    redTicks: keep(station.redTicks, here),
    pressure: keep(station.pressure, here),
    powerLoadsRunning: keep(station.powerLoadsRunning, here),
    offline: station.offline.filter((id) => here.has(id)),
    burntOut: station.burntOut.filter((id) => here.has(id)),
    fires: station.fires.filter((f) => here.has(f.moduleId)),
    leaks: station.leaks.filter((l) => here.has(l.moduleId)),
    closedHatches: station.closedHatches.filter((key) => joined.has(key)),
    damaged: station.damaged.filter(onHere),
    wear: Object.fromEntries(Object.entries(station.wear).filter(([key]) => onHere(key))),
  };
  const same = (Object.keys(next) as (keyof Station)[]).every((k) => {
    const a = next[k];
    const b = station[k];
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length;
    if (a && b && typeof a === "object" && typeof b === "object") return Object.keys(a).length === Object.keys(b).length;
    return false;
  });
  return same ? station : next;
}
