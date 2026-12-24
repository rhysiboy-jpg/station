// Launches: ordering parts and supplies for a launch window, paying up front,
// and their arrival in the cargo hold after transit. Campaign only.
import { moneyMoved } from "./money";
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
  DIFFICULTIES,
  ORBITS,
  SUPPLY_COSTS,
  type EquipmentType,
  type EquipmentTypeId,
  type LaunchVehicleId, EXTINGUISHER } from "./content";
import { bedsOf, crewOf, escapeSeatsOf, visitorsOf, type Station } from "./station";
import { equipmentUnlocked, moduleUnlocked } from "./unlocks";
import { grounded, standDownTicksLeft } from "./standDown";
import { eraLaunchPrice, eraNow, strikeHolds, strikeWords } from "./eras";
import { TICKS_PER_ORBIT } from "./time";
import { vehicleDiscount } from "./blocs";
import { escalationGrounds, escalationSurcharge, escalationWords } from "./escalation";
import type { CampaignState } from "./campaign";

/** What a launch carries. Supplies in kg. */
export interface Manifest {
  equipment: Partial<Record<EquipmentTypeId, number>>;
  food: number;
  water: number;
  /** Spare parts, kg (#156). */
  spares?: number;
  /** Extinguishers, by the unit (#165). */
  extinguishers?: number;
  /** One whole module, on a vehicle that can carry one. */
  module?: ModuleTypeId;
  /** New crew, on a crew vehicle: they keep it docked as their escape vehicle. */
  crew?: number;
  /** How many of the new crew are scientists (#172), from chapter 5; the rest are engineers. */
  scientists?: number;
  /**
   * A crew rotation: the new crew replace as many old crew, who go home in an
   * old escape vehicle after a handover, freeing its docking port.
   */
  rotation?: boolean;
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
  /** The tick it was booked; changing it keeps this. Absent in saves from before #135. */
  booked?: number;
  /** $M of launch credit spent on it (#148), given back if it's cancelled. */
  credit?: number;
  /** Set once it has been scrubbed and moved to the next window (#234): it's never scrubbed again. */
  scrubbed?: boolean;
}

export interface LaunchReport extends LaunchOrder {
  /** The tick it reaches the station. */
  arrives: number;
  /** kg on board. */
  mass: number;
  status: "ordered" | "in-flight";
  /**
   * How far along it is, 0 to 1: from booking to arrival (#121, #135). A launch
   * from an older save, with no booking time, counts from the window before its own.
   */
  progress: number;
}

/** What a launch's price and windows depend on: the station's difficulty (#244) and orbit type (#245). */
export type LaunchTerms = Pick<Station, "difficulty" | "orbit">;
const STANDARD_LEO: LaunchTerms = { difficulty: "standard", orbit: "LEO" };

/** Orbits between launch windows on this station's difficulty (#244) and orbit type (#245). */
export const launchWindowOrbits = (station: LaunchTerms): number => DIFFICULTIES[station.difficulty].launchWindowOrbits * ORBITS[station.orbit].launchWindows;

const TRANSIT_TICKS = LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;

/** The next `count` launch windows strictly after `tick`, `orbits` apart. */
export function launchWindowsAfter(tick: number, count: number, orbits: number = LAUNCH_WINDOW_ORBITS): number[] {
  const every = orbits * TICKS_PER_ORBIT;
  const first = Math.floor(tick / every) + 1;
  return Array.from({ length: count }, (_, i) => (first + i) * every);
}


const equipmentOf = (m: Manifest) => Object.entries(m.equipment) as [EquipmentTypeId, number][];

export function manifestMass(m: Manifest): number {
  return (
    equipmentOf(m).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].mass * n, 0) + m.food + m.water + (m.spares ?? 0) + (m.extinguishers ?? 0) * EXTINGUISHER.mass + (m.module ? MODULE_COSTS[m.module].mass : 0)
  );
}

/**
 * A vehicle's price for this campaign (#173): its maker's discount off when that bloc is Favoured, and scaled by
 * the difficulty (#244) and the orbit type (#245).
 */
