// Equipment in slots and on hardpoints, and which hardpoints are blocked.
import { rememberedByKey } from "./memo";
import { EQUIPMENT_TYPES, MODULE_TYPES, type EquipmentType, type EquipmentTypeId } from "./content";
import { facingCell, footprintOf, hardpointPositionsOf, type GridCell, type PlacedPort } from "./geometry";
import type { ModuleId, PlacedModule, Station } from "./station";
import { envelopeCells } from "./centrifuge";

/** Why nothing hangs from a hardpoint facing into a Spin hub's envelope (#255, R31). */
export const SPIN_ENVELOPE_HARDPOINT = "That hardpoint faces into a Spin hub's spin envelope: nothing may hang where the Centrifuge ring turns.";

export type MountRef = { kind: "slot"; index: number } | { kind: "hardpoint"; index: number };

/**
 * A fitted piece's name, by module and mount, for what's kept about it (damage,
 * wear): a hardpoint is "module:index", a slot "module:sindex".
 */
export const mountKey = (moduleId: ModuleId, mount: MountRef): string =>
  mount.kind === "hardpoint" ? `${moduleId}:${mount.index}` : `${moduleId}:s${mount.index}`;

/** The module and mount a key names, or null if it isn't one. */
export function parseMountKey(key: string): { moduleId: ModuleId; mount: MountRef } | null {
  const m = /^(\d+):(s?)(\d+)$/.exec(key);
  if (!m) return null;
  return { moduleId: Number(m[1]), mount: { kind: m[2] ? "slot" : "hardpoint", index: Number(m[3]) } };
}

/** A piece of equipment's name inside a sentence: lower case, but CO2 stays CO2. */
export const equipmentName = (id: EquipmentTypeId): string =>
  EQUIPMENT_TYPES[id].name
    .split(" ")
    .map((w) => (/\d/.test(w) ? w : w.toLowerCase()))
    .join(" ");

/** What's fitted on a mount now, if anything. */
export function fittedOn(module: PlacedModule, mount: MountRef): EquipmentTypeId | null {
  return (mount.kind === "slot" ? module.slots[mount.index] : module.hardpoints[mount.index]) ?? null;
}

export interface HardpointState extends PlacedPort {
  index: number;
  equipment: EquipmentTypeId | null;
  /** Another module is attached on this face, so nothing can be fitted here. */
  blocked: boolean;
  /**
   * The cell this hardpoint faces is already used by equipment on another
   * module's hardpoint: external equipment takes up the cell it faces, so
   * nothing can be fitted here until that is removed.
   */
  taken: boolean;
  /** The cell it faces is in a Spin hub's envelope (#255, R31): nothing may hang there. */
  inEnvelope: boolean;
}

/** Who is using a cell: external equipment fitted on some module's hardpoint. */
interface CellUser {
  moduleId: ModuleId;
  index: number;
  equipment: EquipmentTypeId;
}

/** The cells external equipment is using, by the hardpoint it hangs from. */
function cellsInUse(modules: PlacedModule[]): Map<string, CellUser> {
  const used = new Map<string, CellUser>();
  for (const m of modules) {
    hardpointPositionsOf(m).forEach((position, index) => {
      const equipment = m.hardpoints[index];
      if (!equipment) return;
      const f = facingCell(position);
      used.set(`${f.x},${f.y}`, { moduleId: m.id, index, equipment });
    });
  }
  return used;
}

/** Equipment lost because a module was placed over its hardpoint. */
export interface Displaced {
  moduleId: ModuleId;
  equipment: EquipmentTypeId;
}

function occupiedCells(modules: PlacedModule[]): Set<string> {
  return new Set(modules.flatMap((m) => footprintOf(m).map((c) => `${c.x},${c.y}`)));
}

function hardpointStates(module: PlacedModule, occupied: Set<string>, inUse = new Map<string, CellUser>(), envelope = new Map<string, ModuleId>()): HardpointState[] {
  return hardpointPositionsOf(module).map((position, index) => {
    const facing = facingCell(position);
    const user = inUse.get(`${facing.x},${facing.y}`);
    return {
      ...position,
      index,
      equipment: module.hardpoints[index] ?? null,
      blocked: occupied.has(`${facing.x},${facing.y}`),
      taken: user !== undefined && !(user.moduleId === module.id && user.index === index),
      inEnvelope: envelope.has(`${facing.x},${facing.y}`),
    };
  });
}

/** A module's hardpoints with their equipment and whether each is blocked or its cell taken. */
export function hardpointsOf(station: Station, module: PlacedModule): HardpointState[] {
  const cells = cellsOf(station.modules);
  return hardpointStates(module, cells.occupied, cells.inUse, envelopeCells(station.modules));
}

