// Pieces of equipment in the cargo hold keep their wear (#230): one taken off goes in with its wear, and an
// install takes the least worn piece of its type. The hold counts pieces by type; `worn` lists the wear of
// those that have any, and the rest are unworn.
import type { EquipmentTypeId } from "./content";
import type { CargoHold } from "./campaign";

type Held = Pick<CargoHold, "equipment" | "worn">;

/** The wear of each piece of a type in the hold, least worn first (0 for an unworn one). */
export function heldPieces(cargo: Held, id: EquipmentTypeId): number[] {
  const count = cargo.equipment[id] ?? 0;
  const worn = [...(cargo.worn?.[id] ?? [])].sort((a, b) => a - b);
  // Should the count fall below the worn pieces listed, the least worn are the ones kept.
  return [...Array<number>(Math.max(0, count - worn.length)).fill(0), ...worn].slice(0, count);
}

/** The hold with this type's pieces set to these wears. */
function withPieces<C extends Held>(cargo: C, id: EquipmentTypeId, pieces: number[]): C {
  const worn = pieces.filter((w) => w > 0).sort((a, b) => a - b);
  const { [id]: _old, ...others } = cargo.worn ?? {};
  const all: Partial<Record<EquipmentTypeId, number[]>> = worn.length > 0 ? { ...others, [id]: worn } : others;
  const { worn: _w, ...rest } = cargo;
  return { ...rest, equipment: { ...cargo.equipment, [id]: pieces.length }, ...(Object.keys(all).length > 0 ? { worn: all } : {}) } as C;
}

/** Takes a piece of a type out of the hold: the least worn, for an install, or the most, for a service. */
export function takePiece<C extends Held>(cargo: C, id: EquipmentTypeId, which: "least" | "most" = "least"): { cargo: C; wear: number } {
  const pieces = heldPieces(cargo, id);
  if (pieces.length === 0) return { cargo, wear: 0 };
  const wear = (which === "least" ? pieces[0] : pieces[pieces.length - 1]) ?? 0;
  const left = which === "least" ? pieces.slice(1) : pieces.slice(0, -1);
  return { cargo: withPieces(cargo, id, left), wear };
}

/** Puts a piece of a type into the hold, with its wear. */
export function putPiece<C extends Held>(cargo: C, id: EquipmentTypeId, wear = 0): C {
  return withPieces(cargo, id, [...heldPieces(cargo, id), wear]);
}

/** The hold without its list of worn pieces, for replacing it with another. */
export function withoutWorn<C extends Held>(cargo: C): Omit<C, "worn"> {
  const { worn: _worn, ...rest } = cargo;
  return rest;
}