export function vehiclePrice(vehicle: LaunchVehicleId, c?: CampaignState | null, on: LaunchTerms = STANDARD_LEO): number {
  return (
    LAUNCH_VEHICLES[vehicle].price * DIFFICULTIES[on.difficulty].launchPrice * ORBITS[on.orbit].launchPrice * eraLaunchPrice(c) * (1 - vehicleDiscount(c, vehicle)) * (1 + escalationSurcharge(c, vehicle))
  );
}

/** Something that moves a vehicle's price for now, and by how much: 0.25 is 25% more, -0.2 is 20% off. */
export interface PriceReason {
  why: string;
  change: number;
}

/**
 * Why a vehicle costs other than usual in this game (#312): its maker Favoured, the Escalation, or the era.
 * The difficulty and the orbit type aren't reasons: they set what's usual, all game long.
 */
export function vehiclePriceReasons(vehicle: LaunchVehicleId, c?: CampaignState | null): PriceReason[] {
  return [
    { why: "Favoured", change: -vehicleDiscount(c, vehicle) },
    { why: "Escalation", change: escalationSurcharge(c, vehicle) },
    { why: eraNow(c)?.name ?? "", change: eraLaunchPrice(c) - 1 },
  ].filter((r) => r.change !== 0);
}

/** What a launch costs: the vehicle and everything on it, in $M. */

export function launchPrice(vehicle: LaunchVehicleId, m: Manifest, c?: CampaignState | null, on: LaunchTerms = STANDARD_LEO): number {
  return (
    vehiclePrice(vehicle, c, on) +
    equipmentOf(m).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].price * n, 0) +
    m.food * SUPPLY_COSTS.food.pricePerKg +
    m.water * SUPPLY_COSTS.water.pricePerKg +
    (m.spares ?? 0) * SUPPLY_COSTS.spares.pricePerKg +
    (m.extinguishers ?? 0) * EXTINGUISHER.price +
    (m.module ? MODULE_COSTS[m.module].price : 0)
  );
}

/** The tick a launch flying in `window` arrives at the station (#229). */
export const arrivalTick = (window: number): number => window + TRANSIT_TICKS;

/**
 * What a launch would cost now (#229): its price less any launch credit won as a reward (#148), which comes off
 * the vehicle; changing a booked launch gives back the credit it used first.
 */
export function launchQuote(
  c: CampaignState | null | undefined,
  vehicle: LaunchVehicleId,
  manifest: Manifest,
  old?: LaunchOrder,
  on: LaunchTerms = STANDARD_LEO,
): { price: number; credit: number } {
  const credit = Math.min((c?.launchCredit ?? 0) + (old?.credit ?? 0), vehiclePrice(vehicle, c, on));
  return { price: launchPrice(vehicle, manifest, c, on) - credit, credit };
}

/** How far `now` is from `start` to `end`, 0 to 1. */
const progressBetween = (start: number, end: number, now: number): number => (end <= start ? 1 : Math.min(1, Math.max(0, (now - start) / (end - start))));

export function launchReport(station: Station, order: LaunchOrder): LaunchReport {
  return {
    ...order,
    arrives: arrivalTick(order.window),
    mass: manifestMass(order.manifest),
    status: station.tick < order.window ? "ordered" : "in-flight",
    progress: progressBetween(order.booked ?? order.window - launchWindowOrbits(station) * TICKS_PER_ORBIT, order.window + TRANSIT_TICKS, station.tick),
  };
}

export type LaunchRejection = "sandbox" | "not-unlocked" | "no-module-room" | "no-seats" | "no-room-for-crew" | "campaign-over" | "too-heavy" | "in-debt" | "no-money" | "no-window" | "empty-launch" | "launched" | "no-such-launch" | "bad-manifest" | "nothing-fits" | "stand-down" | "escalation" | "supply-strike";

type Result = { ok: true; station: Station } | { ok: false; reason: LaunchRejection; message: string };

const refuse = (reason: LaunchRejection, message: string): Result => ({ ok: false, reason, message });

/**
 * Why this vehicle can't carry a manifest, or null if it can: a module needs a
 * module carrier, crew need seats, a crewed vehicle flies with crew, and the
 * mass must fit. Shared by booking and the vehicle pick (#126).
 */
