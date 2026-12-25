// Equipment in slots and on hardpoints, and which hardpoints are blocked.
import { remembered, rememberedByKey } from "./memo";
import { EQUIPMENT_TYPES, MODULE_TYPES, type EquipmentType, type EquipmentTypeId } from "./content";
import { facingCell, footprintOf, hardpointPositionsOf, heldCells, stepOut, type GridCell, type PlacedPort } from "./geometry";
import type { ModuleId, PlacedModule, Station } from "./station";
import { envelopeCells } from "./centrifuge";
import { approachCells, approachHardpoint, approachName, type ApproachOwner } from "./approach";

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
   * hardpoint (or, with a piece fitted here, one of the cells it takes up is):
   * nothing can be fitted here until that is removed.
   */
  taken: boolean;
  /** The cell it faces is in a Spin hub's envelope (#255, R31): nothing may hang there. */
  inEnvelope: boolean;
  /** The docking port whose approach (#298) it faces into, or null: nothing new may hang there. */
  approach: ApproachOwner | null;
}

/** Whether a piece could go on this hardpoint now: it's empty, and nothing uses or needs the cell it faces. */
export const hardpointFree = (h: HardpointState): boolean => !h.equipment && !h.blocked && !h.taken && !h.inEnvelope && !h.approach;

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
      for (const f of cellsOfPiece(m, index, equipment, position)) used.set(`${f.x},${f.y}`, { moduleId: m.id, index, equipment });
    });
  }
  return used;
}

/**
 * The hardpoint a two-hardpoint piece (#256, R32) also takes when fitted on this one: the module's other hardpoint
 * on the same face, the nearest if there are more. Undefined if the face has no other.
 */
export function spanPartner(module: PlacedModule, index: number): number | undefined {
  const positions = hardpointPositionsOf(module);
  const own = positions[index];
  if (!own) return undefined;
  const others = positions
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => i !== index && p.side === own.side)
    .sort((a, b) => Math.abs(a.p.x - own.x) + Math.abs(a.p.y - own.y) - (Math.abs(b.p.x - own.x) + Math.abs(b.p.y - own.y)));
  return others[0]?.i;
}

/**
 * How many cells out from its hardpoint a piece reaches (E2b, #352): its type's length, but for one fitted before
 * pieces had a length, where there was no room for it.
 */
export function lengthOnHardpoint(module: PlacedModule, index: number, equipment: EquipmentTypeId): number {
  const short = module.hardpoints[index] === equipment && module.shortened?.includes(index);
  return short ? 1 : ((EQUIPMENT_TYPES[equipment] as EquipmentType).length ?? 1);
}

/**
 * The cells a piece fitted on a hardpoint takes, or would: as many as it's long, straight out from there, nearest
 * first; and for a two-hardpoint piece the one its partner faces too.
 */
export function cellsOfPiece(module: PlacedModule, index: number, equipment: EquipmentTypeId, position = hardpointPositionsOf(module)[index]): GridCell[] {
  if (!position) return [];
  const cells = Array.from({ length: lengthOnHardpoint(module, index, equipment) }, (_, i) => stepOut(position, i + 1));
  if ((EQUIPMENT_TYPES[equipment] as EquipmentType).spans === 2) {
    const partner = spanPartner(module, index);
    const at = partner === undefined ? undefined : hardpointPositionsOf(module)[partner];
    if (at) cells.push(facingCell(at));
  }
  return cells;
}

/** Equipment lost because a module was placed over its hardpoint. */
export interface Displaced {
  moduleId: ModuleId;
  equipment: EquipmentTypeId;
}

function occupiedCells(modules: PlacedModule[]): Set<string> {
  return new Set(modules.flatMap((m) => heldCells(m).map((c) => `${c.x},${c.y}`)));
}

function hardpointStates(module: PlacedModule, occupied: Set<string>, inUse = new Map<string, CellUser>(), envelope = new Map<string, ModuleId>(), approaches = new Map<string, ApproachOwner>()): HardpointState[] {
  return hardpointPositionsOf(module).map((position, index) => {
    const facing = facingCell(position);
    const equipment = module.hardpoints[index] ?? null;
    // A piece in several cells (#256, #352) is blocked when a module covers any of them.
    const cells = equipment ? cellsOfPiece(module, index, equipment, position) : [facing];
    return {
      ...position,
      index,
      equipment,
      blocked: cells.some((c) => occupied.has(`${c.x},${c.y}`)),
      taken: cells.some((c) => {
        const user = inUse.get(`${c.x},${c.y}`);
        return user !== undefined && !(user.moduleId === module.id && user.index === index);
      }),
      inEnvelope: envelope.has(`${facing.x},${facing.y}`),
      approach: approaches.get(`${facing.x},${facing.y}`) ?? null,
    };
  });
}

