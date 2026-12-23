// Warnings, failure and recovery: each module's readings become yellow and red
// warnings. A module that stays red goes offline, its crew move somewhere fit,
// and it recovers once its readings are back below yellow. If crew must move
// and nowhere fit is reachable, the station is abandoned.
import { co2Level, smokeLevel, foodLevel, pressureLevel, moreSeriousFirst, o2Level, powerLevel, temperatureLevel, waterLevel, worseLevel, type Level } from "./levels";
import {
  CREW,
  MODULE_TYPES,
  NOMINAL_TEMPERATURE,
  DIFFICULTIES,
  PRESSURE_LIMITS,
  TEMPERATURE_LIMITS,
} from "./content";
import { lifeSupportOf, type LifeSupportReport } from "./lifeSupport";
import { pressureOf } from "./leaks";
import { connectionsFor } from "./placement";
import { powerOf, type PowerReport } from "./power";
import { crewRoomOf, isOffline, occupied, offlineCutsNetworks, type AbandonCause, type ModuleId, type PlacedModule, type Station } from "./station";
import { ORBITS_PER_DAY } from "./time";

export type { Level } from "./levels";

/** What a warning is about. Power warns but never takes a module offline on its own. */
export type Condition = Exclude<AbandonCause, "room"> | "power";

export interface Warning {
  moduleId: ModuleId;
  condition: Condition;
  level: Exclude<Level, "ok">;
  /** The reading: °C, kPa (gas or pressure), kg of water on its network or of food in the hold, or 0 for power. */
  value: number;
}

export interface ModuleStatus {
  /** Its worst warning. */
  level: Level;
  warnings: Warning[];
  offline: boolean;
  /** Ticks left before it goes offline, while counting down in red; otherwise null. */
  ticksToOffline: number | null;
}

export interface FailureReport {
  modules: Record<ModuleId, ModuleStatus>;
  /** Every current warning, red first. */
  warnings: Warning[];
  abandoned: boolean;
  abandonedBecause: Station["abandonedBecause"];
}

interface Readings {
  power: PowerReport;
  life: LifeSupportReport;
}

/**
 * A module's warnings. Air and water are judged as if `crewed` crew were aboard:
 * they only matter to people, so an empty module never counts down on them.
 */
function warningsOf(station: Station, module: PlacedModule, readings: Readings, crewed: boolean): Warning[] {
  const warnings: Warning[] = [];
  // A module still docking is in nobody's care yet.
  if (module.attachment?.stage === "docking") return warnings;
  const add = (condition: Condition, level: Level, value: number) => {
    if (level !== "ok") warnings.push({ moduleId: module.id, condition, level, value });
  };

  const temperature = station.temperature[module.id] ?? NOMINAL_TEMPERATURE;
  add("temperature", temperatureLevel(temperature), temperature);

  const air = readings.life.modules[module.id];
  if (air) {
    add("o2", o2Level(air.o2), air.o2);
    add("co2", co2Level(air.co2), air.co2);
    // Smoke from a fire (#165).
    if (air.smoke > 0) add("smoke", smokeLevel(air.smoke), air.smoke);
    // Air pressure (#155): a leak's warning.
    const pressure = pressureOf(station, module.id);
    add("pressure", pressureLevel(pressure), pressure);
  }

  if (crewed && MODULE_TYPES[module.type].pressurised) {
    const network = readings.life.water.networks.find((n) => n.moduleIds.includes(module.id));
    const stored = network?.stored ?? 0;
    const capacity = network?.capacity ?? 0;
    add("water", waterLevel(stored, capacity), stored);
  }

  // Food is the station's, in the cargo hold: every crewed module feels a shortage.
  const food = station.campaign?.cargo.food;
  if (crewed && food !== undefined && MODULE_TYPES[module.type].pressurised) {
    const perOrbit = ((readings.life.crew + readings.life.visitors) * CREW.foodPerDay) / ORBITS_PER_DAY;
    add("food", foodLevel(food, perOrbit), food);
  }

  const power = readings.power.modules[module.id];
  // Waiting for its hook-up, a module has no power by design.
  if (power && !power.offline && power.demand > 0 && !module.attachment) {
    add("power", powerLevel(power), 0);
  }
  return warnings;
}

