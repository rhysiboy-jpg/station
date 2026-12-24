// How a module looks as hardware in the Illustrated look (#268): its
// silhouette, what's inside and its colours, from its kind, size, role and ports. Pure:
// no Pixi, so it's tested directly and a new module gets a look with no art.
import { isSpacecraft, MODULE_TYPES, primaryRole, type ModuleType, type ModuleTypeId } from "../sim";
import { hardware } from "./palette";

export type Silhouette =
  /** A pressurised hull in thermal blanket. */
  | "hull"
  /** A soft hull, carried on one port (the Expandable module). */
  | "expandable"
  /** A long spinning ring, drawn edge-on with a curved rim (the Centrifuge ring). */
  | "rim"
  /** Open lattice: structure that holds no air (the Truss segment). */
  | "lattice"
  /** Racks of computers on a frame, unpressurised but powered (the Control centre). */
  | "cabinet"
  /** A spacecraft: a closed hull, drawn by its own look (spacecraftLook.ts, #271). */
  | "craft";

/** What the cutaway shows inside a module, or on its frame. Its slots' racks are always shown. */
export type ModuleDetail =
  /** Window ports in the hull. */
  | "windows"
  /** Somewhere to sleep, one a bed: sleeping bags on the wall, or ordinary beds in the ring. */
  | "bunks"
  /** A food station on the wall (#331). */
  | "food-station"
  /** Racks of computers with screens (the Control centre). */
  | "rack-bay"
  /** A glovebox bench for experiments (the Lab). */
  | "glovebox"
  | "tanks"
  | "pipes"
  /** Beds of plants under grow lights. */
  | "planters"
  /** A fabricator, and tools on a panel. */
  | "workbench"
  /** Arrivals screens, foot loops to wait at and luggage (the Spaceport, #332). */
  | "arrivals"
  | "docking-adapters"
  | "bearing"
  /** Cargo strapped to the wall, where there's nothing else (#332). */
  | "bags"
  /** A hatch to space, and suits by it. */
  | "outer-hatch"
  | "handrails";

export interface ModuleLook {
  silhouette: Silhouette;
  /** Drawn in this order. */
  details: ModuleDetail[];
  /** The hull, its trim (seams, frames, fittings), its room's floor (#329), and the light it shows, if any. What has no room to look into, structure and spacecraft, has no floor. */
  colours: { hull: number; trim: number; room?: number; glow?: number };
}

/** The longest side a module has before it counts as a ring rather than a hub. */
const RING_LENGTH = 5;

export function moduleLook(id: ModuleTypeId): ModuleLook {
  const type: ModuleType = MODULE_TYPES[id];
  const docking = type.ports.filter((p) => p.kind === "docking").length;
  const spin = type.ports.some((p) => p.kind === "spin");
  const roles = (type.builtIn ?? []).map(primaryRole);
  const length = Math.max(type.width, type.height);

  // Closed, so nothing inside it shows.
  if (isSpacecraft(id)) return { silhouette: "craft", details: [], colours: { hull: type.pressurised ? hardware.blanket : hardware.steel, trim: hardware.blanketShade } };
  if (!type.pressurised) {
    // Structure draws nothing of its own; a powered frame holds racks.
    if (type.draw === 0) return { silhouette: "lattice", details: [], colours: { hull: hardware.grey, trim: hardware.steel } };
    return { silhouette: "cabinet", details: ["rack-bay"], colours: { hull: hardware.steel, trim: hardware.grey, glow: hardware.windowLight } };
  }

  const silhouette: Silhouette = spin && length >= RING_LENGTH ? "rim" : type.ports.length === 1 ? "expandable" : "hull";
  const details: ModuleDetail[] = [];
  let glow: number | undefined;
  if (type.beds > 0) {
    details.push("windows");
    details.push("bunks");
    if (silhouette !== "rim") details.push("food-station");
    glow = hardware.windowLight;
  }
  if (roles.includes("grows-food")) {
    details.push("planters");
    glow = hardware.growGlow;
  } else if (roles.includes("makes-spares")) details.push("workbench");
  else if (type.waterTank > 0 && type.beds === 0) details.push("tanks", "pipes");
  else if (type.slots >= 2 && type.beds === 0 && silhouette === "hull") details.push("glovebox");
  if (docking >= 3) details.push("arrivals");
  else if (docking > 0) details.push("docking-adapters");
  if (spin && silhouette !== "rim") details.push("bearing");
  if (type.airlock && type.ports.length <= 2) details.push("outer-hatch");
  // A way through and nothing else: handrails along its length.
  if (details.length === 0 && type.slots === 0 && length >= 3) details.push("handrails", "bags");
  if (docking > 0 && docking < 3 && type.slots === 0) details.push("bags");
  return { silhouette, details, colours: { hull: hardware.blanket, trim: hardware.blanketShade, room: roomColour(silhouette, details), ...(glow ? { glow } : {}) } };
}

/**
 * A room's floor colour, from what it's for (#329): the first of these it has.
 * Ways through are plain grey, so the working rooms stand out.
 */
function roomColour(silhouette: Silhouette, details: ModuleDetail[]): number {
  const kinds: [ModuleDetail, number][] = [
    ["bunks", hardware.roomLiving],
    ["glovebox", hardware.roomScience],
    ["planters", hardware.roomGrowing],
    ["workbench", hardware.roomMaking],
    ["tanks", hardware.roomPlumbing],
    ["arrivals", hardware.roomArrivals],
    ["outer-hatch", hardware.roomAirlock],
  ];
  return kinds.find(([detail]) => details.includes(detail))?.[1] ?? (silhouette === "expandable" ? hardware.roomFabric : hardware.roomPlain);
}
