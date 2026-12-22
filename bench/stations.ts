// The stations the benchmark measures: the chapter 5 save (6 modules), seed 1's
// playthrough after Free play (10 modules), and sandbox stations of 25, 50 and 100 modules built by a seeded generator. The
// sandbox ones are stored as fixtures so the baseline always measures the
// same stations; `npm run bench:fixtures` rebuilds them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  applyCommand,
  createStation,
  EQUIPMENT_TYPES,
  hardpointsOf,
  loadStation,
  MODULE_TYPES,
  type EquipmentTypeId,
  type ModuleTypeId,
  type Station,
} from "../src/sim";

export interface BenchStation {
  name: string;
  file: string;
  /** How the game is started before the save is imported, in the browser. */
  mode: "Campaign" | "Sandbox";
  modules: number;
}

export const BENCH_STATIONS: readonly BenchStation[] = [
  { name: "chapter 5", file: "chapter5.json", mode: "Campaign", modules: 6 },
  { name: "free play", file: "freeplay.json", mode: "Campaign", modules: 10 },
  { name: "sandbox 25", file: "sandbox25.json", mode: "Sandbox", modules: 25 },
  { name: "sandbox 50", file: "sandbox50.json", mode: "Sandbox", modules: 50 },
  { name: "sandbox 100", file: "sandbox100.json", mode: "Sandbox", modules: 100 },
];

export const fixturePath = (file: string): string => fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url));

export function loadFixture(file: string): Station {
  const r = loadStation(readFileSync(fixturePath(file), "utf8"));
  if (!r.ok) throw new Error(`${file} didn't load: ${r.message}`);
  return r.station;
}

/** A sandbox station of `target` modules placed at random, every slot and hardpoint fitted where it'll go, a crew member wherever there's room. */
export function generateSandbox(target: number, seed = 7, span = target > 50 ? 44 : 30): Station {
  let s: Station = createStation();
  let state = seed;
  const rnd = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const types = (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter((t) => t !== "cargo-ship" && t !== "crew-vehicle" && t !== "tourist-ship");
  for (let i = 0; i < 40000 && s.modules.length < target; i++) {
    const r = applyCommand(s, {
      type: "place",
      module: types[Math.floor(rnd() * types.length)] as ModuleTypeId,
      position: { x: Math.floor(rnd() * span) - span / 2, y: Math.floor(rnd() * span) - span / 2 },
      rotation: (Math.floor(rnd() * 4) * 90) as 0,
    });
    if (r.ok) s = r.station;
  }
  const equipment = Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[];
  const pick = () => equipment[Math.floor(rnd() * equipment.length)] as EquipmentTypeId;
  for (const { id } of [...s.modules]) {
    const m = () => s.modules.find((x) => x.id === id) as Station["modules"][number];
    for (let slot = 0; slot < MODULE_TYPES[m().type].slots; slot++) {
      for (let k = 0; k < 4; k++) {
        const r = applyCommand(s, { type: "fit", moduleId: id, mount: { kind: "slot", index: slot }, equipment: pick() });
        if (r.ok) {
          s = r.station;
          break;
        }
      }
    }
    for (const h of hardpointsOf(s, m())) {
      for (let k = 0; k < 4; k++) {
        const r = applyCommand(s, { type: "fit", moduleId: id, mount: { kind: "hardpoint", index: h.index }, equipment: pick() });
        if (r.ok) {
          s = r.station;
          break;
        }
      }
    }
    if (MODULE_TYPES[m().type].maxCrew > 0) {
      const r = applyCommand(s, { type: "crew", moduleId: id, headcount: 1 });
      if (r.ok) s = r.station;
    }
  }
  return s;
}
