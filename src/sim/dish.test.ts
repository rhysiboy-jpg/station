// The Deep-space dish (#256, R32): two hardpoints on a flank face, 20 GB/h of downlink, running only with a
// radiator on its module; the Aster Accord's capstone; and Firehose, 200 GB sent within 10 orbits.
import { describe, expect, it } from "vitest";
import {
  applyCommand,
  blocOf,
  campaignOf,
  CHAPTERS,
  createCampaign,
  EQUIPMENT_TYPES,
  hardpointsOf,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { stepAmbitions } from "./ambitions";
import { moduleFigures } from "./data";
import { fitEquipment, spanPartner, wideIdleReason, wideMountProblem } from "./equipment";
import { queueInstall } from "./jobs";
import { powerReport, type PowerReport } from "./power";
import type { PlacedModule } from "./station";
import { unlockReports } from "./unlocks";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
// The starting truss (2) runs north from the docking hub: hardpoints 0 and 2 on its east face, 1 and 3 on its west.
const TRUSS = 2;
const HABITAT = 3;

/** Free play from orbit 300, flying north side forward, the truss's hardpoints as given. */
function freePlay(hardpoints: PlacedModule["hardpoints"] = [null, null, null, "radiator"], standing: Record<string, number> = {}): Station {
  const s = { ...createCampaign(1), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    modules: s.modules.map((m) => (m.id === TRUSS ? { ...m, hardpoints } : m)),
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      money: 500,
      attitude: "north",
      standing,
      complete: { orbits: 300, difficulty: "standard", orbit: "LEO", seed: 1, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
    },
  };
  const r = applyCommand(done, { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}
const truss = (s: Station) => s.modules.find((m) => m.id === TRUSS) as PlacedModule;
const withAttitude = (s: Station, attitude: "north" | "east" | "south" | "west"): Station => ({ ...s, campaign: { ...campaign(s), attitude } });

describe("the Deep-space dish's mount (#256)", () => {
  it("is in data: comms equipment sending 20 GB/h, drawing 3 kW, across two hardpoints, flank only", () => {
    expect(EQUIPMENT_TYPES["deep-space-dish"]).toMatchObject({ mount: "external", draw: 3, priority: 4, downlinkPerHour: 20, spans: 2, flankOnly: true });
  });

  it("takes two hardpoints on one face: the one it's fitted on and the other beside it", () => {
    const s = freePlay();
    expect(spanPartner(truss(s), 0)).toBe(2);
    expect(spanPartner(truss(s), 3)).toBe(1);
    const r = fitEquipment(s, truss(s), { kind: "hardpoint", index: 0 }, "deep-space-dish");
    if (!r.ok) throw new Error(r.message);
    const t = { ...s, modules: s.modules.map((m) => (m.id === TRUSS ? r.module : m)) };
    expect(hardpointsOf(t, truss(t))[2]).toMatchObject({ equipment: null, taken: true });
    // A face with one hardpoint won't do.
    const habitat = s.modules.find((m) => m.id === HABITAT) as PlacedModule;
    expect(wideMountProblem(s, habitat, 0, "deep-space-dish")).toMatch(/only one/);
  });

  it("needs the other hardpoint on the face free", () => {
    const s = freePlay(["radiator", null, null, null]);
    expect(wideMountProblem(s, truss(s), 2, "deep-space-dish")).toMatch(/isn't free/);
  });

  it("fits only on a flank face once the station has an attitude, never the front or rear", () => {
    const s = freePlay();
    // North forward: the truss's east and west faces are flanks.
    expect(wideMountProblem(s, truss(s), 0, "deep-space-dish")).toBeNull();
    expect(wideMountProblem(withAttitude(s, "east"), truss(s), 0, "deep-space-dish")).toMatch(/flank face.*forward/);
    expect(wideMountProblem(withAttitude(s, "west"), truss(s), 0, "deep-space-dish")).toMatch(/flank face.*backward/);
    const queued = queueInstall({ ...withAttitude(s, "east"), campaign: { ...withAttitude(s, "east").campaign!, cargo: { ...campaign(s).cargo, equipment: { "deep-space-dish": 1 } } } }, TRUSS, { kind: "hardpoint", index: 0 }, "deep-space-dish");
    expect(!queued.ok && queued.message).toMatch(/flank face/);
  });
});

describe("the Deep-space dish running (#256)", () => {
  it("runs only with a radiator on its module and on a flank face, and the inspector's reason says why not", () => {
    const fitted = freePlay(["deep-space-dish", null, null, "radiator"]);
    expect(wideIdleReason(fitted, truss(fitted), 0)).toBeNull();
    const bare = freePlay(["deep-space-dish", null, null, null]);
    expect(wideIdleReason(bare, truss(bare), 0)).toBe("it needs a radiator on this module to shed its heat");
    expect(wideIdleReason(withAttitude(fitted, "east"), truss(fitted), 0)).toBe("its face isn't a flank face for this attitude");
    // Not running: no load, so nothing drawn for it.
    const report = powerReport(bare, false);
    expect(report.modules[TRUSS]?.running.hardpoints[0]).toBe(false);
  });

  it("adds 20 GB/h of downlink while it runs", () => {
    const s = freePlay(["deep-space-dish", "solar-panel", null, "radiator"]);
    const running = { modules: { [TRUSS]: { running: { slots: [], hardpoints: [true, false, false, true] } } } } as unknown as PowerReport;
    expect(moduleFigures(s, truss(s), running).downlink).toBe(20);
    const stopped = { modules: { [TRUSS]: { running: { slots: [], hardpoints: [false, false, false, true] } } } } as unknown as PowerReport;
    expect(moduleFigures(s, truss(s), stopped).downlink).toBe(0);
  });
});

describe("the Deep-space dish unlock (#256)", () => {
  it("is Free play's, and the Aster Accord halves it while Favoured: its capstone", () => {
    expect(campaignOf(freePlay())?.unlocks.find((u) => u.id === "deep-space-dish")).toMatchObject({ status: "available", price: 150, orbits: 8 });
    const c = { ...campaign(createCampaign(1)), chapter: 6 };
    const sponsor = Object.keys(STORY_SPONSORS).find((n) => blocOf(c, n) === "aster") as string;
    const s = freePlay(undefined, { [sponsor]: 2 });
    expect(unlockReports(s).find((u) => u.id === "deep-space-dish")).toMatchObject({ partner: "aster", partnerDiscount: 75 });
  });
});

describe("Firehose (#256)", () => {
  const power = { modules: {} } as unknown as PowerReport;
  /** Steps the late game to each orbit's start in turn, sending this many GB an orbit. */
  function sending(s: Station, gbPerOrbit: number, orbits: number): Station {
    let t = s;
    for (let i = 0; i < orbits; i++) {
      t = { ...t, tick: (Math.floor(t.tick / ORBIT) + 1) * ORBIT, downlinked: t.downlinked + gbPerOrbit };
      t = stepAmbitions(t, power);
    }
    return t;
  }
  const met = (s: Station) => campaign(s).late?.met.some((m) => m.id === "firehose") ?? false;

  it("is met at 200 GB sent within 10 orbits, and not by a trickle over a longer time", () => {
    const slow = sending(freePlay(), 15, 30);
    expect(met(slow)).toBe(false);
    expect(campaignOf(slow)?.ambitions.find((a) => a.id === "firehose")?.progress).toBe("135 of 200 GB sent in the last 10 orbits");
    const fast = sending(freePlay(), 25, 10);
    expect(met(fast)).toBe(true);
  });
});
