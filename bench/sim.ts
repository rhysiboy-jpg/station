// The sim benchmark: `npm run bench`. Milliseconds per tick for each bench
// station, advancing from its save. The median of several runs, after a
// warm-up run, so one slow run doesn't skew it.
import { advance } from "../src/sim";
import { BENCH_STATIONS, loadFixture } from "./stations";

const RUNS = 5;
const TICKS = 600; // half an orbit

for (const b of BENCH_STATIONS) {
  const station = loadFixture(b.file);
  advance(station, TICKS);
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    advance(station, TICKS);
    times.push((performance.now() - t0) / TICKS);
  }
  times.sort((a, z) => a - z);
  const median = times[Math.floor(times.length / 2)] as number;
  console.log(`${b.name.padEnd(12)} ${String(station.modules.length).padStart(3)} modules  ${median.toFixed(3)} ms/tick  (${RUNS} runs of ${TICKS} ticks, min ${(times[0] as number).toFixed(3)})`);
}
