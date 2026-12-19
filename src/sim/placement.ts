// Build rules: where a module may go, which modules are joined, and whether the
// station stays one connected structure.
import { remembered, rememberedByKey } from "./memo";
import { facingCell, footprintOf, portsAlign, portsOf, type PlacedPort, type Placement } from "./geometry";
import { MODULE_TYPES, type Resource } from "./content";
import { envelopeCells, RING, SPIN_HUB, spinEnvelope } from "./centrifuge";
import { claimedCells } from "./equipment";
import type { ModuleId, PlacedModule, Station } from "./station";

export type PlacementCheck =
  | { ok: true }
  | { ok: false; reason: "overlaps" | "not-connected" | "wrong-port" | "blocks-docking-port" | "in-spin-envelope"; message: string };

const cellKey = (x: number, y: number): string => `${x},${y}`;

/**
 * Whether a module could be placed here, and if not, why. Never changes the
 * station. New parts join only at ports of their own kind (spacecraft at
 * docking ports, modules at module ports), and nothing may sit in front of a
 * free docking port unless it docks there. Joins already made stay joined
 * whatever their kinds, so older stations stay whole.
 */
export function checkPlacement(station: Station, placement: Placement): PlacementCheck {
  const occupied = new Set(
    station.modules.flatMap((m) => footprintOf(m).map((c) => cellKey(c.x, c.y))),
  );
  const footprint = new Set(footprintOf(placement).map((c) => cellKey(c.x, c.y)));
  if ([...footprint].some((c) => occupied.has(c))) {
    return { ok: false, reason: "overlaps", message: "It overlaps another module." };
  }

  const stationPorts = station.modules.flatMap(portsOf);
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
      message: "Its spin envelope isn't clear: the Centrifuge ring needs the 9 by 3 cells beyond the hub free of modules, external equipment and the space in front of docking ports.",
    };
  }

  const joinedPorts = new Set(pairs.map(({ other }) => portKey(other)));
  const taken = new Set(connectedPortKeys(station));
  const blocked = stationPorts.find((p) => {
    if (p.kind !== "docking" || taken.has(portKey(p)) || joinedPorts.has(portKey(p))) return false;
    const facing = facingCell(p);
    return footprint.has(cellKey(facing.x, facing.y));
  });
  if (blocked) {
    return { ok: false, reason: "blocks-docking-port", message: "It would block a docking port: keep the space in front of it clear for spacecraft." };
  }

  return { ok: true };
}

const portKey = (p: PlacedPort): string => `${p.x},${p.y},${p.side}`;

/** Whether a Spin hub placed here would have its envelope clear (R31): of modules, of equipment's cells, and of the space in front of free docking ports. */
function envelopeClear(station: Station, hub: Placement): boolean {
  const envelope = spinEnvelope(hub);
  const occupied = station.modules.flatMap((m) => footprintOf(m).map((c) => cellKey(c.x, c.y)));
  const taken = new Set(connectedPortKeys(station));
  const dockingFronts = station.modules
    .flatMap(portsOf)
    .filter((p) => p.kind === "docking" && !taken.has(portKey(p)))
    .map((p) => cellKey(facingCell(p).x, facingCell(p).y));
  return ![...occupied, ...claimedCells(station), ...dockingFronts].some((c) => envelope.has(c));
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

/** Every port on the station already joined to another. */
function connectedPortKeys(station: Station): string[] {
  return connectionsOf(station).flatMap(({ a, b }) => [portKey(a.port), portKey(b.port)]);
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

/** A layout as text: each module's id, type, place and rotation. Connections depend on nothing else. */
const layoutKey = (modules: PlacedModule[]) => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}`).join("|");

/** The layout as text, worked out once per modules list: what anything depending only on the layout can be kept by (#185). */
export const layoutKeyOf = remembered(layoutKey);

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
