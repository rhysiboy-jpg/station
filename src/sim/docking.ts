// Docking (campaign): what arrives on a launch waits in the dock queue until
// the player picks a free port: a module at a module port, a spacecraft (cargo
// ship, crew capsule) at a docking port. It then flies itself in over about a
// quarter orbit, joining nothing until it's done. A module with equipment
// slots then needs a hook-up spacewalk before anything but air passes.
//
// Cargo travels with what docks. When it has docked, its food and water go to
// the hold; so does a module's or crew capsule's equipment. A cargo ship's
// equipment waits for crew to unload it (a job), and then the ship leaves,
// freeing its docking port.
import { CARGO_SHIP, DOCKING_TICKS, EQUIPMENT_COSTS, MODULE_TYPES, isSpacecraft, type EquipmentTypeId, type ModuleTypeId, type Side } from "./content";
import { facingCell, opposite, portsOf, type GridCell, type Rotation } from "./geometry";
import { withHookUp, withUnload } from "./jobs";
import { checkPlacement, connectionsOf, type PlacementCheck } from "./placement";
import { newModule, type ModuleId, type Station } from "./station";

/** Supplies and equipment travelling on a launch. Supplies are in kg. */
export interface Cargo {
  food: number;
  water: number;
  equipment: Partial<Record<EquipmentTypeId, number>>;
}

/** Something that has arrived and is waiting for a port. */
export interface Arrival {
  id: number;
  module: ModuleTypeId;
  /** Crew aboard, for a crew capsule: they come aboard with it. */
  crew?: number;
  /** What it carries. */
  cargo?: Cargo;
}

/** Cargo still aboard something docking or docked: a cargo ship until it's unloaded and leaves. */
export interface Delivery {
  moduleId: ModuleId;
  cargo: Cargo;
  /** The tick an unloaded cargo ship leaves. */
  leavesAt?: number;
}

export const equipmentCount = (equipment: Cargo["equipment"]) => Object.values(equipment).reduce((sum: number, n) => sum + (n ?? 0), 0);

export const equipmentMass = (equipment: Cargo["equipment"]) =>
  (Object.entries(equipment) as [EquipmentTypeId, number][]).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id].mass * n, 0);

/** Ticks of crew work to unload a cargo ship's equipment. */
export const unloadTicks = (equipment: Cargo["equipment"]) =>
  Math.max(CARGO_SHIP.minUnloadTicks, Math.round(equipmentMass(equipment) * CARGO_SHIP.unloadTicksPerKg));

export type DockRejection = "sandbox" | "no-such-arrival" | "docking-busy" | Extract<PlacementCheck, { ok: false }>["reason"];
type Result = { ok: true; station: Station } | { ok: false; reason: DockRejection; message: string };

export function dockModule(station: Station, arrivalId: number, position: GridCell, rotation: Rotation): Result {
  const c = station.campaign;
  if (!c) return { ok: false, reason: "sandbox", message: "Docking is part of the campaign." };
  const arrival = c.arrivals.find((a) => a.id === arrivalId);
  if (!arrival) return { ok: false, reason: "no-such-arrival", message: "There's no such module waiting to dock." };
  if (station.modules.some((m) => m.attachment?.stage === "docking")) {
    return { ok: false, reason: "docking-busy", message: "Another module is docking. Wait for it to finish." };
  }
  const placement = { type: arrival.module, position, rotation };
  const check = checkPlacement(station, placement);
  if (!check.ok) return check;
  const module = {
    ...newModule(station.nextModuleId, placement),
    crew: arrival.crew ?? 0,
    attachment: { stage: "docking" as const, until: station.tick + DOCKING_TICKS },
  };
  return {
    ok: true,
    station: {
      ...station,
      modules: [...station.modules, module],
      nextModuleId: station.nextModuleId + 1,
      campaign: {
        ...c,
        arrivals: c.arrivals.filter((a) => a !== arrival),
        deliveries: arrival.cargo ? [...c.deliveries, { moduleId: module.id, cargo: arrival.cargo }] : c.deliveries,
      },
    },
  };
}

/** A free docking port a waiting spacecraft could dock at, and where it would sit. */
export interface DockingSpot {
  /** The module the docking port is on, and the side. */
  moduleId: ModuleId;
  side: Side;
  /** Where the spacecraft goes. */
  position: GridCell;
  rotation: Rotation;
}

const SIDES: Side[] = ["north", "east", "south", "west"];