/** Conditions that count towards going offline: temperature and pressure always; air and water only with crew aboard. */
function counts(warning: Warning, crewed: boolean): boolean {
  if (warning.condition === "power") return false;
  // Smoke (#165) counts crew or not, like temperature and pressure.
  if (warning.condition === "temperature" || warning.condition === "pressure" || warning.condition === "smoke") return true;
  return crewed;
}

/** The most serious level among some warnings. */
const worst = (warnings: Warning[]): Level => warnings.reduce<Level>((level, w) => worseLevel(level, w.level), "ok");

function readingsOf(station: Station, power?: PowerReport): Readings {
  return { power: power ?? powerOf(station), life: lifeSupportOf(station) };
}

export function failureOf(station: Station, power?: PowerReport): FailureReport {
  const readings = readingsOf(station, power);
  const modules: Record<ModuleId, ModuleStatus> = {};
  for (const m of station.modules) {
    // Visitors need air, water and food as crew do (#218).
    const warnings = warningsOf(station, m, readings, occupied(m));
    const red = warnings.some((w) => w.level === "red" && counts(w, occupied(m)));
    const offline = isOffline(station, m.id);
    modules[m.id] = {
      level: worst(warnings),
      warnings,
      offline,
      ticksToOffline: !offline && red ? offlineAfterTicks(station) - (station.redTicks[m.id] ?? 0) : null,
    };
  }
  const warnings = Object.values(modules)
    .flatMap((s) => s.warnings)
    .sort((a, b) => moreSeriousFirst(a.level, b.level));
  return { modules, warnings, abandoned: station.abandoned, abandonedBecause: station.abandonedBecause };
}

/** Ticks a module stays red before it goes offline, on this station's difficulty (#244): the warning grace. */
export const offlineAfterTicks = (station: Pick<Station, "difficulty">): number => DIFFICULTIES[station.difficulty].offlineAfterTicks;

/** One tick of the failure state machine. Reads the tick's starting state, like every other system. */
export function stepFailure(
  station: Station,
  power: PowerReport,
): Pick<Station, "modules" | "redTicks" | "offline" | "abandoned" | "abandonedBecause"> {
  if (station.abandoned) {
    const { modules, redTicks, offline, abandoned, abandonedBecause } = station;
    return { modules, redTicks, offline, abandoned, abandonedBecause };
  }
  const readings = readingsOf(station, power);
  const redTicks: Record<ModuleId, number> = {};
  const offline = new Set(station.offline);

  for (const m of station.modules) {
    const warnings = warningsOf(station, m, readings, occupied(m)).filter((w) => counts(w, occupied(m)));
    if (offline.has(m.id)) {
      // Recovers once every reading that counts is back below yellow. Its crew have left,
      // so in practice that is its temperature.
      // A burnt-out module (#166) stays offline until a Refit.
      if (warnings.length === 0 && !station.burntOut.includes(m.id)) offline.delete(m.id);
    } else if (warnings.some((w) => w.level === "red")) {
      const ticks = (station.redTicks[m.id] ?? 0) + 1;
      if (ticks >= offlineAfterTicks(station)) offline.add(m.id);
      else redTicks[m.id] = ticks;
    }
  }

  // Crew leave offline modules for the nearest reachable modules that are fit
  // to hold them, filling each up to its room before trying the next.
  const after = { ...station, offline: [...offline].sort((a, b) => a - b) };
  const crew = new Map(station.modules.map((m) => [m.id, m.crew]));
  const byId = new Map(station.modules.map((m) => [m.id, m]));
  let abandoned = false;
  let abandonedBecause: Station["abandonedBecause"] = null;
  for (const m of station.modules) {
    let leaving = crew.get(m.id) ?? 0;
    if (!offline.has(m.id) || leaving === 0) continue;
    const refuges = fitRefuges(after, m.id, readings);
    for (const refuge of refuges) {
      const room = crewRoomOf(byId.get(refuge) as PlacedModule, crew.get(refuge) ?? 0);
      const moving = Math.min(room, leaving);
      crew.set(refuge, (crew.get(refuge) ?? 0) + moving);
      leaving -= moving;
      if (leaving === 0) break;
    }
    crew.set(m.id, leaving);
    if (leaving > 0) {
      abandoned = true;
      const cause = warningsOf(station, m, readings, true).find((w) => w.level === "red" && w.condition !== "power");
      // Somewhere fit was reachable but full: the crew left for want of room.
      abandonedBecause = refuges.length > 0 ? "room" : ((cause?.condition as Station["abandonedBecause"]) ?? null);
      break;
    }
  }

  const modules = abandoned
    ? station.modules.map((m) => (m.crew > 0 ? { ...m, crew: 0 } : m))
    : // Kept as it is while nobody moves (#262): what's remembered for a modules list then lasts from tick to tick.
      station.modules.every((m) => crew.get(m.id) === m.crew)
      ? station.modules
      : station.modules.map((m) => (crew.get(m.id) === m.crew ? m : { ...m, crew: crew.get(m.id) ?? 0 }));
  return { modules, redTicks: abandoned ? {} : redTicks, offline: after.offline, abandoned, abandonedBecause };
}

