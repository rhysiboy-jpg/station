// How a piece of equipment looks (#107): its shape outside a module and its
// colour, from its primary role, so equipment new to the game but doing an
// existing job is drawn right with no change here. Pure: no Pixi.
import { primaryRole, type EquipmentRole, type EquipmentTypeId } from "../sim";
import { network } from "./palette";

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
