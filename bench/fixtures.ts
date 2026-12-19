// Rebuilds the sandbox fixtures: `npm run bench:fixtures`. Only needed if
// content changes make the stored ones fail to load.
import { writeFileSync } from "node:fs";
import { saveStation } from "../src/sim";
import { fixturePath, generateSandbox } from "./stations";

for (const n of [25, 50, 100]) {
  const s = generateSandbox(n);
  writeFileSync(fixturePath(`sandbox${n}.json`), saveStation(s));
  console.log(`sandbox${n}.json: ${s.modules.length} modules`);
}