/** A module's hardpoints with their equipment and whether each is blocked or its cell taken. */
export function hardpointsOf(station: Station, module: PlacedModule): HardpointState[] {
  const cells = cellsOf(station.modules);
  return hardpointStates(module, cells.occupied, cells.inUse, envelopeCells(station.modules), approachCells(station.modules));
}

/** The cells modules take and those external equipment uses, worked out once per layout. */
const cellsOf = rememberedByKey(
  remembered((modules: PlacedModule[]) => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}:${m.hardpoints.join(",")}:${m.shortened?.join(",") ?? ""}`).join("|")),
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
 * the campaign will hang it in (#213). A module docked over one would bury it. Each with what hangs there.
 */
export function claimedCells(station: Station): Map<string, EquipmentTypeId | undefined> {
  const cells = new Map<string, EquipmentTypeId | undefined>([...cellsInUse(station.modules)].map(([key, user]) => [key, user.equipment]));
  for (const job of station.campaign?.jobs ?? []) {
    if (job.kind !== "install" || job.mount?.kind !== "hardpoint") continue;
    const module = station.modules.find((m) => m.id === job.moduleId);
    if (!module) continue;
    const pieces = job.equipment ? cellsOfPiece(module, job.mount.index, job.equipment) : [hardpointFacing(module, job.mount.index)];
    for (const f of pieces) if (f) cells.set(`${f.x},${f.y}`, job.equipment);
  }
  return cells;
}

/** Clears equipment from hardpoints that the current layout blocks. */
export function clearBlockedHardpoints(modules: PlacedModule[]): { modules: PlacedModule[]; displaced: Displaced[] } {
  const occupied = occupiedCells(modules);
  const displaced: Displaced[] = [];
  const cleared = modules.map((module) => {
    const states = hardpointStates(module, occupied);
    return states.reduce((m, h) => {
      if (!h.blocked || !h.equipment) return m;
      displaced.push({ moduleId: module.id, equipment: h.equipment });
      return withMount(m, { kind: "hardpoint", index: h.index }, null);
    }, module);
  });
  return { modules: cleared, displaced };
}

export type MountRejection = "no-such-mount" | "wrong-mount" | "occupied" | "blocked" | "in-approach" | "space-taken" | "no-space" | "empty" | "built-in";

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
  const approach = mount.kind === "hardpoint" ? hardpointsOf(station, module)[mount.index]?.approach : null;
  if (approach) return { ok: false, reason: "in-approach", message: approachHardpoint(approach) };
  const wide = mount.kind === "hardpoint" ? wideMountProblem(station, module, mount.index, equipment) : null;
  if (wide) return { ok: false, reason: "blocked", message: wide };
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
  const short = mount.kind === "hardpoint" ? lengthProblem(station, module, mount.index, equipment) : null;
  if (short) return { ok: false, reason: "no-space", message: short };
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

/** The module with a piece put on a mount, or taken off it. What goes on a hardpoint now is its full length (E2b). */
export function withMount(module: PlacedModule, mount: MountRef, equipment: EquipmentTypeId | null): PlacedModule {
  const key = mount.kind === "slot" ? "slots" : "hardpoints";
  const list = [...module[key]];
  list[mount.index] = equipment;
  if (mount.kind === "slot" || !module.shortened) return { ...module, [key]: list };
  const { shortened, ...rest } = module;
  const still = shortened.filter((i) => i !== mount.index);
  return { ...rest, [key]: list, ...(still.length > 0 ? { shortened: still } : {}) };
}

const FLANK_OF: Record<string, readonly string[]> = { north: ["east", "west"], south: ["east", "west"], east: ["north", "south"], west: ["north", "south"] };

/** Whether a hardpoint is on a flank face for the station's attitude (#256): any face while it has none. */
export function onFlank(station: Station, module: PlacedModule, index: number): boolean {
  const attitude = station.campaign?.attitude;
  const side = hardpointPositionsOf(module)[index]?.side;
  return attitude === undefined || side === undefined || (FLANK_OF[attitude] ?? []).includes(side);
}

/** A cell a piece needs, and what's in the way of it there, by name; null if it's clear. */
export interface PieceCell extends GridCell {
  inTheWay: string | null;
}

/**
 * The cells a piece would take on this hardpoint (E2b, #352), nearest first, and what's in the way in each. With
 * `queued`, an install already queued in the campaign is in the way too: equipment will hang there.
 */
export function roomFor(station: Station, module: PlacedModule, index: number, equipment: EquipmentTypeId, queued = false): PieceCell[] {
  const key = (c: GridCell) => `${c.x},${c.y}`;
  const used = queued ? claimedCells(station) : new Map([...cellsInUse(station.modules)].map(([k, user]) => [k, user.equipment]));
  const envelope = envelopeCells(station.modules);
  const approaches = approachCells(station.modules);
  return cellsOfPiece(module, index, equipment).map((cell) => {
    const at = key(cell);
    const built = station.modules.find((m) => footprintOf(m).some((c) => key(c) === at));
    const owner = approaches.get(at);
    const piece = used.get(at);
    const inTheWay = built
      ? `the ${MODULE_TYPES[built.type].name.toLowerCase()}`
      : used.has(at)
        ? piece ? `the ${equipmentName(piece)} there` : "other equipment"
        : envelope.has(at)
          ? "a Spin hub's spin envelope"
          : owner
            ? approachName(owner)
            : null;
    return { ...cell, inTheWay };
  });
}

/** Why a piece longer than a cell has no room on this hardpoint (E2b), or null if it has, or it isn't one. */
export function lengthProblem(station: Station, module: PlacedModule, index: number, equipment: EquipmentTypeId, queued = false): string | null {
  const { length, name } = EQUIPMENT_TYPES[equipment] as EquipmentType;
  if (length === undefined || length === 1) return null;
  const obstacle = roomFor(station, module, index, equipment, queued).find((c) => c.inTheWay !== null)?.inTheWay;
  return obstacle ? `The ${name.toLowerCase()} needs ${length} clear cells straight out from its hardpoint: ${obstacle} is in the way.` : null;
}

/** Why this piece can't go on a hardpoint that's free (R32, E2b), or null if it can. */
export const pieceProblem = (station: Station, module: PlacedModule, index: number, equipment: EquipmentTypeId, queued = false): string | null =>
  wideMountProblem(station, module, index, equipment) ?? lengthProblem(station, module, index, equipment, queued);

/**
 * Why the Deep-space dish (#256, R32), or another two-hardpoint or flank-only piece, can't be fitted on this
 * hardpoint; null if it can, or if it's an ordinary piece.
 */
export function wideMountProblem(station: Station, module: PlacedModule, index: number, equipment: EquipmentTypeId): string | null {
  const type = EQUIPMENT_TYPES[equipment] as EquipmentType;
  const name = type.name;
  if (type.flankOnly && !onFlank(station, module, index)) {
    return `The ${name.toLowerCase()} goes only on a flank face: this one faces ${station.campaign?.attitude === hardpointPositionsOf(module)[index]?.side ? "forward, into debris" : "backward"}, so the dish would point along the station.`;
  }
  if (type.spans !== 2) return null;
  const partner = spanPartner(module, index);
  if (partner === undefined) return `The ${name.toLowerCase()} takes two hardpoints on one face, and this face has only one. A truss's long side has two.`;
  const states = hardpointsOf(station, module);
  const p = states[partner];
  if (!p || p.equipment || p.blocked || p.inEnvelope || p.approach || (p.taken && cellUserFacing(station, module, partner)?.moduleId !== module.id)) {
    return `The ${name.toLowerCase()} takes two hardpoints on one face: the other one on this face isn't free.`;
  }
  return null;
}

/** Why a fitted dish (#256, R32) isn't running: off a flank face, or no radiator on its module. Null if it may run. */
export function wideIdleReason(station: Station, module: PlacedModule, index: number): string | null {
  const equipment = module.hardpoints[index];
  const type = equipment ? (EQUIPMENT_TYPES[equipment] as EquipmentType) : undefined;
  if (!type?.flankOnly && type?.spans !== 2) return null;
  if (type.flankOnly && !onFlank(station, module, index)) return "its face isn't a flank face for this attitude";
  const radiator = module.hardpoints.some((e, i) => i !== index && e !== null && (EQUIPMENT_TYPES[e] as EquipmentType).rejects !== undefined && !station.damaged.includes(mountKey(module.id, { kind: "hardpoint", index: i })));
  return radiator ? null : "it needs a radiator on this module to shed its heat";
}
