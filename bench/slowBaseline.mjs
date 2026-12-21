// The slow playthrough's results kept from main (bench/slow-baseline.txt), so a
// change can be shown to leave balance and pacing alone without running main
// again. Each line is one slow test and what it printed, sorted, since the
// test files finish in any order.
//
//   npm run test:slow:compare           run the slow tests, then compare with the baseline
//   npm run test:slow:baseline          run them and keep the results as the new baseline
//   ... -- --from <log>                 read an earlier `npm run test:slow` log instead of running
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const BASELINE = new URL("./slow-baseline.txt", import.meta.url);
const args = process.argv.slice(2);
const update = args.includes("--update");
const fromAt = args.indexOf("--from");

let log;
if (fromAt >= 0) log = readFileSync(args[fromAt + 1], "utf8");
else {
  const run = spawnSync("npx", ["vitest", "run", "slow.test"], { env: { ...process.env, SLOW: "1" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  log = `${run.stdout}\n${run.stderr}`;
  if (run.status !== 0) {
    process.stdout.write(log);
    console.error("The slow tests failed.");
    process.exit(1);
  }
}

/** "file > test: what it printed", one a line, sorted. */
function results(text) {
  const lines = text.replace(/\x1b\[[0-9;]*m/g, "").split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const head = /^stdout \| (.+)$/.exec(lines[i]);
    if (!head) continue;
    for (let j = i + 1; j < lines.length && lines[j].trim() !== ""; j++) out.push(`${head[1]}: ${lines[j].trim()}`);
  }
  return out.sort();
}

const now = results(log);
if (now.length === 0) {
  console.error("No results found in the slow tests' output.");
  process.exit(1);
}
if (update) {
  writeFileSync(BASELINE, `${now.join("\n")}\n`);
  console.log(`Kept ${now.length} results as the slow baseline.`);
  process.exit(0);
}
const before = readFileSync(BASELINE, "utf8").trim().split("\n");
const gone = before.filter((l) => !now.includes(l));
const added = now.filter((l) => !before.includes(l));
if (gone.length === 0 && added.length === 0) {
  console.log(`Identical to the slow baseline: ${now.length} results.`);
  process.exit(0);
}
for (const l of gone) console.log(`- ${l}`);
for (const l of added) console.log(`+ ${l}`);
console.log(`Different from the slow baseline: ${gone.length} results changed. If that's intended, run npm run test:slow:baseline and commit bench/slow-baseline.txt with the change.`);
process.exit(1);