/** The free docking ports a waiting spacecraft could dock at now, in module order. Empty for a module, or if none is free. */
export function dockingSpots(station: Station, arrivalId: number): DockingSpot[] {
  const arrival = station.campaign?.arrivals.find((a) => a.id === arrivalId);
  if (!arrival || !isSpacecraft(arrival.module)) return [];
  const own = MODULE_TYPES[arrival.module].ports[0];
  if (!own) return [];
  const joined = new Set(connectionsOf(station).flatMap(({ a, b }) => [a, b].map((e) => `${e.port.x},${e.port.y},${e.port.side}`)));
  const spots: DockingSpot[] = [];
  for (const m of station.modules) {
    for (const port of portsOf(m)) {
      if (port.kind !== "docking" || joined.has(`${port.x},${port.y},${port.side}`)) continue;
      // Turn the spacecraft so its own port faces this one.
      const turns = (SIDES.indexOf(opposite(port.side)) - SIDES.indexOf(own.side) + 4) % 4;
      const spot = { moduleId: m.id, side: port.side, position: facingCell(port), rotation: (turns * 90) as Rotation };
      if (checkPlacement(station, { type: arrival.module, position: spot.position, rotation: spot.rotation }).ok) spots.push(spot);
    }
  }
  return spots;
}

const addTo = (hold: Cargo, cargo: Partial<Cargo>): Cargo => {
  const equipment = { ...hold.equipment };
  for (const [id, n] of Object.entries(cargo.equipment ?? {}) as [EquipmentTypeId, number][]) equipment[id] = (equipment[id] ?? 0) + n;
  return { food: hold.food + (cargo.food ?? 0), water: hold.water + (cargo.water ?? 0), equipment };
};

/**
 * What has finished docking this tick. Modules with slots wait for a hook-up
 * spacewalk (queued now); the rest are joined at once. What they carry goes to
 * the hold, except a cargo ship's equipment, which waits for its unload job.
 * Returns the station, news for each, and the kg of water delivered.
 */
export function finishDocking(station: Station): { station: Station; news: string[]; water: number } {
  const news: string[] = [];
  let next = station;
  let water = 0;
  for (const m of station.modules) {
    if (m.attachment?.stage !== "docking" || m.attachment.until > station.tick) continue;
    const type = MODULE_TYPES[m.type];
    const needsHookUp = type.slots > 0;
    next = {
      ...next,
      modules: next.modules.map((x) => {
        if (x.id !== m.id) return x;
        if (needsHookUp) return { ...x, attachment: { stage: "hook-up" as const } };
        const { attachment: _done, ...joined } = x;
        return joined;
      }),
    };
    if (needsHookUp) next = withHookUp(next, m.id);

    const c = next.campaign;
    const delivery = c?.deliveries.find((d) => d.moduleId === m.id);
    if (c && m.type === "cargo-ship") {
      const cargo = delivery?.cargo ?? { food: 0, water: 0, equipment: {} };
      const unload = equipmentMass(cargo.equipment) > 0;
      water += cargo.water;
      const rest: Delivery = { moduleId: m.id, cargo: { food: 0, water: 0, equipment: cargo.equipment }, ...(unload ? {} : { leavesAt: station.tick + CARGO_SHIP.leaveTicks }) };
      next = {
        ...next,
        campaign: { ...c, cargo: addTo(c.cargo, { food: cargo.food, water: cargo.water }), deliveries: [...c.deliveries.filter((d) => d !== delivery), rest] },
      };
      if (unload) next = withUnload(next, m.id, unloadTicks(cargo.equipment));
      news.push(
        unload
          ? "The cargo ship has docked: its food and water are in the hold, and its equipment is waiting to be unloaded."
          : "The cargo ship has docked: its food and water are in the hold. It will leave shortly.",
      );
      continue;
    }
    if (c && delivery) {
      water += delivery.cargo.water;
      next = { ...next, campaign: { ...c, cargo: addTo(c.cargo, delivery.cargo), deliveries: c.deliveries.filter((d) => d !== delivery) } };
    }
    news.push(
      needsHookUp
        ? `The ${type.name.toLowerCase()} has docked. A hook-up spacewalk will connect its power, cooling, water and data.`
        : `The ${type.name.toLowerCase()} has docked and is connected.`,
    );
  }
  return { station: next, news, water };
}

/** Unloaded cargo ships whose time has come leave, freeing their docking ports. One with crew aboard waits for them to get out. */
export function departShips(station: Station): { station: Station; news: string[] } {
  const c = station.campaign;
  if (!c) return { station, news: [] };
  const leaving = c.deliveries.filter(
    (d) => d.leavesAt !== undefined && d.leavesAt <= station.tick && (station.modules.find((m) => m.id === d.moduleId)?.crew ?? 0) === 0,
  );
  if (leaving.length === 0) return { station, news: [] };
  const gone = new Set(leaving.map((d) => d.moduleId));
  return {
    station: {
      ...station,
      modules: station.modules.filter((m) => !gone.has(m.id)),
      campaign: { ...c, deliveries: c.deliveries.filter((d) => !gone.has(d.moduleId)) },
    },
    news: leaving.map(() => "The cargo ship has left, freeing its docking port."),
  };
}
