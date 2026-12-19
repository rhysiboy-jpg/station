// Spike: advance one station for a profile.
// `node --cpu-prof node_modules/vite-node/vite-node.mjs bench/prof.ts <fixture or path> [ticks]`
import { readFileSync } from "node:fs";
import { advance, loadStation } from "../src/sim";
import { loadFixture } from "./stations";

const file = process.argv[2] ?? "sandbox100.json";
const ticks = Number(process.argv[3] ?? 600);
const load = () => {
  const r = loadStation(readFileSync(file, "utf8"));
  if (!r.ok) throw new Error(r.message);
  return r.station;
};
const station = file.includes("/") ? load() : loadFixture(file);
advance(station, 60);
const t0 = performance.now();
advance(station, ticks);
console.log(`${file}: ${station.modules.length} modules, ${((performance.now() - t0) / ticks).toFixed(3)} ms/tick`);
