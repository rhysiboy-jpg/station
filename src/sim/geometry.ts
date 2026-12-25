// Grid geometry for placed modules: footprints and ports after rotation.
import { MODULE_TYPES, type ModuleType, type ModuleTypeId, type Port, type PortDefinition, type PortKind, type Side } from "./content";

export interface GridCell {
  x: number;
  y: number;
}

/** Clockwise rotation in degrees. */
export type Rotation = 0 | 90 | 180 | 270;

export interface Placement {
  type: ModuleTypeId;
  /** Grid cell of the top-left corner of the module as placed (after rotation). */
  position: GridCell;
  rotation: Rotation;
  /** Placed before its type's ports were put in line (#351): it keeps the ports it had. */
  formerPorts?: true;
}

export interface PlacedPort {
  /** Grid cell the port belongs to. */
  x: number;
  y: number;
  side: Side;
}

const SIDES: Side[] = ["north", "east", "south", "west"];

const OFFSET: Record<Side, GridCell> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

/** The step straight out from a side, as [x, y]: north is up, and y grows downwards. */
export const outward = (side: Side): [number, number] => [OFFSET[side].x, OFFSET[side].y];

function quarterTurns(rotation: Rotation): number {
  return rotation / 90;
}

/** A part's size in cells, in words: "2×3", and a spacecraft's by its length, "1×2". */
export function sizeText(type: ModuleTypeId): string {
  const t: ModuleType = MODULE_TYPES[type];
  return `${t.width}×${t.length ?? t.height}`;
}

/** Width and height in cells once rotated. A spacecraft's, of its cell at the docking port. */
export function sizeOf(placement: Placement): { width: number; height: number } {
  const { width, height } = MODULE_TYPES[placement.type];
  return quarterTurns(placement.rotation) % 2 === 0 ? { width, height } : { width: height, height: width };
}

/**
 * The cells no other module may share. All it covers, but for a spacecraft (#298), only its cell at the docking
 * port: in a station from an older save, the rest of it may overlap something already there.
 */
export const heldCells = (placement: Placement): GridCell[] => ((MODULE_TYPES[placement.type] as ModuleType).length ? [placement.position] : footprintOf(placement));

/** The grid cells a placed module covers. A spacecraft's run out from its docking port, the cell at the port first. */
export function footprintOf(placement: Placement): GridCell[] {
  const length = (MODULE_TYPES[placement.type] as ModuleType).length;
  const dock = length ? portsOf(placement)[0] : undefined;
  if (length && dock) return Array.from({ length }, (_, i) => stepOut({ ...dock, side: opposite(dock.side) }, i));
  const { width, height } = sizeOf(placement);
  const cells: GridCell[] = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      cells.push({ x: placement.position.x + dx, y: placement.position.y + dy });
    }
  }
  return cells;
}

/** A port as placed, with its kind. */
export interface PlacedModulePort extends PlacedPort {
  kind: PortKind;
}

/** A placed module's ports as its type defines them, for rotation 0. */
export function portListOf({ type, formerPorts }: Pick<Placement, "type" | "formerPorts">): readonly Port[] {
  const { ports, formerPorts: former }: ModuleType = MODULE_TYPES[type];
  return (formerPorts && former) || ports;
}

/** A placed module's ports, in grid coordinates. */
export function portsOf(placement: Placement): PlacedModulePort[] {
  return portListOf(placement).map((point) => ({ ...placeEdgePoint(placement, point), kind: point.kind ?? "module" }));
}

/** Where a placed module's hardpoints are, in grid coordinates, in data order. */
export function hardpointPositionsOf(placement: Placement): PlacedPort[] {
  return MODULE_TYPES[placement.type].hardpoints.map((point) => placeEdgePoint(placement, point));
}

/** Turns a point on a module's edge (as defined for rotation 0) into grid coordinates. */
function placeEdgePoint(placement: Placement, point: PortDefinition): PlacedPort {
  const type = MODULE_TYPES[placement.type];
  const turns = quarterTurns(placement.rotation);
  let x: number = point.x;
  let y: number = point.y;
  let w: number = type.width;
  let h: number = type.height;
  // Each clockwise quarter turn maps cell (x, y) of a w x h module to (h - 1 - y, x).
  for (let i = 0; i < turns; i++) {
    [x, y] = [h - 1 - y, x];
    [w, h] = [h, w];
  }
  const side = SIDES[(SIDES.indexOf(point.side) + turns) % 4] as Side;
  return { x: placement.position.x + x, y: placement.position.y + y, side };
}

/** The cell so many steps straight out from a port. */
export function stepOut(port: PlacedPort, steps: number): GridCell {
  const offset = OFFSET[port.side];
  return { x: port.x + offset.x * steps, y: port.y + offset.y * steps };
}

/** The cell a port faces: where a matching port would have to be. */
export const facingCell = (port: PlacedPort): GridCell => stepOut(port, 1);

export function opposite(side: Side): Side {
  return SIDES[(SIDES.indexOf(side) + 2) % 4] as Side;
}

/** True when two ports sit on neighbouring cells and face each other. */
export function portsAlign(a: PlacedPort, b: PlacedPort): boolean {
  const facing = facingCell(a);
  return facing.x === b.x && facing.y === b.y && b.side === opposite(a.side);
}