/** The cells modules take and those external equipment uses, worked out once per layout. */
const cellsOf = rememberedByKey(
  (modules: PlacedModule[]) => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}:${m.hardpoints.join(",")}`).join("|"),
  (modules: PlacedModule[]) => ({ occupied: occupiedCells(modules), inUse: cellsInUse(modules) }),
);

/** The equipment, if any, using the cell a hardpoint faces, other than its own. */
function cellUserFacing(station: Station, module: PlacedModule, index: number): CellUser | undefined {
  const position = hardpointPositionsOf(module)[index];
  if (!position) return undefined;
  const f = facingCell(position);
  const user = cellsInUse(station.modules).get(`${f.x},${f.y}`);
  return user && !(user.moduleId === module.id && user.index === index) ? user : undefined;
}

/** The cell a module's hardpoint faces, where its external equipment hangs. */
export function hardpointFacing(module: PlacedModule, index: number): GridCell | undefined {
  const position = hardpointPositionsOf(module)[index];
  return position ? facingCell(position) : undefined;
}

/**
 * Cells external equipment needs (Rule E2a): those fitted equipment hangs in, and those an install queued in
 * the campaign will hang it in (#213). A module docked over one would bury it.
 */
export function claimedCells(station: Station): Set<string> {
  const cells = new Set(cellsInUse(station.modules).keys());
  for (const job of station.campaign?.jobs ?? []) {
    if (job.kind !== "install" || job.mount?.kind !== "hardpoint") continue;
    const module = station.modules.find((m) => m.id === job.moduleId);
    const f = module && hardpointFacing(module, job.mount.index);
    if (f) cells.add(`${f.x},${f.y}`);
  }
  return cells;
}

/** Clears equipment from hardpoints that the current layout blocks. */
export function clearBlockedHardpoints(modules: PlacedModule[]): { modules: PlacedModule[]; displaced: Displaced[] } {
  const occupied = occupiedCells(modules);
  const displaced: Displaced[] = [];
  const cleared = modules.map((module) => {
    const states = hardpointStates(module, occupied);
    if (!states.some((h) => h.blocked && h.equipment)) return module;
    return {
      ...module,
      hardpoints: states.map((h) => {
        if (h.blocked && h.equipment) {
          displaced.push({ moduleId: module.id, equipment: h.equipment });
          return null;
        }
        return h.equipment;
      }),
    };
  });
  return { modules: cleared, displaced };
}

export type MountRejection = "no-such-mount" | "wrong-mount" | "occupied" | "blocked" | "space-taken" | "empty" | "built-in";

export function fitEquipment(
  station: Station,
  module: PlacedModule,
  mount: MountRef,
  equipment: EquipmentTypeId,
): { ok: true; module: PlacedModule } | { ok: false; reason: MountRejection; message: string } {
  const list = mount.kind === "slot" ? module.slots : module.hardpoints;
  if (mount.index < 0 || mount.index >= list.length) {
    return { ok: false, reason: "no-such-mount", message: `This module has no ${mount.kind} there.` };
  }
  const wanted = mount.kind === "slot" ? "internal" : "external";
  const type = EQUIPMENT_TYPES[equipment];
  // Built-in pieces come only with their module (#237, E12).
  if ((type as EquipmentType).builtIn) return { ok: false, reason: "built-in", message: `${type.name} come built into their module: they can't be fitted anywhere else.` };
  if (type.mount !== wanted) {
    return {
      ok: false,
      reason: "wrong-mount",
      message:
        type.mount === "internal"
          ? `${type.name} is internal equipment and goes in a slot.`
          : `${type.name} is external equipment and goes on a hardpoint.`,
    };
  }
  if (list[mount.index]) {
    return { ok: false, reason: "occupied", message: `That ${mount.kind} already holds something.` };
  }
  if (mount.kind === "hardpoint" && hardpointsOf(station, module)[mount.index]?.blocked) {
    return { ok: false, reason: "blocked", message: "That hardpoint is blocked by an attached module." };
  }
  if (mount.kind === "hardpoint" && hardpointsOf(station, module)[mount.index]?.inEnvelope) {
    return { ok: false, reason: "blocked", message: SPIN_ENVELOPE_HARDPOINT };
  }
  const user = mount.kind === "hardpoint" ? cellUserFacing(station, module, mount.index) : undefined;
  if (user) {
    const owner = station.modules.find((m) => m.id === user.moduleId);
    const ownerName = owner ? MODULE_TYPES[owner.type].name.toLowerCase() : "next module";
    return {
      ok: false,
      reason: "space-taken",
      message: `That space is taken by the ${EQUIPMENT_TYPES[user.equipment].name.toLowerCase()} on the ${ownerName}. External equipment needs the cell it faces to itself.`,
    };
  }
  return { ok: true, module: withMount(module, mount, equipment) };
}

export function unfitEquipment(
  module: PlacedModule,
  mount: MountRef,
): { ok: true; module: PlacedModule } | { ok: false; reason: MountRejection; message: string } {
  const list = mount.kind === "slot" ? module.slots : module.hardpoints;
  if (mount.index < 0 || mount.index >= list.length) {
    return { ok: false, reason: "no-such-mount", message: `This module has no ${mount.kind} there.` };
  }
  const fitted = list[mount.index];
  if (!fitted) {
    return { ok: false, reason: "empty", message: `That ${mount.kind} is empty.` };
  }
  if ((EQUIPMENT_TYPES[fitted] as EquipmentType).builtIn) return { ok: false, reason: "built-in", message: `The ${EQUIPMENT_TYPES[fitted].name.toLowerCase()} are built in: they can't be taken out.` };
  return { ok: true, module: withMount(module, mount, null) };
}

function withMount(module: PlacedModule, mount: MountRef, equipment: EquipmentTypeId | null): PlacedModule {
  const key = mount.kind === "slot" ? "slots" : "hardpoints";
  const list = [...module[key]];
  list[mount.index] = equipment;
  return { ...module, [key]: list };
}