export function vehicleCannotCarry(vehicle: LaunchVehicleId, manifest: Manifest): { reason: LaunchRejection; message: string } | null {
  const type = LAUNCH_VEHICLES[vehicle];
  const name = type.name.toLowerCase();
  if (manifest.module && !type.carriesModule) return { reason: "no-module-room", message: `A ${name} can't carry a module. Choose a vehicle that can.` };
  if (manifest.crew && manifest.crew > type.seats) {
    return { reason: "no-seats", message: type.seats === 0 ? `A ${name} carries no crew.` : `A ${name} seats ${type.seats}.` };
  }
  if (type.seats > 0 && !manifest.crew) return { reason: "bad-manifest", message: `A ${name} flies with crew aboard.` };
  const mass = manifestMass(manifest);
  if (mass > type.massLimit) return { reason: "too-heavy", message: `That's ${Math.round(mass)} kg: a ${name} carries ${type.massLimit} kg at most.` };
  return null;
}

/** The vehicle a plan flies on: the cheapest that can carry it, or why none can. */
export type VehiclePick = { ok: true; vehicle: LaunchVehicleId } | { ok: false; reason: "empty-launch" | "nothing-fits"; message: string };

/**
 * The cheapest vehicle that can carry a manifest (#126), at the price this
 * campaign pays and never one the Escalation grounds (#223); a manifest
 * nothing can carry is refused with a reason.
 */
export function cheapestVehicle(manifest: Manifest, c?: CampaignState | null, on: LaunchTerms = STANDARD_LEO): VehiclePick {
  if (manifestMass(manifest) === 0 && !manifest.crew) return { ok: false, reason: "empty-launch", message: "Put something on the launch first." };
  const ids = (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[]).filter((id) => !escalationGrounds(c, id)).sort((a, b) => vehiclePrice(a, c, on) - vehiclePrice(b, c, on));
  const fits = ids.find((id) => vehicleCannotCarry(id, manifest) === null);
  if (fits) return { ok: true, vehicle: fits };
  // Only a grounded vehicle could carry it.
  const grounded = (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[]).find((id) => escalationGrounds(c, id) && vehicleCannotCarry(id, manifest) === null);
  if (grounded) return { ok: false, reason: "nothing-fits", message: `Only the ${LAUNCH_VEHICLES[grounded].name.toLowerCase()} can carry that, and the Escalation grounds it.` };
  // Nothing fits: either nothing carries this kind of load, or it's too heavy for all that do.
  const kind = ids.filter((id) => {
    const why = vehicleCannotCarry(id, manifest);
    return why === null || why.reason === "too-heavy";
  });
  if (kind.length === 0) return { ok: false, reason: "nothing-fits", message: "Crew and a module can't fly on one launch: book them as two." };
  const most = Math.max(...kind.map((id) => LAUNCH_VEHICLES[id].massLimit));
  return { ok: false, reason: "nothing-fits", message: `That's ${Math.round(manifestMass(manifest))} kg: no vehicle that can fly it carries more than ${most} kg. Split it into two launches.` };
}

