// How a piece of equipment looks (#107): its shape outside a module and its
// colour, from its primary role, so equipment new to the game but doing an
// existing job is drawn right with no change here. Pure: no Pixi. In the
// Illustrated look (#269), equipment is hardware, and its state follows the
// station's readings.
import { EQUIPMENT_TYPES, primaryRole, type EquipmentRole, type EquipmentType, type EquipmentTypeId } from "../sim";
import { hardware, network } from "./palette";

export interface EquipmentLook {
  /** Outside a module: solar wings, radiator fins, or a dish. */
  shape: "panel" | "fins" | "dish" | "plate";
  colour: number;
}

/** Each role's colour: the network it serves, or a shade of it for storage and sending. */
const ROLE_COLOUR: Record<EquipmentRole, number> = {
  "makes-power": network.power,
  "stores-power": 0x9be9ff,
  "rejects-heat": network.heat,
  "makes-air": network.air,
  "recycles-water": network.water,
  "makes-data": network.data,
  "stores-data": 0xa46cf0,
  "sends-data": 0xdcc2ff,
  // Shielding (#157) serves no network: a plain hull grey.
  protects: 0xb8c2cf,
  // The Open-data antenna (#202): a lime dish, for the public; gold sat too close to the warning yellow (R4, #227).
  "answers-disinformation": 0x9fe35a,
  // Grow lights (#237): the violet-pink of horticultural LEDs, inside a Greenhouse.
  "grows-food": 0xe07bd8,
  // The fabricator (#239): machine-tool teal (copper sat too close to the warning yellow, R4).
  "makes-spares": 0x5fb3b3,
  // The Exercise kit (#254): a pale gym-mat sand, too grey to read as a warning (R4).
  "keeps-fit": 0xd9c9b0,
};

export function equipmentLook(id: EquipmentTypeId): EquipmentLook {
  const role = primaryRole(id);
  return {
    shape: role === "makes-power" ? "panel" : role === "rejects-heat" ? "fins" : role === "protects" ? "plate" : "dish",
    colour: role ? ROLE_COLOUR[role] : network.data,
  };
}

/**
 * Equipment as hardware in the Illustrated look (#269): its shape, and its
 * colours clear of the reserved ones. Outside a module, the shape its primary
 * role gives it; inside, a rack or box face with a light.
 */
export interface HardwareLook {
  shape: EquipmentLook["shape"] | "rack";
  /**
   * What tells it from others of its shape. Outside: a Prototype panel or
   * radiator that rolls or folds out, a flat array rather than a dish, a dish
   * across two hardpoints. Inside: what the rack's face shows.
   */
  style?: "roll-out" | "array" | "wide" | RackFace;
  body: number;
  trim: number;
  /** The light it shows when working: a radiator's glow, a rack's lamp. */
  light?: number;
  /** A better version of a piece that does the same job: framed, so the two can be told apart (#333). */
  improved?: boolean;
}

/** Whether an earlier piece inside a module does this one's job: this is the better version of it. */
function improves(id: EquipmentTypeId): boolean {
  const inside = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((e) => EQUIPMENT_TYPES[e].mount === "internal");
  return inside.find((e) => primaryRole(e) === primaryRole(id)) !== id;
}

/** Battery cells, an air fan, a water drum, experiment drawers, storage blades, a treadmill, a print bed, grow lights, or a plain box. */
export type RackFace = "cells" | "vents" | "drum" | "drawers" | "blades" | "treadmill" | "fabricator" | "lamps" | "box";

const FACE: Partial<Record<EquipmentRole, RackFace>> = {
  "stores-power": "cells",
  "makes-air": "vents",
  "recycles-water": "drum",
  "makes-data": "drawers",
  "stores-data": "blades",
  "keeps-fit": "treadmill",
  "makes-spares": "fabricator",
  "grows-food": "lamps",
};

export function hardwareLook(id: EquipmentTypeId): HardwareLook {
  const type = EQUIPMENT_TYPES[id] as EquipmentType;
  const role = primaryRole(id);
  if (type.mount === "internal") return { shape: "rack", style: (role && FACE[role]) ?? "box", body: role === "makes-spares" ? hardware.panel : hardware.rackFace, trim: hardware.grey, light: hardware.rackLight, ...(improves(id) ? { improved: true } : {}) };
  const { shape } = equipmentLook(id);
  const rolled = type.prototype ? { style: "roll-out" as const } : {};
  if (shape === "panel") return { shape, ...rolled, body: hardware.solarCell, trim: hardware.grey };
  if (shape === "fins") return { shape, ...rolled, body: hardware.radiatorPanel, trim: hardware.grey, light: hardware.radiatorGlow };
  if (shape === "plate") return { shape, body: hardware.grey, trim: hardware.steel };
  const style = type.spans === 2 ? { style: "wide" as const } : role === "answers-disinformation" ? { style: "array" as const } : {};
  return { shape, ...style, body: hardware.blanket, trim: hardware.steel };
}

/**
 * How a piece of equipment is working now, for the Illustrated look (#269):
 * all from the station's readings, never from timers that touch the
 * simulation.
 */
export interface EquipmentState {
  /** A solar panel turning to the sun: how face-on it is to the view (0.2 edge-on to 1), and how lit (0 dark to 1). */
  panel?: { face: number; lit: number };
  /** A radiator: how brightly it glows, 0 to 1, with the share of its heat network's capacity in use. */
  glow?: number;
  /** A piece inside a module: a lab rack at work blinks, one powered but untended or any other running piece is lit, and one not running is dark. */
  light?: "blinking" | "on" | "off";
}

/**
 * A solar panel at this point in the orbit (0 to 1), with this much of the
 * view in night: it turns once an orbit to face the sun, so from above it
 * swings between face-on and edge-on, and it's dark in Eclipse.
 */
export function panelState(progress: number, night: number): NonNullable<EquipmentState["panel"]> {
  return { face: 0.2 + 0.8 * Math.abs(Math.cos(2 * Math.PI * progress)), lit: 1 - night };
}

/** A running radiator's glow from its heat network's load and the capacity of the radiators on it. */
export function radiatorGlow(load: number, capacity: number, running: boolean): number {
  if (!running || capacity <= 0) return 0;
  return Math.min(1, Math.max(0, load / capacity));
}

/** A lab rack's light blinks on and off every few ticks while it works: from the clock, so it holds still when paused. */
export const blinkOn = (tick: number): boolean => Math.floor(tick / 3) % 2 === 0;
