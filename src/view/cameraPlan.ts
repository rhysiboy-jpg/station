// Camera mode's plan (#342): the station as a list of 3D parts, each with what it is, where it is, how it's
// turned, its colours and whether it's lit. Pure: no Three.js, so it's tested directly, and the drawing
// (cameraView.ts) only reads it. It reads the station and never changes it.
//
// One unit is one grid cell. x runs across the grid and z down it, as on the screen; y is up, away from Earth.
import { connectionsOf, footprintOf, hardpointsOf, isSpacecraft, lengthOnHardpoint, MODULE_TYPES, opposite, outward, portsOf, spanPartner, type EquipmentType, EQUIPMENT_TYPES, type EquipmentTypeId, type MissionPatch, type ModuleType, type ModuleTypeId, type PlacedPort, type Rotation, type Side, type Station } from "../sim";
import { hardwareLook, type HardwareLook } from "./equipmentLook";
import { equipmentStates, mountId } from "./equipmentState";
import { moduleLook, type Silhouette } from "./moduleLook";
import { hardware } from "./palette";
import { spacecraftLook, type SpacecraftKind } from "./spacecraftLook";

export interface ModulePart {
  id: number;
  type: ModuleTypeId;
  silhouette: Silhouette;
  /** Its middle. */
  x: number;
  z: number;
  /** Its size in cells before it's turned. */
  width: number;
  depth: number;
  /** Degrees clockwise, seen from above. */
  turn: Rotation;
  /** How far it reaches above and below its middle. */
  reach: number;
  colours: { hull: number; trim: number; band: number; light: number };
  /** Its windows and lamps are on: not when it's Offline. */
  lit: boolean;
  /** A spacecraft: its kind, and its docking port's edge, facing the way it lies out from there. */
  craft?: { kind: SpacecraftKind; from: EdgePart };
  /** It carries the Mission patch: one of the station's own hulls, and the mission's own crew spacecraft. */
  patch?: MissionPatch;
}

/** A piece of equipment outside a module, on the edge it's fixed to and facing out. */
export interface EquipmentPart {
  /** Its module and hardpoint, as `mountId` names them. */
  id: string;
  type: EquipmentTypeId;
  look: HardwareLook;
  at: EdgePart;
  /** How many cells out it reaches (#352): as long as the game draws it. */
  length: number;
  /** The other hardpoint of a piece across two. */
  partner?: EdgePart;
  /** A solar panel's lean from flat, in radians, as it turns to the sun: 0 when it's flat, and never quite on edge. */
  lean: number;
  /** How brightly a radiator glows with the heat it dumps, 0 to 1. */
  glow: number;
}

/** Where two modules meet, or a port with nothing on it: the middle of the edge, and the way out through it. */
export interface EdgePart {
  x: number;
  z: number;
  side: Side;
}

export interface CameraPlan {
  modules: ModulePart[];
  equipment: EquipmentPart[];
  /** One for each Connection. `truss`: it's a Truss joint, a solid bar and not a way through. */
  joins: (EdgePart & { truss: boolean })[];
  /** Ports with nothing on them. */
  ports: (EdgePart & { docking: boolean; truss: boolean })[];
  /** The middle of the station, and how far its parts reach from there. */
  centre: { x: number; z: number };
  radius: number;
}

const edgeOf = (p: PlacedPort): EdgePart => {
  const [ox, oz] = outward(p.side);
  return { x: p.x + 0.5 + ox / 2, z: p.y + 0.5 + oz / 2, side: p.side };
};
const portName = (moduleId: number, p: PlacedPort): string => `${moduleId}:${p.x},${p.y},${p.side}`;

