// Build rules: where a module may go, which modules are joined, and whether the
// station stays one connected structure.
import { layoutKeyOf } from "./layoutKey";
import { remembered, rememberedByKey } from "./memo";
import { facingCell, footprintOf, heldCells, portsAlign, portsOf, type PlacedPort, type Placement } from "./geometry";
import { EQUIPMENT_TYPES, isSpacecraft, MODULE_TYPES, type Resource, type Side } from "./content";
import { envelopeCells, RING, SPIN_HUB, spinEnvelope } from "./centrifuge";
import { APPROACH_CELLS, approachCells, approachName, approachOf, dockingPortsOf } from "./approach";
import { claimedCells } from "./equipment";
import type { ModuleId, PlacedModule, Station } from "./station";

export type PlacementCheck =
  | { ok: true }
  | { ok: false; reason: "overlaps" | "not-connected" | "wrong-port" | "blocks-docking-port" | "approach-blocked" | "in-spin-envelope"; message: string };

const cellKey = (x: number, y: number): string => `${x},${y}`;

// What checking a placement reads of the modules already there, kept while they stay as they are: the pointer
// moving over the grid, or a random station being built, tries many placements on the same modules.
const cellsHeld = remembered((modules: PlacedModule[]): ReadonlySet<string> => new Set(modules.flatMap((m) => heldCells(m).map((c) => cellKey(c.x, c.y)))));
const cellsCovered = remembered((modules: PlacedModule[]): ReadonlySet<string> => new Set(modules.flatMap((m) => footprintOf(m).map((c) => cellKey(c.x, c.y)))));
const portsOn = remembered((modules: PlacedModule[]) => modules.flatMap(portsOf));

/**
 * Whether a module could be placed here, and if not, why. Never changes the
 * station. New parts join only at ports of their own kind (spacecraft at
 * docking ports, modules at module ports), and nothing is built in a docking
 * port's approach (#298), nor a module with docking ports where theirs aren't
 * clear. Joins already made stay joined whatever their kinds, so older
 * stations stay whole; and a spacecraft needs only its cell at the port, so
 * docking ports there keep working whatever was already built further out.
 */
export function checkPlacement(station: Station, placement: Placement): PlacementCheck {
  const spacecraft = isSpacecraft(placement.type);
  const cellsOf = spacecraft ? heldCells : footprintOf;
  const occupied = (spacecraft ? cellsHeld : cellsCovered)(station.modules);
  const footprint = new Set(cellsOf(placement).map((c) => cellKey(c.x, c.y)));
  if ([...footprint].some((c) => occupied.has(c))) {
    const ship = station.modules.find((m) => isSpacecraft(m.type) && cellsOf(m).some((c) => footprint.has(cellKey(c.x, c.y))));
    return { ok: false, reason: "overlaps", message: ship ? `The ${MODULE_TYPES[ship.type].name.toLowerCase()} docked there is in the way.` : "It overlaps another module." };
  }

  const stationPorts = portsOn(station.modules);
  const ports = portsOf(placement);
  const pairs = ports.flatMap((port) => stationPorts.filter((other) => portsAlign(port, other)).map((other) => ({ port, other })));
  // The Centrifuge (#255, R31): only its ring goes in a Spin hub's envelope, and only at that hub's Spin port.
  const envelope = envelopeCells(station.modules);
  const ringAt = placement.type === RING ? pairs.find(({ other }) => other.kind === "spin") : undefined;
  const ringHub = ringAt ? envelope.get(cellKey(facingCell(ringAt.other).x, facingCell(ringAt.other).y)) : undefined;
  if ([...footprint].some((c) => envelope.has(c) && (ringHub === undefined || envelope.get(c) !== ringHub))) {
    return { ok: false, reason: "in-spin-envelope", message: "It's in a Spin hub's spin envelope: the Centrifuge ring needs that space clear around it." };
  }
  const mismatch = pairs.find(({ port, other }) => port.kind !== other.kind);
  if (mismatch) {
    return {
      ok: false,
      reason: "wrong-port",
      message:
        mismatch.port.kind === "spin" || mismatch.other.kind === "spin"
          ? "The Centrifuge ring joins only a Spin hub's Spin port, and nothing else joins one."
          : mismatch.port.kind === "docking"
            ? "Spacecraft dock only at docking ports (the ringed ones)."
            : "Modules join only at module ports: docking ports (the ringed ones) are kept for spacecraft.",
    };
  }
  if (pairs.length === 0) {
    return {
      ok: false,
      reason: "not-connected",
      message: placement.type === RING ? "The Centrifuge ring joins only a Spin hub's Spin port: put it across the hub's far end." : "None of its ports line up with a free port on the station.",
    };
  }
  if (placement.type === SPIN_HUB && !envelopeClear(station, placement)) {
    return {
      ok: false,
      reason: "in-spin-envelope",
      message: "Its spin envelope isn't clear: the Centrifuge ring needs the 9 by 3 cells beyond the hub free of modules, external equipment and docking ports' approaches.",
    };
  }

  if (spacecraft) return { ok: true };
  const approaches = approachCells(station.modules);
  const blocked = [...footprint].map((c) => approaches.get(c)).find((owner) => owner !== undefined);
  if (blocked) {
    return { ok: false, reason: "blocks-docking-port", message: `It's in ${approachName(blocked)}: keep it clear.` };
  }
  const own = ownApproach(station, placement).find((c) => c.inTheWay !== null);
  if (own) {
    return { ok: false, reason: "approach-blocked", message: `Its ${own.side} docking port needs ${APPROACH_CELLS} clear cells straight out: ${own.inTheWay} is in the way.` };
  }

  return { ok: true };
}

