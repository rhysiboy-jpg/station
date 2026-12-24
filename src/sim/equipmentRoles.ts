// What a piece of Equipment does (#107), worked out from its figures: one with
// sunlight power makes power, one with heat rejection rejects heat, and so on.
// Nothing names a role twice: a new piece of equipment with `solar` is a power
// maker without anyone saying so. The view draws and colours equipment by its
// primary role, and the sim counts it by role, so neither branches on names.
import { EQUIPMENT_TYPES, type EquipmentType, type EquipmentTypeId } from "./content";

export type EquipmentRole =
  | "makes-power"
  | "stores-power"
  | "rejects-heat"
  | "makes-air"
  | "recycles-water"
  | "makes-data"
  | "sends-data"
  | "stores-data"
  | "protects"
  | "answers-disinformation"
  | "grows-food"
  | "makes-spares"
  | "keeps-fit";

/** Each role and the figure that gives it, in order of precedence: the first a piece of equipment has is its primary role. */
const ROLE_FIGURES: [EquipmentRole, keyof EquipmentType][] = [
  ["makes-power", "solar"],
  ["stores-power", "storage"],
  ["rejects-heat", "rejects"],
  ["makes-air", "oxygenPerDay"],
  ["recycles-water", "recovery"],
  ["makes-data", "dataPerHour"],
  ["sends-data", "downlinkPerHour"],
  ["stores-data", "dataStorage"],
  ["protects", "shields"],
  ["answers-disinformation", "answersDisinformation"],
  ["grows-food", "foodPerOrbit"],
  ["makes-spares", "sparesPerOrbit"],
  ["keeps-fit", "exercisesCrew"],
];

/** Everything a type of equipment does, primary role first. */
export function rolesOf(type: EquipmentType): EquipmentRole[] {
  return ROLE_FIGURES.filter(([, figure]) => (type[figure] as number | undefined) !== undefined).map(([role]) => role);
}

/** What a piece of equipment mainly does: it decides how it's drawn. */
export const primaryRole = (id: EquipmentTypeId): EquipmentRole | undefined => rolesOf(EQUIPMENT_TYPES[id]).at(0);

/** Whether what's in a slot is a rack that makes data, which is where an experiment runs. */
export const makesData = (id: EquipmentTypeId | null | undefined): boolean => !!id && does(id, "makes-data");

/** Whether a piece of equipment does this. */
export const does = (id: EquipmentTypeId, role: EquipmentRole): boolean => rolesOf(EQUIPMENT_TYPES[id]).includes(role);
