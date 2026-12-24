// The cooling loop's fair share in fewer solves (#278): a share that fits,
// solved from no flow, isn't solved again to read who is held there. It must
// reach exactly what solving twice did: the same heat shed by every module,
// connection flows and bottlenecks, and the same temperatures ticks later.
import { describe, expect, it } from "vitest";
import { BENCH_STATIONS, generateSandbox, loadFixture } from "../../bench/stations";
import { heatFlows } from "./heat";
import { powerOf } from "./power";
import { advance } from "./simulation";
import { solvingAfresh } from "./solving.testkit";
import type { Station } from "./station";

/** Both ways' answers for this station, each worked out on its own copy so nothing remembered is shared. */
function bothWays(station: Station) {
  const answers = () => {
    const s = structuredClone(station);
    return { report: heatFlows(s, powerOf(s)), later: advance(structuredClone(station), 5).temperature };
  };
  return { fast: answers(), slow: solvingAfresh(answers) };
}

/** The station as it is, and hotter everywhere, so the loop can't keep up and modules are held at shares. */
const moments = (s: Station): Station[] => [
  s,
  { ...s, temperature: Object.fromEntries(s.modules.map((m) => [m.id, (s.temperature[m.id] ?? 21) + 30])) },
];

describe("the fair share in fewer solves (#278)", () => {
  it.each(BENCH_STATIONS.map((b) => b.file))("agrees with solving twice on the bench station %s", (file) => {
    for (const s of [loadFixture(file), advance(loadFixture(file), 40)].flatMap(moments)) {
      const { fast, slow } = bothWays(s);
      expect(fast).toEqual(slow);
    }
  });

  it("agrees with solving twice on generated stations", () => {
    let short = 0;
    for (const size of [10, 20, 40]) {
      for (let seed = 1; seed <= 4; seed++) {
        for (const s of moments(advance(generateSandbox(size, seed), 10))) {
          const { fast, slow } = bothWays(s);
          expect(fast).toEqual(slow);
          if (Object.values(fast.report.modules).some((m) => m.made - m.removed > 0.05)) short++;
        }
      }
    }
    // Many of them can't cool everything, so the two ways have something to differ on.
    expect(short).toBeGreaterThan(10);
  });
});