/** A clean copy of a manifest, or why it can't fly. */
function checkManifest(m: Manifest): Manifest | string {
  const equipment: Manifest["equipment"] = {};
  for (const [id, n] of Object.entries(m.equipment)) {
    if (!(id in EQUIPMENT_TYPES)) return "That launch lists equipment the game doesn't know.";
    // Prototypes are won, never bought (#148).
    if ((EQUIPMENT_TYPES[id as EquipmentTypeId] as EquipmentType).prototype && m.equipment[id as EquipmentTypeId]) return `The ${EQUIPMENT_TYPES[id as EquipmentTypeId].name.toLowerCase()} is a prototype: it can't be ordered.`;
    // ...and built-in pieces come only with their module (#237, E12).
    if ((EQUIPMENT_TYPES[id as EquipmentTypeId] as EquipmentType).builtIn && m.equipment[id as EquipmentTypeId]) return `The ${EQUIPMENT_TYPES[id as EquipmentTypeId].name.toLowerCase()} come built into their module: they can't be ordered.`;
    if (n === undefined || n === 0) continue;
    if (!Number.isInteger(n) || n < 0) return "Equipment comes in whole pieces.";
    equipment[id as EquipmentTypeId] = n;
  }
  const spares = m.spares ?? 0;
  if (!Number.isFinite(m.food) || !Number.isFinite(m.water) || !Number.isFinite(spares) || m.food < 0 || m.water < 0 || spares < 0) return "Supplies come in kg, zero or more.";
  const extinguishers = m.extinguishers ?? 0;
  if (!Number.isInteger(extinguishers) || extinguishers < 0) return "Extinguishers come whole, zero or more.";
  if (m.module !== undefined && !(m.module in MODULE_TYPES)) return "That launch lists a module the game doesn't know.";
  if (m.crew !== undefined && (!Number.isInteger(m.crew) || m.crew < 1)) return "A crew launch carries at least one crew member.";
  if (m.rotation && !m.crew) return "A crew rotation brings new crew to replace the old.";
  if (m.scientists !== undefined && (!Number.isInteger(m.scientists) || m.scientists < 0 || m.scientists > (m.crew ?? 0))) return "A launch's scientists are some of its crew.";
  return {
    equipment,
    food: m.food,
    water: m.water,
    ...(spares > 0 ? { spares } : {}),
    ...(extinguishers > 0 ? { extinguishers } : {}),
    ...(m.module ? { module: m.module } : {}),
    ...(m.crew ? { crew: m.crew } : {}),
    ...(m.scientists ? { scientists: m.scientists } : {}),
    ...(m.rotation ? { rotation: true } : {}),
  };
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
  if (manifestMass(manifest) === 0 && !manifest.crew) return refuse("empty-launch", "Put something on the launch first.");
  const type = LAUNCH_VEHICLES[vehicle];
  // Equipment that comes with a later chapter, such as shielding (E11).
  const early = (Object.keys(manifest.equipment) as EquipmentTypeId[]).find((id) => ((EQUIPMENT_TYPES[id] as EquipmentType).chapter ?? 1) > c.chapter);
  if (early) return refuse("bad-manifest", `${EQUIPMENT_TYPES[early].name} comes with chapter ${(EQUIPMENT_TYPES[early] as EquipmentType).chapter}.`);
  // Equipment an unlock gates, until it's developed (#202).
  const gated = (Object.keys(manifest.equipment) as EquipmentTypeId[]).find((id) => (manifest.equipment[id] ?? 0) > 0 && !equipmentUnlocked(station, id));
  if (gated) return refuse("not-unlocked", `The ${EQUIPMENT_TYPES[gated].name.toLowerCase()} isn't unlocked yet. Develop it first.`);
  if (manifest.module && !MODULE_TYPES[manifest.module].orderable) {
    return refuse("bad-manifest", `The ${MODULE_TYPES[manifest.module].name.toLowerCase()} can't be ordered.`);
  }
  if (manifest.module && !moduleUnlocked(station, manifest.module)) {
    return refuse("not-unlocked", `The ${MODULE_TYPES[manifest.module].name.toLowerCase()} isn't unlocked yet. Develop it first.`);
  }
  const cannot = vehicleCannotCarry(vehicle, manifest);
  if (cannot) return refuse(cannot.reason, cannot.message);
  if (manifest.crew) {
    // Crew aboard and on the way, against beds and the seats of every escape vehicle there will be.
    // A rotation brings as many as go home, and one old escape vehicle leaves with them.
    const others = c.launches.filter((l) => l.id !== replacing);
    const rotations = [
      ...others.filter((l) => l.manifest.rotation).map((l) => l.manifest.crew ?? 0),
      ...c.arrivals.filter((a) => a.rotation).map((a) => a.crew ?? 0),
      ...c.decisions.filter((d) => d.rotation).map((d) => d.rotation?.crew ?? 0),
      ...(manifest.rotation ? [manifest.crew] : []),
    ];
    const leaving = rotations.reduce((sum, n) => sum + n, 0);
    const vehiclesLeaving = rotations.length * MODULE_TYPES["crew-vehicle"].seats;
    if (manifest.rotation && leaving > crewOf(station.modules)) {
      return refuse("no-room-for-crew", `A rotation replaces old crew: there ${crewOf(station.modules) === 1 ? "is" : "are"} only ${crewOf(station.modules)} aboard to go home.`);
    }
    // Crew won as a reward join the next crew launch (#148).
    // They never ride on a rotation (#218), so it isn't held up by them.
    const coming = others.reduce((sum, l) => sum + (l.manifest.crew ?? 0), 0) + c.arrivals.reduce((sum, a) => sum + (a.crew ?? 0), 0) + (manifest.rotation ? 0 : c.crewJoining);
    const seatsComing =
      others.reduce((sum, l) => sum + (l.manifest.crew ? LAUNCH_VEHICLES[l.vehicle].seats : 0), 0) +
      c.arrivals.reduce((sum, a) => sum + MODULE_TYPES[a.module].seats, 0);
    const crew = crewOf(station.modules) + coming + manifest.crew - leaving;
    const seats = escapeSeatsOf(station.modules) + seatsComing + type.seats - vehiclesLeaving;
    // Visitors sleep in beds too (#147).
    const beds = bedsOf(station.modules) - visitorsOf(station.modules);
    if (crew > Math.min(beds, seats)) {
      return refuse(
        "no-room-for-crew",
        `That would make ${crew} crew, but the station has ${beds} beds and there would be ${seats} escape seats. Build a habitat first.`,
      );
    }
  }
  // Every launch is grounded through the Launch stand-down (#168).
  if (grounded(station)) {
    const left = standDownTicksLeft(station) ?? 0;
    return refuse("stand-down", `Launches are grounded while a launch failure is investigated: about ${Math.max(1, Math.ceil(left / TICKS_PER_ORBIT))} more orbits. What's in flight still arrives.`);
  }
  // A bloc's vehicles are grounded through the Escalation (#176).
  if (escalationGrounds(station.campaign, vehicle)) return refuse("escalation", escalationWords(station));
  // No cargo launch flies through a supply strike (#253).
  if (!manifest.crew && strikeHolds(c, window)) return refuse("supply-strike", strikeWords(c));
  if (!launchWindowsAfter(station.tick, LAUNCH_WINDOWS_AHEAD, launchWindowOrbits(station)).includes(window)) {
    return refuse("no-window", `Launches fly in the next ${LAUNCH_WINDOWS_AHEAD} launch windows, every ${launchWindowOrbits(station)} orbits.`);
  }
  // No launch lifts off while the station turns to a new attitude (#157).
  if (c.manoeuvreUntil !== undefined && window < c.manoeuvreUntil) {
    return refuse("no-window", "The station is turning then: pick a later launch window.");
  }
  const old = replacing === undefined ? undefined : c.launches.find((l) => l.id === replacing);
  if (replacing !== undefined) {
    if (!old) return refuse("no-such-launch", "There's no such launch.");
    if (station.tick >= old.window) return refuse("launched", "That launch has already lifted off.");
  }
  if (c.money < 0) return refuse("in-debt", "You're in debt: nothing can be bought until money is back above zero.");
  const creditHeld = c.launchCredit + (old?.credit ?? 0);
  const { price, credit } = launchQuote(c, vehicle, manifest, old, station);
  const available = c.money + (old?.paid ?? 0);
  if (price > available) return refuse("no-money", `That costs $${price.toFixed(1)}M, and you have $${available.toFixed(1)}M.`);

  const order: LaunchOrder = {
    id: old?.id ?? c.nextLaunchId,
    vehicle,
    window,
    manifest,
    paid: price,
    booked: old ? (old.booked ?? station.tick) : station.tick,
    ...(credit > 0 ? { credit } : {}),
    ...(old?.scrubbed ? { scrubbed: true } : {}),
  };
  const launches = old ? c.launches.map((l) => (l.id === old.id ? order : l)) : [...c.launches, order];
  return {
    ok: true,
    station: {
      ...station,
      campaign: {
        ...moneyMoved(c, { source: "launches", amount: (old?.paid ?? 0) - price, title: LAUNCH_VEHICLES[vehicle].name }),
        launches,
        nextLaunchId: old ? c.nextLaunchId : c.nextLaunchId + 1,
        launchCredit: creditHeld - credit,
      },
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
    station: {
      ...station,
      campaign: {
        ...moneyMoved(c, { source: "launches", amount: order.paid, title: `${LAUNCH_VEHICLES[order.vehicle].name}, cancelled` }),
        launches: c.launches.filter((l) => l.id !== launchId),
        launchCredit: c.launchCredit + (order.credit ?? 0),
      },
    },
  };
}

/** Launches reaching the station on this tick. */
export const arrivingAt = (launches: LaunchOrder[], tick: number) => launches.filter((l) => arrivalTick(l.window) === tick);
