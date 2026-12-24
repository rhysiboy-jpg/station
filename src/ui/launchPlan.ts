// The launch plan (#125, #126): what the player is putting together in the
// Launches window, kept while the window is closed or another is open, until
// it's ordered or cleared. It is view state, never saved. This module works
// out everything the planner shows from the plan and the station: its
// sections (crew, a module, equipment by role, supplies), the vehicle it flies
// on (the cheapest that fits, or the player's choice) and why, and why it
// can't be ordered yet. Pure: no DOM, tested directly.
import {
  applyCommand,
  cheapestVehicle,
  EQUIPMENT_COSTS,
  equipmentUnlocked,
  EQUIPMENT_TYPES,
  launchQuote,
  vehiclePrice,
  vehiclePriceReasons,
  escalationGrounds,
  escalationWords,
  blocsRun,
  makerName,
  LAUNCH_VEHICLES,
  manifestMass,
  MODULE_COSTS,
  MODULE_TYPES,
  moduleUnlocked,
  primaryRole,
  stationReadings,
  vehicleCannotCarry,
  type Command,
  type EquipmentRole,
  type EquipmentTypeId,
  type LaunchReport,
  type LaunchVehicleId,
  type Manifest,
  type ModuleTypeId,
  type Station,
  SUPPLY_COSTS,
  EXTINGUISHER,
  supplyOpen,
} from "../sim";
import { money } from "./contractCards";

export interface Plan {
  /** An ordered launch being changed, or null for a new one. */
  launchId: number | null;
  /** The vehicle the player chose; null flies the cheapest that fits. */
  vehicle: LaunchVehicleId | null;
  /** The launch window chosen; null is the soonest. */
  window: number | null;
  manifest: Manifest;
  /** What changed by itself at the last step, and why. */
  note?: string;
}

export type PlanItem = "crew" | "scientists" | "food" | "water" | "spares" | "extinguishers" | EquipmentTypeId;

export const SUPPLY_STEP = 10;
/** Most crew one launch can bring: the most seats any vehicle has. */
const MOST_CREW = Math.max(...Object.values(LAUNCH_VEHICLES).map((v) => v.seats));

/** The planner's group for each role a piece of equipment can mainly have (#107). */
const ROLE_GROUP: Record<EquipmentRole, string> = {
  "makes-power": "Power",
  "stores-power": "Power",
  "rejects-heat": "Cooling",
  "makes-air": "Life support",
  "recycles-water": "Life support",
  "makes-data": "Science",
  "sends-data": "Comms",
  // An antenna for the public (#202): with the comms.
  "answers-disinformation": "Comms",
  "stores-data": "Records",
  protects: "Protection",
  // Grow lights (#237) are built in, never ordered: listed only to name a group.
  "grows-food": "Life support",
  // The fabricator (#239) is built in too.
  "makes-spares": "Life support",
  // The Exercise kit (#254) keeps the crew going, like life support.
  "keeps-fit": "Life support",
};
const GROUP_ORDER = ["Power", "Cooling", "Life support", "Science", "Comms", "Records", "Protection"];

/**
 * Equipment by what it mainly does, in the order the planner lists it; empty
 * groups left out (#134). Every piece has a role (rule E1, tested), so every
 * piece is in a group: there is no "other".
 */