/** The approaches a module placed here would need (#298), cell by cell, and what's in the way of each. */
export function ownApproach(station: Station, placement: Placement): { x: number; y: number; side: Side; inTheWay: string | null }[] {
  const ports = dockingPortsOf(placement);
  if (ports.length === 0) return [];
  const built = new Map(station.modules.flatMap((m) => footprintOf(m).map((c) => [cellKey(c.x, c.y), m] as const)));
  const claimed = claimedCells(station);
  const envelope = envelopeCells(station.modules);
  const approaches = approachCells(station.modules);
  const inTheWay = (key: string): string | null => {
    const module = built.get(key);
    if (module) return `the ${MODULE_TYPES[module.type].name.toLowerCase()}`;
    const piece = claimed.get(key);
    if (claimed.has(key)) return piece ? `the ${EQUIPMENT_TYPES[piece].name.toLowerCase()}` : "external equipment";
    if (envelope.has(key)) return "a Spin hub's spin envelope";
    const other = approaches.get(key);
    return other ? approachName(other) : null;
  };
  return ports.flatMap((port) => approachOf(port).map((c) => ({ ...c, side: port.side, inTheWay: inTheWay(cellKey(c.x, c.y)) })));
}

/** An approach's cell to show while building or choosing a port, and whether something would be in its way. */
export interface ApproachCell {
  x: number;
  y: number;
  /** Which way out from its port it lies. */
  side: Side;
  obstructed: boolean;
  /** Whether a docked spacecraft is there now: it's what the cell is kept clear for. */
  taken: boolean;
}

/** Every docking port's approach (#298), with those of a module about to be placed: obstructed where it would be in the way of one, or something is in the way of its own. */
export function approachPreview(station: Station, placement?: Placement): ApproachCell[] {
  const building = placement && !isSpacecraft(placement.type) ? placement : undefined;
  const footprint = new Set(building ? footprintOf(building).map((c) => cellKey(c.x, c.y)) : []);
  const ships = new Set(station.modules.filter((m) => isSpacecraft(m.type)).flatMap((m) => footprintOf(m).map((c) => cellKey(c.x, c.y))));
  const cells = new Map<string, ApproachCell>();
  for (const [key, owner] of approachCells(station.modules)) {
    const [x, y] = key.split(",").map(Number) as [number, number];
    cells.set(key, { x, y, side: owner.side, obstructed: footprint.has(key), taken: ships.has(key) });
  }
  for (const c of building ? ownApproach(station, building) : []) cells.set(cellKey(c.x, c.y), { x: c.x, y: c.y, side: c.side, obstructed: c.inTheWay !== null, taken: false });
  return [...cells.values()];
}

