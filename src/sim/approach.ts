// Docking approaches (#298): the clear way in every Docking port needs. A port's approach is the cells straight out
// from it, one wide and as long as the longest spacecraft, whatever docks there, so any ship fits any clear port.
// Nothing is built in one, even while a ship is docked there. A port from an older save with something already in
// its way keeps working: spacecraft need only the cell at the port, as they did then.
import { isSpacecraft, MODULE_TYPES, type ModuleType } from "./content";
import { facingCell, footprintOf, heldCells, portsOf, stepOut, type GridCell, type PlacedPort, type Placement } from "./geometry";
import { rememberedByKey } from "./memo";
import type { ModuleId, PlacedModule } from "./station";

/** How many cells long an approach is: as long as the longest spacecraft. */
export const APPROACH_CELLS = Math.max(...Object.values(MODULE_TYPES).map((t: ModuleType) => t.length ?? 1));

const key = (c: GridCell): string => `${c.x},${c.y}`;

/** The cells of a docking port's approach, nearest first. */
export const approachOf = (port: PlacedPort): GridCell[] => Array.from({ length: APPROACH_CELLS }, (_, i) => stepOut(port, i + 1));

/** The docking port an approach belongs to. */
export interface ApproachOwner {
  moduleId: ModuleId;
  module: PlacedModule["type"];
  side: PlacedPort["side"];
}

/** The docking ports a module placed here would need approaches for. None for a spacecraft: it comes to one. */
export const dockingPortsOf = (placement: Placement): PlacedPort[] => (isSpacecraft(placement.type) ? [] : portsOf(placement).filter((p) => p.kind === "docking"));

const layoutKey = (modules: PlacedModule[]) => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}`).join("|");

/**
 * Every cell in some docking port's approach, with whose it is, worked out once per layout. A port an older save
 * has a module against can take no ship, so it has no approach.
 */
export const approachCells = rememberedByKey(layoutKey, (modules: PlacedModule[]): Map<string, ApproachOwner> => {
  const built = new Set(modules.filter((m) => !isSpacecraft(m.type)).flatMap((m) => footprintOf(m).map(key)));
  const cells = new Map<string, ApproachOwner>();
  for (const m of modules) {
    for (const port of dockingPortsOf(m)) {
      if (built.has(key(facingCell(port)))) continue;
      for (const c of approachOf(port)) if (!cells.has(key(c))) cells.set(key(c), { moduleId: m.id, module: m.type, side: port.side });
    }
  }
  return cells;
});

/** An approach by name, inside a sentence: "the approach to the docking hub's east docking port". */
export const approachName = (owner: Pick<ApproachOwner, "module" | "side">): string => `the approach to the ${MODULE_TYPES[owner.module].name.toLowerCase()}'s ${owner.side} docking port`;

/** Why nothing hangs from a hardpoint facing into an approach. */
export const approachHardpoint = (owner: ApproachOwner): string => `It faces into ${approachName(owner)}: keep it clear.`;

/** The module covering a cell. Where a ship from an older save overlaps a module, the module, except at the ship's port. */
export function moduleOn(modules: PlacedModule[], cell: GridCell): PlacedModule | undefined {
  const covers = (cells: GridCell[]) => cells.some((c) => c.x === cell.x && c.y === cell.y);
  return modules.find((m) => covers(heldCells(m))) ?? modules.find((m) => covers(footprintOf(m)));
}
