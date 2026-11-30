// Launches: ordering parts and supplies for a launch window, paying up front,
// and their arrival in the cargo hold after transit. Campaign only.
import {
  EQUIPMENT_COSTS,
  EQUIPMENT_TYPES,
  MODULE_COSTS,
  MODULE_TYPES,
  type ModuleTypeId,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  LAUNCH_WINDOWS_AHEAD,
  SUPPLY_COSTS,
  type EquipmentTypeId,
  type LaunchVehicleId,
} from "./content";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** What a launch carries. Supplies in kg. */
export interface Manifest {
  equipment: Partial<Record<EquipmentTypeId, number>>;
  food: number;
  water: number;
  /** One whole module, on a vehicle that can carry one. */
  module?: ModuleTypeId;
}

/** A launch the player has ordered and paid for. */
export interface LaunchOrder {
  id: number;
  vehicle: LaunchVehicleId;
  /** The tick its window opens and it lifts off. */
  window: number;
  manifest: Manifest;
  /** What was paid, in $M: refunded in full if it's cancelled before its window. */
  paid: number;
}

export interface LaunchReport extends LaunchOrder {
  /** The tick it reaches the station. */
  arrives: number;
  /** kg on board. */
  mass: number;
  status: "ordered" | "in-flight";
}

const WINDOW_TICKS = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const TRANSIT_TICKS = LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;

/** The next `count` launch windows strictly after `tick`. */
export function launchWindowsAfter(tick: number, count: number): number[] {
  const first = Math.floor(tick / WINDOW_TICKS) + 1;
  return Array.from({ length: count }, (_, i) => (first + i) * WINDOW_TICKS);
}

const equipmentOf = (m: Manifest) => Object.entries(m.equipment) as [EquipmentTypeId, number][];

export function manifestMass(m: Manifest): number {
  return (
    equipmentOf(m).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].mass * n, 0) + m.food + m.water + (m.module ? MODULE_COSTS[m.module].mass : 0)
  );
}

/** What a launch costs: the vehicle and everything on it, in $M. */
export function launchPrice(vehicle: LaunchVehicleId, m: Manifest): number {
  return (
    LAUNCH_VEHICLES[vehicle].price +
    equipmentOf(m).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].price * n, 0) +
    m.food * SUPPLY_COSTS.food.pricePerKg +
    m.water * SUPPLY_COSTS.water.pricePerKg +
    (m.module ? MODULE_COSTS[m.module].price : 0)
  );
}

export function launchReport(station: Station, order: LaunchOrder): LaunchReport {
  return {
    ...order,
    arrives: order.window + TRANSIT_TICKS,
    mass: manifestMass(order.manifest),
    status: station.tick < order.window ? "ordered" : "in-flight",
  };
}

export type LaunchRejection = "sandbox" | "no-module-room" | "too-heavy" | "in-debt" | "no-money" | "no-window" | "empty-launch" | "launched" | "no-such-launch" | "bad-manifest";

type Result = { ok: true; station: Station } | { ok: false; reason: LaunchRejection; message: string };

const refuse = (reason: LaunchRejection, message: string): Result => ({ ok: false, reason, message });

/** A clean copy of a manifest, or why it can't fly. */
function checkManifest(m: Manifest): Manifest | string {
  const equipment: Manifest["equipment"] = {};
  for (const [id, n] of Object.entries(m.equipment)) {
    if (!(id in EQUIPMENT_TYPES)) return "That launch lists equipment the game doesn't know.";
    if (n === undefined || n === 0) continue;
    if (!Number.isInteger(n) || n < 0) return "Equipment comes in whole pieces.";
    equipment[id as EquipmentTypeId] = n;
  }
  if (!Number.isFinite(m.food) || !Number.isFinite(m.water) || m.food < 0 || m.water < 0) return "Supplies come in kg, zero or more.";
  if (m.module !== undefined && !(m.module in MODULE_TYPES)) return "That launch lists a module the game doesn't know.";
  return { equipment, food: m.food, water: m.water, ...(m.module ? { module: m.module } : {}) };
}

/**
 * Books a launch, replacing `replacing` if given (a change: its price is
 * refunded first, so only the difference is paid).
 */
export function bookLaunch(
  station: Station,
  vehicle: LaunchVehicleId,
  window: number,
  requested: Manifest,
  replacing?: number,
): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Launches are part of the campaign.");
  if (!(vehicle in LAUNCH_VEHICLES)) return refuse("bad-manifest", "That isn't a launch vehicle the game knows.");
  const manifest = checkManifest(requested);
  if (typeof manifest === "string") return refuse("bad-manifest", manifest);
  if (manifestMass(manifest) === 0) return refuse("empty-launch", "Put something on the launch first.");
  const type = LAUNCH_VEHICLES[vehicle];
  if (manifest.module && !type.carriesModule) {
    return refuse("no-module-room", `A ${type.name.toLowerCase()} can't carry a module. Choose a vehicle that can.`);
  }
  const mass = manifestMass(manifest);
  if (mass > type.massLimit) {
    return refuse("too-heavy", `That's ${Math.round(mass)} kg: a ${type.name.toLowerCase()} carries ${type.massLimit} kg at most.`);
  }
  if (!launchWindowsAfter(station.tick, LAUNCH_WINDOWS_AHEAD).includes(window)) {
    return refuse("no-window", `Launches fly in the next ${LAUNCH_WINDOWS_AHEAD} launch windows, every ${LAUNCH_WINDOW_ORBITS} orbits.`);
  }
  const old = replacing === undefined ? undefined : c.launches.find((l) => l.id === replacing);
  if (replacing !== undefined) {
    if (!old) return refuse("no-such-launch", "There's no such launch.");
    if (station.tick >= old.window) return refuse("launched", "That launch has already lifted off.");
  }
  if (c.money < 0) return refuse("in-debt", "You're in debt: nothing can be bought until money is back above zero.");
  const price = launchPrice(vehicle, manifest);
  const available = c.money + (old?.paid ?? 0);
  if (price > available) return refuse("no-money", `That costs $${price.toFixed(1)}M, and you have $${available.toFixed(1)}M.`);

  const order: LaunchOrder = { id: old?.id ?? c.nextLaunchId, vehicle, window, manifest, paid: price };
  const launches = old ? c.launches.map((l) => (l.id === old.id ? order : l)) : [...c.launches, order];
  return {
    ok: true,
    station: {
      ...station,
      campaign: { ...c, money: available - price, launches, nextLaunchId: old ? c.nextLaunchId : c.nextLaunchId + 1 },
    },
  };
}

export function cancelLaunch(station: Station, launchId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Launches are part of the campaign.");
  const order = c.launches.find((l) => l.id === launchId);
  if (!order) return refuse("no-such-launch", "There's no such launch.");
  if (station.tick >= order.window) return refuse("launched", "That launch has already lifted off.");
  return {
    ok: true,
    station: { ...station, campaign: { ...c, money: c.money + order.paid, launches: c.launches.filter((l) => l.id !== launchId) } },
  };
}

/** Launches reaching the station on this tick. */
export const arrivingAt = (launches: LaunchOrder[], tick: number) => launches.filter((l) => l.window + TRANSIT_TICKS === tick);