/**
 * Every module crew could shelter in, nearest first (by connections through
 * pressurised modules): online, with nothing in red for crew. On hard
 * difficulty the way can't pass through an offline module.
 */
function fitRefuges(station: Station, from: ModuleId, readings: Readings): ModuleId[] {
  const byId = new Map(station.modules.map((m) => [m.id, m]));
  const pressurised = (id: ModuleId) => {
    const m = byId.get(id);
    return m !== undefined && MODULE_TYPES[m.type].pressurised;
  };
  const neighbours = new Map<ModuleId, ModuleId[]>();
  for (const { a, b } of connectionsFor(station, "air")) {
    if (!pressurised(a.moduleId) || !pressurised(b.moduleId)) continue;
    neighbours.set(a.moduleId, [...(neighbours.get(a.moduleId) ?? []), b.moduleId]);
    neighbours.set(b.moduleId, [...(neighbours.get(b.moduleId) ?? []), a.moduleId]);
  }

  const cut = offlineCutsNetworks(station);
  const fit: ModuleId[] = [];
  const seen = new Set([from]);
  let frontier = [from];
  while (frontier.length > 0) {
    const next: ModuleId[] = [];
    for (const id of frontier) {
      for (const n of [...(neighbours.get(id) ?? [])].sort((x, y) => x - y)) {
        if (seen.has(n)) continue;
        seen.add(n);
        const module = byId.get(n) as PlacedModule;
        const unfit = warningsOf(station, module, readings, true).some((w) => w.level === "red" && w.condition !== "power");
        if (!isOffline(station, n) && !unfit) fit.push(n);
        if (!(cut && isOffline(station, n))) next.push(n);
      }
    }
    frontier = next;
  }
  return fit;
}

/** What each condition that holds a module offline needs before it recovers (#227). */
const RECOVERS_ONCE: Record<Exclude<Condition, "power">, string> = {
  temperature: `it cools below ${TEMPERATURE_LIMITS.yellow} °C`,
  pressure: `its air pressure is back above ${PRESSURE_LIMITS.yellow} kPa`,
  smoke: "its smoke clears",
  o2: "its oxygen is back up",
  co2: "its CO2 is back down",
  water: "it has water again",
  food: "it has food again",
};

/**
 * Why an offline module is still offline, in words (#227): a burnt-out module waits for a Refit;
 * any other recovers once every reading that counts is back below yellow, so say which are still out.
 */
export function offlineWhy(station: Station, module: PlacedModule): string {
  if (station.burntOut.includes(module.id)) return "Burnt out: it stays offline until a Refit.";
  const holding = [...new Set(warningsOf(station, module, readingsOf(station), occupied(module)).filter((w) => counts(w, occupied(module))).map((w) => w.condition))]
    .filter((c): c is Exclude<Condition, "power"> => c !== "power")
    .map((c) => RECOVERS_ONCE[c]);
  if (holding.length === 0) return "Crew moved out. It's recovering now.";
  const list = holding.length === 1 ? holding[0] : `${holding.slice(0, -1).join(", ")} and ${holding[holding.length - 1]}`;
  return `Crew moved out. Recovers once ${list}.`;
}