export function cameraPlan(station: Station): CameraPlan {
  const offline = new Set(station.offline);
  const patched = patchedHull(station);
  const modules = station.modules.map((m): ModulePart => {
    const type: ModuleType = MODULE_TYPES[m.type];
    const look = moduleLook(m.type);
    const cells = footprintOf(m);
    const middle = (at: number[]) => (Math.min(...at) + Math.max(...at) + 1) / 2;
    // A spacecraft is as long as its look, not its one cell at the docking port.
    const craft = spacecraftLook(station, m);
    const dock = portsOf(m)[0]!;
    const patch = m.id === patched ? station.mission : craft?.patch;
    const [width, depth] = isSpacecraft(m.type) ? [type.length ?? type.width, type.height] : [type.width, type.height];
    return {
      id: m.id,
      type: m.type,
      silhouette: look.silhouette,
      x: middle(cells.map((c) => c.x)),
      z: middle(cells.map((c) => c.y)),
      width,
      depth,
      turn: m.rotation,
      // The ring is seen edge-on in the game: in 3D it's a whole wheel.
      reach: (look.silhouette === "rim" ? Math.max(width, depth) : Math.min(width, depth)) / 2,
      colours: { hull: look.colours.hull, trim: look.colours.trim, band: look.colours.room ?? look.colours.trim, light: look.colours.glow ?? hardware.windowLight },
      lit: !offline.has(m.id),
      ...(craft ? { craft: { kind: craft.kind, from: { ...edgeOf(dock), side: opposite(dock.side) } } } : {}),
      ...(patch ? { patch } : {}),
    };
  });

  // Day or night is the sunlight's business here, so the panels are read as they'd be by day.
  const states = equipmentStates(station, 0);
  const equipment = station.modules.flatMap((m) => {
    const places = hardpointsOf(station, m);
    return places.flatMap((h): EquipmentPart[] => {
      if (!h.equipment) return [];
      const other = (EQUIPMENT_TYPES[h.equipment] as EquipmentType).spans === 2 ? spanPartner(m, h.index) : undefined;
      const id = mountId(m.id, "hardpoint", h.index);
      const state = states[id];
      return [{ id, type: h.equipment, look: hardwareLook(h.equipment), at: edgeOf(h), length: lengthOnHardpoint(m, h.index, h.equipment), ...(other === undefined ? {} : { partner: edgeOf(places[other]!) }), lean: Math.acos(state?.panel?.face ?? 1), glow: state?.glow ?? 0 }];
    });
  });

  const structure = new Map(station.modules.map((m) => [m.id, !MODULE_TYPES[m.type].pressurised]));
  const connections = connectionsOf(station);
  const joined = new Set(connections.flatMap(({ a, b }) => [portName(a.moduleId, a.port), portName(b.moduleId, b.port)]));
  const joins = connections.map(({ a, b }) => ({ ...edgeOf(a.port), truss: structure.get(a.moduleId) === true || structure.get(b.moduleId) === true }));
  const ports = station.modules.flatMap((m) =>
    portsOf(m)
      .filter((p) => !joined.has(portName(m.id, p)))
      .map((p) => ({ ...edgeOf(p), docking: p.kind === "docking", truss: structure.get(m.id) === true })),
  );

  const outside = equipment.flatMap((e) => equipmentCells(e));
  const xs = [...modules.flatMap((m) => footprintSpan(m).x), ...outside.flatMap((c) => [c.x - 0.5, c.x + 0.5])];
  const zs = [...modules.flatMap((m) => footprintSpan(m).z), ...outside.flatMap((c) => [c.z - 0.5, c.z + 0.5])];
  const centre = modules.length > 0 ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 } : { x: 0, z: 0 };
  const far = outside.map((c) => Math.hypot(Math.abs(c.x - centre.x) + 0.5, Math.abs(c.z - centre.z) + 0.5));
  const radius = Math.max(1, ...far, ...modules.flatMap((m) => footprintSpan(m).x.flatMap((x) => footprintSpan(m).z.map((z) => Math.hypot(x - centre.x, z - centre.z, m.reach)))));
  return { modules, equipment, joins, ports, centre, radius };
}

/** The middles of the cells a piece of equipment takes up. */
export const equipmentCells = (e: Pick<EquipmentPart, "at" | "partner" | "length">): { x: number; z: number }[] => {
  const out = ({ x, z, side }: EdgePart, i: number) => ({ x: x + outward(side)[0] * (i + 0.5), z: z + outward(side)[1] * (i + 0.5) });
  return [...Array.from({ length: e.length }, (_, i) => out(e.at, i)), ...(e.partner ? [out(e.partner, 0)] : [])];
};

/** Which of the station's own hulls carries the Mission patch: its biggest, and of those the first. */
function patchedHull(station: Station): number | undefined {
  const size = (type: ModuleTypeId) => MODULE_TYPES[type].width * MODULE_TYPES[type].height;
  const hulls = station.modules.filter((m) => moduleLook(m.type).silhouette === "hull");
  return hulls.reduce<(typeof hulls)[number] | undefined>((best, m) => (best && size(best.type) >= size(m.type) ? best : m), undefined)?.id;
}

/** From where to where a module reaches across the grid and down it, as it's turned. */
export function footprintSpan(m: Pick<ModulePart, "x" | "z" | "width" | "depth" | "turn">): { x: [number, number]; z: [number, number] } {
  const [w, d] = m.turn % 180 === 0 ? [m.width, m.depth] : [m.depth, m.width];
  return { x: [m.x - w / 2, m.x + w / 2], z: [m.z - d / 2, m.z + d / 2] };
}
