// What pointing and clicking mean (#102): given the station, the tool in hand,
// the cell under the pointer and the rotation, the command a click would send,
// what to preview, what hint to give, and why not if it can't. Whether a
// command is allowed is asked of the sim (its command function is pure), so
// the rules live there and not here. Pure: no DOM, no Pixi.
import {
  applyCommand,
  approachHardpoint,
  checkPlacement,
  cutOffFromAir,
  EQUIPMENT_TYPES,
  facingCell,
  hardpointFree,
  hardpointsOf,
  hatchAt,
  lockedFor,
  type PieceCell,
  pieceProblem,
  roomFor,
  MODULE_TYPES,
  moduleOn,
  ROBOTIC_ARM,
  SECONDS_PER_TICK,
  sizeOf,
  opposite,
  spacewalkTicks,
  TICKS_PER_ORBIT,
  type Command,
  type EquipmentTypeId,
  type GridCell,
  type HardpointState,
  type ModuleTypeId,
  type PlacedModule,
  type Placement,
  type Rotation,
  type Side,
  type Station,
  DOCKING_TICKS,
} from "../sim";
import { orbitsLong } from "./words";

export type Tool =
  | { kind: "place"; module: ModuleTypeId }
  /** Campaign: choosing a port for a module that has arrived. */
  | { kind: "dock"; module: ModuleTypeId; arrivalId: number }
  | { kind: "equip"; equipment: EquipmentTypeId }
  | { kind: "remove" }
  | null;

/** How external equipment is fitted in the campaign: by the robotic arm, or (unset) a spacewalk. */
export type ExternalMethod = "arm" | undefined;

/** What to draw under the pointer. */
export type Ghost =
  | { kind: "module"; placement: Placement; ok: boolean }
  | { kind: "equipment"; hardpoint: HardpointState; equipment: EquipmentTypeId; /** The cells it would take, and what's in the way in each. */ cells: PieceCell[] }
  | { kind: "outline"; module: PlacedModule; ok: boolean };

export interface Intent {
  /** What a click sends; once it's done, what to say and whether the tool is put down. */
  click?: { command: Command; after?: { say: string; endTool: boolean } };
  /** Why a click would do nothing, to say instead. */
  refusal?: string;
  /** With no tool in hand, a click selects this module (null: nothing). */
  select?: number | null;
  ghost?: Ghost;
  hint?: { text: string; bad?: boolean };
}

export const moduleAt = (station: Station, cell: GridCell): PlacedModule | undefined =>
  moduleOn(station.modules, cell);

/** A module placed centred on a cell. */
export function placementAt(module: ModuleTypeId, cell: GridCell, rotation: Rotation): Placement {
  const { width, height } = sizeOf({ type: module, position: { x: 0, y: 0 }, rotation });
  return { type: module, rotation, position: { x: cell.x - Math.floor((width - 1) / 2), y: cell.y - Math.floor((height - 1) / 2) } };
}


/**
 * A free hardpoint facing a cell, for external equipment. Where two face the
 * same cell (#225), the one on the edge pointed at: pointing near a cell's west
 * edge means the module to the west, whose hardpoint faces east.
 */
export function freeHardpointFacing(
  station: Station,
  cell: GridCell,
  side?: string,
): { module: PlacedModule; hardpoint: HardpointState } | null {
  const free: { module: PlacedModule; hardpoint: HardpointState }[] = [];
  for (const module of station.modules) {
    for (const hardpoint of hardpointsOf(station, module)) {
      const f = facingCell(hardpoint);
      if (f.x === cell.x && f.y === cell.y && hardpointFree(hardpoint)) free.push({ module, hardpoint });
    }
  }
  const wanted = side ? opposite(side as Side) : undefined;
  return free.find((t) => t.hardpoint.side === wanted) ?? free[0] ?? null;
}

/** Every hardpoint facing a cell. */
const hardpointsFacing = (station: Station, cell: GridCell): HardpointState[] =>
  station.modules.flatMap((m) => hardpointsOf(station, m)).filter((h) => facingCell(h).x === cell.x && facingCell(h).y === cell.y);

/** The kind of command a tool sends, for asking the sim whether it's locked. */
function commandOf(station: Station, tool: NonNullable<Tool>): Command["type"] {
  if (tool.kind === "equip") return station.campaign ? "queue-install" : "fit";
  return tool.kind;
}

/** Why this tool can't be picked up now (the sim's reason), or null. */
export function toolLocked(station: Station, tool: Tool): string | null {
  return tool ? (lockedFor(station, commandOf(station, tool))?.message ?? null) : null;
}

/** What to say on picking up a tool. */
export function toolHint(tool: Tool): string {
  if (tool?.kind === "remove") return "Click a module to remove it.";
  if (tool?.kind === "equip") {
    return EQUIPMENT_TYPES[tool.equipment].mount === "external" ? "Point at the empty cell beside a free hardpoint (green marks)." : "Click a module with a free slot.";
  }
  return "";
}

const lower = (name: string) => name.toLowerCase();

