// Air pressure and Leaks (#155). Pressure evens out at once across an open
// air network (air rushes through an open hatch far faster than fans mix it),
// so each network has one pressure. A Leak lets the network's air out, faster
// the bigger the hole and the smaller the network: pressure falls
// exponentially. A network with no leak fills back up, free (the station's
// stores top it up). A closed Hatch splits a network, so only the side with the
// hole keeps falling: that's how a leak is hunted.
import { LEAKS, MODULE_TYPES, NOMINAL_PRESSURE_KPA, PRESSURE_LIMITS } from "./content";
import { networksOf } from "./networks";
import { isOffline, offlineCutsNetworks, type Leak, type ModuleId, type Station } from "./station";
import { SECONDS_PER_TICK } from "./time";

/** A module's air pressure, in kPa. */
export const pressureOf = (station: Station, id: ModuleId): number => station.pressure[id] ?? NOMINAL_PRESSURE_KPA;

export { pressureLevel } from "./levels";

/** A pressurised module's volume, in m³. */
const volume = (station: Station, id: ModuleId): number => {
  const m = station.modules.find((x) => x.id === id);
  return m && MODULE_TYPES[m.type].pressurised ? MODULE_TYPES[m.type].volume : 0;
};

interface AirSpace {
  moduleIds: ModuleId[];
  /** m³. */
  volume: number;
  /** kPa, evened out. */
  pressure: number;
  /** The leaks on it. */
  leaks: Leak[];
  /** m³/s let out at nominal pressure. */
  outflow: number;
}

/**
 * Each open air network with a volume: its pressure, evened out, and its leaks. On Hard an offline module is on no
 * network, but it's still a room with air: it's its own space, so once patched it fills back up and can recover (#215).
 */
function airSpaces(station: Station): AirSpace[] {
  const alone = offlineCutsNetworks(station)
    ? station.modules.filter((m) => isOffline(station, m.id) && m.attachment === undefined && volume(station, m.id) > 0).map((m) => ({ moduleIds: [m.id] }))
    : [];
  return [...networksOf(station, "air"), ...alone].flatMap((n) => {
    const ids = n.moduleIds.filter((id) => volume(station, id) > 0);
    const total = ids.reduce((sum, id) => sum + volume(station, id), 0);
    if (total === 0) return [];
    const pressure = ids.reduce((sum, id) => sum + pressureOf(station, id) * volume(station, id), 0) / total;
    const leaks = station.leaks.filter((l) => ids.includes(l.moduleId));
    const outflow = leaks.reduce((sum, l) => sum + LEAKS[l.size], 0);
    return [{ moduleIds: ids, volume: total, pressure, leaks, outflow }];
  });
}

/** One tick of pressure: each network evens out, loses what its leaks let out, or fills back up. */
export function stepPressure(station: Station): Pick<Station, "pressure"> {
  if (station.leaks.length === 0 && Object.keys(station.pressure).length === 0) return { pressure: station.pressure };
  const pressure: Record<ModuleId, number> = {};
  // Modules on no air network (still docking) keep what they had.
  for (const [id, p] of Object.entries(station.pressure)) pressure[Number(id)] = p;
  for (const space of airSpaces(station)) {
    const p =
      space.outflow > 0
        ? space.pressure * Math.exp((-space.outflow * SECONDS_PER_TICK) / space.volume)
        : Math.min(NOMINAL_PRESSURE_KPA, space.pressure + LEAKS.refillKpaPerTick);
    for (const id of space.moduleIds) {
      if (p >= NOMINAL_PRESSURE_KPA - 1e-9) delete pressure[id];
      else pressure[id] = p;
    }
  }
  return { pressure };
}

/** A part of the station losing air: an open air network with a leak on it. */
export interface LeakAlert {
  moduleIds: ModuleId[];
  /** kPa now. */
  pressure: number;
  /** Ticks until it falls to red at the current rate; 0 if it already has. */
  ticksToRed: number;
  /** The leaks on it, found or not. */
  leaks: Leak[];
}

/** Every part of the station losing air, soonest to red first. */
export function leakAlerts(station: Station): LeakAlert[] {
  return airSpaces(station)
    .filter((s) => s.outflow > 0)
    .map((s) => {
      const perTick = (s.outflow * SECONDS_PER_TICK) / s.volume;
      const ticksToRed = s.pressure <= PRESSURE_LIMITS.red ? 0 : Math.log(s.pressure / PRESSURE_LIMITS.red) / perTick;
      return { moduleIds: s.moduleIds, pressure: s.pressure, ticksToRed, leaks: s.leaks };
    })
    .sort((a, b) => a.ticksToRed - b.ticksToRed);
}

/** A station with a new leak in a module (a strike makes these; tests and the debug hook start them directly). */
export function withLeak(station: Station, moduleId: ModuleId, size: Leak["size"], side?: Leak["side"]): Station {
  return { ...station, leaks: [...station.leaks, { moduleId, size, found: size === "large", ...(side ? { side } : {}) }] };
}