export const EQUIPMENT_GROUPS: { title: string; items: EquipmentTypeId[] }[] = GROUP_ORDER.map((title) => ({
  title,
  // Prototypes are won, never ordered (#148).
  items: (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((id) => {
    // ...and built-in pieces come only with their module (#237, E12).
    if ((EQUIPMENT_TYPES[id] as { prototype?: true }).prototype || (EQUIPMENT_TYPES[id] as { builtIn?: true }).builtIn) return false;
    const role = primaryRole(id);
    return role !== undefined && ROLE_GROUP[role] === title;
  }),
})).filter((g) => g.items.length > 0);

const lower = (vehicle: LaunchVehicleId) => LAUNCH_VEHICLES[vehicle].name.toLowerCase();

/** Why the cheapest vehicle that fits is that one: what on the plan needs it (#134). */
function whyPicked(vehicle: LaunchVehicleId, m: Manifest, station: Station): string {
  const name = LAUNCH_VEHICLES[vehicle].name;
  // A cheaper vehicle that could carry it, but the Escalation grounds (#223).
  const grounded = (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[]).find(
    (id) => escalationGrounds(station.campaign, id) && vehicleCannotCarry(id, m) === null && vehiclePrice(id, station.campaign, station) < vehiclePrice(vehicle, station.campaign, station),
  );
  if (grounded) return `${name}: the ${lower(grounded)} is grounded by the Escalation.`;
  if (m.crew) return `${name}: carries ${m.crew} crew.`;
  if (m.module) return `${name}: carries the ${MODULE_TYPES[m.module].name.toLowerCase()}.`;
  // The nearest cheaper vehicle that would have flown it but for its mass.
  const tooSmall = (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[])
    .filter((id) => LAUNCH_VEHICLES[id].price < LAUNCH_VEHICLES[vehicle].price && vehicleCannotCarry(id, m)?.reason === "too-heavy")
    .sort((a, b) => LAUNCH_VEHICLES[b].price - LAUNCH_VEHICLES[a].price)[0];
  if (tooSmall) return `${name}: ${Math.round(manifestMass(m)).toLocaleString("en")} kg is more than the ${lower(tooSmall)} carries.`;
  return `${name}: the cheapest that can carry it.`;
}

export const emptyPlan = (): Plan => ({ launchId: null, vehicle: null, window: null, manifest: { equipment: {}, food: 0, water: 0 } });

/** A plan to change a launch already ordered: as it was booked. */
export const planFor = (launch: LaunchReport): Plan => ({
  launchId: launch.id,
  vehicle: launch.vehicle,
  window: launch.window,
  manifest: structuredClone(launch.manifest),
});

/**
 * The plan as it stands now: changing a launch ends once that launch has
 * lifted off or is no longer ordered (#223), saying so.
 */
export function currentPlan(station: Station, plan: Plan): Plan {
  if (plan.launchId === null) return plan;
  const launch = station.campaign?.launches.find((l) => l.id === plan.launchId);
  if (launch && station.tick < launch.window) return plan;
  return { ...emptyPlan(), note: launch ? "That launch has lifted off: there's nothing left to change." : "That launch is no longer ordered: there's nothing left to change." };
}

/** A chosen vehicle that can't carry the new manifest goes back to the cheapest that fits, saying so. */
function keepingFit(plan: Plan, manifest: Manifest): Plan {
  const { note: _old, ...rest } = plan;
  if (plan.vehicle && vehicleCannotCarry(plan.vehicle, manifest)) {
    return { ...rest, vehicle: null, manifest, note: `Switched to the cheapest vehicle that fits: the ${lower(plan.vehicle)} can't carry that.` };
  }
  return { ...rest, manifest };
}

/** One more or one fewer of something: crew, supplies (in steps of 10 kg) or a piece of equipment. */
export function stepItem(plan: Plan, item: PlanItem, step: number): Plan {
  const m = structuredClone(plan.manifest);
  if (item === "crew") {
    const crew = Math.min(MOST_CREW, Math.max(0, (m.crew ?? 0) + step));
    if (crew > 0) m.crew = crew;
    else {
      delete m.crew;
      delete m.rotation;
    }
    // Scientists are some of the crew (#172).
    if (m.scientists !== undefined && m.scientists > crew) m.scientists = crew;
    if (!m.scientists) delete m.scientists;
  } else if (item === "scientists") {
    const scientists = Math.min(m.crew ?? 0, Math.max(0, (m.scientists ?? 0) + step));
    if (scientists > 0) m.scientists = scientists;
    else delete m.scientists;
  } else if (item === "food" || item === "water") m[item] = Math.max(0, m[item] + step * SUPPLY_STEP);
  else if (item === "spares") {
    const spares = Math.max(0, (m.spares ?? 0) + step * SUPPLY_STEP);
    if (spares > 0) m.spares = spares;
    else delete m.spares;
  } else if (item === "extinguishers") {
    // By the unit (#165).
    const extinguishers = Math.max(0, (m.extinguishers ?? 0) + step);
    if (extinguishers > 0) m.extinguishers = extinguishers;
    else delete m.extinguishers;
  }
  else m.equipment[item] = Math.max(0, (m.equipment[item] ?? 0) + step);
  return keepingFit(plan, m);
}

/** A module on the launch, or none: chosen directly, whatever vehicle it needs. */
export function setModule(plan: Plan, module: ModuleTypeId | null): Plan {
  const m = structuredClone(plan.manifest);
  if (module) m.module = module;
  else delete m.module;
  return keepingFit(plan, m);
}

/** A crew launch as a Crew rotation (#236): the new crew replace as many old crew, who go home. Only a launch with crew can be one. */
export function setRotation(plan: Plan, on: boolean): Plan {
  const m = structuredClone(plan.manifest);
  if (on && (m.crew ?? 0) > 0) m.rotation = true;
  else delete m.rotation;
  return { ...plan, manifest: m };
}

/** The player's choice of vehicle, or null for the cheapest that fits. A vehicle that can't carry the plan isn't chosen. */
export function chooseVehicle(plan: Plan, vehicle: LaunchVehicleId | null): Plan {
  const { note: _old, ...rest } = plan;
  if (vehicle && vehicleCannotCarry(vehicle, plan.manifest)) return plan;
  return { ...rest, vehicle };
}

export const chooseWindow = (plan: Plan, window: number): Plan => ({ ...plan, window });

export interface PlanRow {
  item: PlanItem;
  name: string;
  count: string;
  note: string;
}

export interface VehicleOption {
  id: LaunchVehicleId;
  label: string;
  /** Why it can't carry the plan; absent if it can. */
  cannot?: string;
  /** Grounded by the Escalation (#176). */
  grounded?: true;
}

export interface PlanView {
  title: string;
  crew: PlanRow;
  /** How many of the new crew are scientists (#172): from chapter 5, with crew on the launch. */
  scientists: PlanRow | null;
  module: { current: ModuleTypeId | null; options: { id: ModuleTypeId; label: string; unlocked: boolean }[] };
  equipment: { title: string; rows: PlanRow[] }[];
  supplies: PlanRow[];
  /** The vehicle it flies on, and why; null when nothing can carry it. */
  vehicle: LaunchVehicleId | null;
  vehicleWhy: string;
  /** Whether the vehicle is the player's choice rather than the cheapest. */
  chosen: boolean;
  vehicles: VehicleOption[];
  window: number;
  mass: number;
  massLimit: number | null;
  /** What it costs, less any launch credit. */
  price: number;
  /** Launch credit coming off it, won as a contract reward (#148). */
  credit: number;
  /** Already paid for the launch being changed. */
  paid: number;
  moneyAfter: number;
  /** Why it can't be ordered yet; empty when it can. */
  blockers: string[];
  /** What the Order button sends; null while it can't be ordered. */
  command: Command | null;
  orderLabel: string;
  note?: string;
}

/** Everything the planner shows for a plan, on this station now. */
export function planView(station: Station, plan: Plan): PlanView {
  const c = stationReadings(station).campaign;
  const m = plan.manifest;
  const windows = c?.windows ?? [];
  // A window that has passed while planning moves to the soonest one.
  const window = plan.window !== null && windows.includes(plan.window) ? plan.window : (windows[0] ?? 0);
  const pick = cheapestVehicle(m, station.campaign, station);
  const vehicle = plan.vehicle ?? (pick.ok ? pick.vehicle : null);
  const vehicleWhy =
    plan.vehicle !== null
      ? `${LAUNCH_VEHICLES[plan.vehicle].name}: as chosen.`
      : pick.ok
        ? whyPicked(pick.vehicle, m, station)
        : pick.reason === "empty-launch"
          ? "The cheapest vehicle that can carry it is picked once something is on it."
          : pick.message;
  const mass = manifestMass(m);
  const old = plan.launchId === null ? undefined : c?.launches.find((l) => l.id === plan.launchId);
  // Launch credit won as a reward comes off the vehicle, as booking takes it (#148).
  const { price, credit } = vehicle ? launchQuote(station.campaign, vehicle, m, old, station) : { price: 0, credit: 0 };
  const paid = old?.paid ?? 0;
  const command: Command | null = vehicle
    ? plan.launchId === null
      ? { type: "order-launch", vehicle, window, manifest: m }
      : { type: "change-launch", launchId: plan.launchId, vehicle, window, manifest: m }
    : null;
  // Booking checks everything; what it would say is why the order can't go.
  const tried = command ? applyCommand(station, command) : null;
  const blockers = !command ? [pick.ok ? "" : pick.message].filter(Boolean) : tried && !tried.ok ? [tried.message] : [];
  const row = (item: PlanItem, name: string, count: string, note: string): PlanRow => ({ item, name, count, note });
  return {
    title: plan.launchId === null ? "Plan a launch" : "Change a launch",
    crew: row("crew", "Crew", String(m.crew ?? 0), `up to ${MOST_CREW}, in a crew vehicle that stays as their escape vehicle`),
    scientists:
      station.campaign?.roles && m.crew
        ? row("scientists", "Scientists", String(m.scientists ?? 0), `of them; ${m.crew - (m.scientists ?? 0)} engineer${m.crew - (m.scientists ?? 0) === 1 ? "" : "s"}`)
        : null,
    module: {
      current: m.module ?? null,
      options: (Object.keys(MODULE_TYPES) as ModuleTypeId[])
        .filter((id) => MODULE_TYPES[id].orderable)
        .map((id) => {
          const unlocked = moduleUnlocked(station, id);
          return { id, unlocked, label: `${MODULE_TYPES[id].name}${unlocked ? ` · ${MODULE_COSTS[id].mass} kg · ${money(MODULE_COSTS[id].price)}` : " (not unlocked)"}` };
        }),
    },
    equipment: EQUIPMENT_GROUPS.map((g) => ({
      title: g.title,
      // Equipment that comes with a later chapter (E11), or that an unlock gates until developed (#202), is left out until then.
      rows: g.items.filter((id) => (((EQUIPMENT_TYPES[id] as { chapter?: number }).chapter ?? 1) <= (c?.chapter ?? 1) && equipmentUnlocked(station, id)) || (m.equipment[id] ?? 0) > 0).map((id) => row(id, EQUIPMENT_TYPES[id].name, String(m.equipment[id] ?? 0), `${EQUIPMENT_COSTS[id].mass} kg · ${money(EQUIPMENT_COSTS[id].price)}`)),
    })).filter((g) => g.rows.length > 0),
    supplies: [
      row("food", "Food", `${m.food} kg`, `±${SUPPLY_STEP} kg`),
      row("water", "Water", `${m.water} kg`, `±${SUPPLY_STEP} kg`),
      // Spare parts (#156) from chapter 3, when leaks begin.
      ...(supplyOpen(c?.chapter ?? 0, "spares") || (m.spares ?? 0) > 0 ? [row("spares", "Spare parts", `${m.spares ?? 0} kg`, `±${SUPPLY_STEP} kg · ${money(SUPPLY_STEP * SUPPLY_COSTS.spares.pricePerKg)}`)] : []),
      // Extinguishers (#165) from chapter 4, when fires begin.
      ...(supplyOpen(c?.chapter ?? 0, "extinguishers") || (m.extinguishers ?? 0) > 0 ? [row("extinguishers", "Extinguishers", String(m.extinguishers ?? 0), `${EXTINGUISHER.mass} kg · ${money(EXTINGUISHER.price)}`)] : []),
    ],
    vehicle,
    vehicleWhy,
    chosen: plan.vehicle !== null,
    vehicles: (Object.keys(LAUNCH_VEHICLES) as LaunchVehicleId[]).map((id) => {
      // Grounded by the Escalation (#176), or unable to carry it.
      const grounded = escalationGrounds(station.campaign, id);
      const cannot = grounded ? { message: escalationWords(station) } : vehicleCannotCarry(id, m);
      const v = LAUNCH_VEHICLES[id];
      // From chapter 5 (#173), who makes it.
      const maker = blocsRun(station.campaign) ? ` · ${makerName(id)}` : "";
      // What moves its price for now: a Favoured maker, the Escalation or the era (#312).
      const reasons = vehiclePriceReasons(id, station.campaign).map((r) => `${Math.round(Math.abs(r.change) * 100)}% ${r.change < 0 ? "off" : "more"}, ${r.why}`);
      const cost = `${money(vehiclePrice(id, station.campaign, station))}${reasons.length > 0 ? ` (${reasons.join("; ")})` : ""}`;
      return { id, label: `${v.name}${maker} · ${v.massLimit} kg · ${cost}`, ...(cannot ? { cannot: cannot.message } : {}), ...(grounded ? { grounded: true } : {}) };
    }),
    window,
    mass,
    massLimit: vehicle ? LAUNCH_VEHICLES[vehicle].massLimit : null,
    price,
    credit,
    paid,
    moneyAfter: (c?.money ?? 0) + paid - price,
    blockers,
    command: blockers.length === 0 ? command : null,
    orderLabel: plan.launchId === null ? (vehicle ? `Order for ${money(price)}` : "Order") : "Save changes",
    ...(plan.note ? { note: plan.note } : {}),
  };
}