/** What pointing at a cell with a tool means. */
export function intentAt(station: Station, tool: Tool, cell: GridCell | null, rotation: Rotation, method: ExternalMethod, side?: string): Intent {
  if (!cell) return {};
  if (!tool) {
    // Near a Hatch, a click closes or opens it (#154), at once, even while paused.
    const hatch = side === undefined ? undefined : hatchAt(station, cell, side);
    if (hatch) {
      // Closing seals off the side clicked beside: crew there move out through it.
      const beside = moduleAt(station, cell);
      const command: Command = { type: "toggle-hatch", hatch: hatch.key, ...(beside ? { seal: beside.id } : {}) };
      const tried = applyCommand(station, command);
      if (!tried.ok) return { refusal: tried.message, hint: { text: tried.message, bad: true } };
      return {
        hint: { text: hatch.closed ? "Hatch, closed: click to open it." : `Hatch: click to close it, sealing off the ${beside ? lower(MODULE_TYPES[beside.type].name) : "module"}'s side from air and crew.` },
        click: { command, after: { say: hatch.closed ? "Hatch opened." : "Hatch closed: no air or crew pass it.", endTool: false } },
      };
    }
    return { select: moduleAt(station, cell)?.id ?? null };
  }

  if (tool.kind === "place" || tool.kind === "dock") {
    const placement = placementAt(tool.module, cell, rotation);
    const check = checkPlacement(station, placement);
    const hint = !check.ok
      ? { text: check.message, bad: true }
      : cutOffFromAir(station, placement)
        ? { text: "It would join only through truss, which carries no air: no air would reach it. Join it to a pressurised module instead.", bad: true }
        : { text: `${MODULE_TYPES[tool.module].name}: click to ${tool.kind === "dock" ? "dock it at this port" : "place"}, R to rotate.` };
    const command: Command =
      tool.kind === "dock"
        ? { type: "dock", arrivalId: tool.arrivalId, position: placement.position, rotation }
        : { type: "place", module: placement.type, position: placement.position, rotation };
    return {
      ghost: { kind: "module", placement, ok: check.ok },
      hint,
      click: {
        command,
        ...(tool.kind === "dock" ? { after: { say: `The ${lower(MODULE_TYPES[tool.module].name)} is docking. It will take about ${orbitsLong(DOCKING_TICKS)}.`, endTool: true } } : {}),
      },
    };
  }

  if (tool.kind === "remove") {
    const target = moduleAt(station, cell);
    return target ? { click: { command: { type: "remove", moduleId: target.id } } } : {};
  }

  // Equipment.
  const equipment = tool.equipment;
  const name = lower(EQUIPMENT_TYPES[equipment].name);
  if (EQUIPMENT_TYPES[equipment].mount === "external") {
    const target = freeHardpointFacing(station, cell, side);
    if (!target) {
      // Beside a hardpoint that a docking port's approach keeps empty (#298): say so before the click.
      const approach = hardpointsFacing(station, cell).find((h) => h.approach && !h.equipment)?.approach;
      if (approach) return { refusal: approachHardpoint(approach), hint: { text: approachHardpoint(approach), bad: true } };
      return { refusal: "Point at the empty cell beside a free hardpoint." };
    }
    const mount = { kind: "hardpoint" as const, index: target.hardpoint.index };
    const ghost: Ghost = { kind: "equipment", hardpoint: target.hardpoint, equipment, cells: roomFor(station, target.module, target.hardpoint.index, equipment, true) };
    // No room for a piece longer than a cell (#352), or no second hardpoint for a dish: say so before the click.
    const problem = pieceProblem(station, target.module, target.hardpoint.index, equipment, true);
    if (problem) return { ghost, refusal: problem, hint: { text: problem, bad: true } };
    if (!station.campaign) return { ghost, click: { command: { type: "fit", moduleId: target.module.id, mount, equipment } } };
    const ticks = spacewalkTicks(station, target.module.id, target.hardpoint.index);
    const hint =
      ticks === null
        ? undefined
        : method === "arm"
          ? { text: `Robotic arm: about ${Math.round((ticks * ROBOTIC_ARM.slowdown * SECONDS_PER_TICK) / 60)} minutes, no crew. Click to queue.` }
          : { text: `Spacewalk: about ${Math.round((ticks * SECONDS_PER_TICK) / 60)} minutes for two crew (${(ticks / TICKS_PER_ORBIT).toFixed(2)} of an orbit). Click to queue.` };
    return {
      ghost,
      ...(hint ? { hint } : {}),
      click: {
        command: { type: "queue-install", moduleId: target.module.id, mount, equipment, method },
        after: { say: method === "arm" ? `Queued: the robotic arm will fit the ${name}.` : `Queued: two crew will fit the ${name} on a spacewalk.`, endTool: true },
      },
    };
  }

  const target = moduleAt(station, cell);
  if (!target) return {};
  const outline: Ghost = { kind: "outline", module: target, ok: target.slots.includes(null) };
  const empty = target.slots.flatMap((e, i) => (e === null ? [i] : []));
  if (!station.campaign) {
    const slot = empty[0];
    if (slot === undefined) return { ghost: outline, refusal: target.slots.length === 0 ? "This module has no slots." : "This module's slots are full." };
    return { ghost: outline, click: { command: { type: "fit", moduleId: target.id, mount: { kind: "slot", index: slot }, equipment } } };
  }
  // A free slot that no job is already waiting to fill: the sim says which are taken.
  const install = (index: number): Command => ({ type: "queue-install", moduleId: target.id, mount: { kind: "slot", index }, equipment });
  const free = empty.find((i) => {
    const tried = applyCommand(station, install(i));
    return tried.ok || tried.reason !== "slot-taken";
  });
  if (free === undefined) return { ghost: outline, refusal: target.slots.length === 0 ? "This module has no slots." : "This module has no free slot." };
  return { ghost: outline, click: { command: install(free), after: { say: `Queued: crew will install the ${name}.`, endTool: true } } };
}