const portKey = (p: PlacedPort): string => `${p.x},${p.y},${p.side}`;

/** Whether a Spin hub placed here would have its envelope clear (R31): of modules, of equipment's cells, and of docking ports' approaches (#298). */
function envelopeClear(station: Station, hub: Placement): boolean {
  const envelope = spinEnvelope(hub);
  const occupied = station.modules.flatMap((m) => footprintOf(m).map((c) => cellKey(c.x, c.y)));
  return ![...occupied, ...claimedCells(station).keys(), ...approachCells(station.modules).keys()].some((c) => envelope.has(c));
}

/**
 * Whether a pressurised module placed here would be cut off from the station's
 * air: it joins only unpressurised modules (truss), which carry no air. Not a
 * refusal, a warning: truss carries power, heat and data, so it may be wanted.
 */
export function cutOffFromAir(station: Station, placement: Placement): boolean {
  if (!MODULE_TYPES[placement.type].pressurised) return false;
  const joined = station.modules.filter((m) => portsOf(m).some((q) => portsOf(placement).some((p) => portsAlign(p, q))));
  return joined.length > 0 && joined.every((m) => !MODULE_TYPES[m.type].pressurised);
}

/** True when two placed modules are joined by a pair of aligned ports. */
export function areJoined(a: PlacedModule, b: PlacedModule): boolean {
  const bPorts = portsOf(b);
  return portsOf(a).some((port) => bPorts.some((other) => portsAlign(port, other)));
}

/** Modules reachable from the first module (the core node, or the campaign's docking hub) through joined ports. */
export function connectedToCore(modules: PlacedModule[]): Set<ModuleId> {
  const [core] = modules;
  const reached = new Set<ModuleId>();
  if (!core) return reached;
  const queue = [core];
  reached.add(core.id);
  while (queue.length > 0) {
    const current = queue.shift() as PlacedModule;
    for (const other of modules) {
      if (!reached.has(other.id) && areJoined(current, other)) {
        reached.add(other.id);
        queue.push(other);
      }
    }
  }
  return reached;
}

export interface ConnectionEnd {
  moduleId: ModuleId;
  port: PlacedPort;
}

/** Two aligned ports joined together. */
export interface Connection {
  a: ConnectionEnd;
  b: ConnectionEnd;
}

/**
 * The connections a resource passes through: none to a module still docking,
 * and only air to one waiting for its hook-up spacewalk.
 */
export function connectionsFor(station: Station, resource: Resource): Connection[] {
  const stage = new Map(station.modules.map((m) => [m.id, m.attachment?.stage]));
  const passes = (id: ModuleId) => {
    const s = stage.get(id);
    return s === undefined || (s === "hook-up" && resource === "air");
  };
  // A closed Hatch stops air, and with it crew (#154); power, heat and data pass through its frame.
  const closed = resource === "air" && station.closedHatches.length > 0 ? new Set(station.closedHatches) : null;
  return connectionsOf(station).filter(({ a, b }) => passes(a.moduleId) && passes(b.moduleId) && !closed?.has(hatchKey({ a, b })));
}

/** A Connection's name, the same from either side: its two ports. A Hatch is closed by this name. */
export const hatchKey = (c: Connection): string => [portKey(c.a.port), portKey(c.b.port)].sort().join("|");

/** Every Connection on the station, each listed once. Worked out once per layout. */
export function connectionsOf(station: Station): Connection[] {
  return connectionsIn(station.modules);
}

export const connectionsIn = rememberedByKey(layoutKeyOf, (modules: PlacedModule[]): Connection[] => {
  const connections: Connection[] = [];
  modules.forEach((first, i) => {
    for (const second of modules.slice(i + 1)) {
      for (const port of portsOf(first)) {
        const match = portsOf(second).find((other) => portsAlign(port, other));
        if (match) {
          connections.push({ a: { moduleId: first.id, port }, b: { moduleId: second.id, port: match } });
        }
      }
    }
  });
  return connections;
});
