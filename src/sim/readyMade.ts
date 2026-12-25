// The ready-made station (#362) behind the Title screen until a player has one of their own: what they could build.
// Authored as data and put together by the same commands a player builds with, so it keeps to every rule they do.
// It works too: once its batteries have charged it runs with nothing short, too hot or stale (readyMade.test.ts).
//
// Its layout is the lesson. Two trusses of wings carry the power, with radiators beside the core. A trunk of core
// nodes passes on half as much again as a corridor would, and the far end has wings of its own on the mast. The
// greenhouse, which runs hot, is next to the lab and life support, whose radiators cool it; the Centrifuge, whose
// spin disturbs a lab, is at the other end from it.
import { applyCommand, type Command } from "./commands";
import type { EquipmentTypeId, ModuleTypeId } from "./content";
import type { Rotation } from "./geometry";
import { createStation, type ModuleId, type Station } from "./station";

interface Part {
  module: ModuleTypeId;
  at: readonly [x: number, y: number];
  turned?: Rotation;
  /** What's in its slots, in order. */
  inside?: readonly EquipmentTypeId[];
  /** What's on its hardpoints, in order; null leaves one empty. */
  outside?: readonly (EquipmentTypeId | null)[];
  crew?: number;
}

const four = (equipment: EquipmentTypeId): EquipmentTypeId[] => Array<EquipmentTypeId>(4).fill(equipment);
const node = (y: number): Part => ({ module: "core-node", at: [0, y], inside: ["battery"] });

/** Every part but the core node a station starts from, each joined to one before it. */
const PARTS: readonly Part[] = [
  // The truss, wings at its ends and radiators nearer the core.
  { module: "truss", at: [1, 0], turned: 90, outside: four("radiator") },
  { module: "truss", at: [-3, 0], turned: 90, outside: four("radiator") },
  { module: "truss", at: [4, 0], turned: 90, outside: four("solar-panel") },
  { module: "truss", at: [-6, 0], turned: 90, outside: four("solar-panel") },
  // Up: life support, then the lab across from the greenhouse, two ships, and the mast.
  { module: "life-support", at: [0, -2], inside: ["oxygen-generator", "water-recycler", "battery"], outside: ["radiator"] },
  node(-3),
  { module: "lab", at: [-2, -4], turned: 270, inside: ["lab-rack", "lab-rack", "battery", "data-storage"], outside: ["radiator"], crew: 2 },
  { module: "greenhouse", at: [1, -4], turned: 270 },
  node(-4),
  { module: "docking-node", at: [0, -5] },
  { module: "crew-vehicle", at: [1, -5], turned: 180 },
  { module: "crew-vehicle", at: [-1, -5] },
  { module: "truss", at: [0, -8], outside: ["antenna", "antenna", "solar-panel", "solar-panel"] },
  // Down: the airlock, a habitat on each side, and the Centrifuge.
  node(1),
  node(2),
  node(3),
  { module: "airlock", at: [1, 2], turned: 90 },
  { module: "habitat", at: [-3, 3], turned: 90, inside: ["exercise-kit", "battery", "battery", "battery"], outside: ["radiator"], crew: 1 },
  { module: "habitat", at: [1, 3], turned: 90, inside: four("battery"), outside: ["radiator"], crew: 1 },
  { module: "spin-hub", at: [0, 4] },
  { module: "centrifuge-ring", at: [-3, 6] },
];

/** What a player would do to build it, one command at a time. Ids are given out in order, the core node's first. */
function commands(first: ModuleId): Command[] {
  const fitted = (moduleId: ModuleId, kind: "slot" | "hardpoint", list: Part["outside"] = []): Command[] =>
    list.flatMap((equipment, index) => (equipment ? [{ type: "fit", moduleId, mount: { kind, index }, equipment } as const] : []));
  return [
    ...fitted(first, "slot", ["battery"]),
    ...PARTS.flatMap((part, i): Command[] => [
      { type: "place", module: part.module, position: { x: part.at[0], y: part.at[1] }, rotation: part.turned ?? 0 },
      ...fitted(first + 1 + i, "slot", part.inside),
      ...fitted(first + 1 + i, "hardpoint", part.outside),
    ]),
    // Crew last: they need somewhere to sleep first.
    ...PARTS.flatMap((part, i): Command[] => (part.crew ? [{ type: "crew", moduleId: first + 1 + i, headcount: part.crew }] : [])),
  ];
}

/** Builds it. A rule that refuses a part of it is a mistake in the list above. */
export function readyMadeStation(): Station {
  const start = createStation();
  return commands(start.modules[0]!.id).reduce((station, command) => {
    const result = applyCommand(station, command);
    if (!result.ok) throw new Error(`The ready-made station breaks a rule: ${JSON.stringify(command)}: ${result.message}`);
    return result.station;
  }, start);
}
