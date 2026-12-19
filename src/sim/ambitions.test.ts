// Ambitions (#252, R28): Free play's long-term goals, met at their targets and never in hindsight.
import { describe, expect, it } from "vitest";
import { AMBITIONS, applyCommand, campaignOf, CHAPTERS, createCampaign, loadStation, saveStation, sponsorName, sponsorsFor, TICKS_PER_ORBIT, type Station } from "./index";
import { stepAmbitions } from "./ambitions";
import { blocOf } from "./blocs";
import { STORY_SPONSORS } from "./content";
import type { PowerReport } from "./power";
import type { PlacedModule } from "./station";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const NO_POWER = { modules: {} } as unknown as PowerReport;

/** A station at Campaign complete, carried on into Free play at orbit 300. */
function freePlay(changes: Partial<NonNullable<Station["campaign"]>> = {}): Station {
  const s = { ...createCampaign(1), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      complete: { orbits: 300, difficulty: "standard", orbit: "LEO", seed: 1, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
      ...changes,
    },
  };
  const r = applyCommand(done, { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

const met = (s: Station) => campaign(s).late?.met.map((m) => m.id) ?? [];
const later = (s: Station, orbits: number): Station => ({ ...s, tick: s.tick + orbits * ORBIT });

/** The station with this many crew aboard its first module. */
function crewed(s: Station, crew: number): Station {
  const [first, ...rest] = s.modules as [PlacedModule, ...PlacedModule[]];
  return { ...s, modules: [{ ...first, crew }, ...rest.map((m) => ({ ...m, crew: 0 }))] };
}

describe("Ambitions (#252)", () => {
  it("are in data: each with a name, a goal, a reading, a target and a public interest reward, the same everywhere", () => {
    expect(AMBITIONS.map((a) => a.id)).toEqual(["full-house", "research-campus", "cut-the-cord", "even-hand", "weathered-it", "well-rested", "firehose", "grand-hotel"]);
    for (const a of AMBITIONS) {
      expect(a.target).toBeGreaterThan(0);
      expect(a.publicInterest).toBeGreaterThan(0);
      expect(a.publicInterest).toBeLessThanOrEqual(25);
    }
  });

  it("start with Free play: none before carrying on, and every Ambition listed after", () => {
    expect(campaignOf(createCampaign(1))?.ambitions).toEqual([]);
    const s = freePlay();
    expect(campaign(s).late).toMatchObject({ since: 300 * ORBIT, met: [] });
    expect(campaignOf(s)?.ambitions.map((a) => a.name)).toEqual(["Full house", "Research campus", "Cut the cord", "Even hand", "Weathered it", "Well rested", "Firehose", "Grand hotel"]);
    expect(campaign(s).complete).toMatchObject({ ambitions: [], freePlayOrbits: 0 });
  });

  it("Full house: met at 12 crew aboard and not before, with news and public interest but no money", () => {
    const s = freePlay({ publicInterest: 50 });
    const eleven = stepAmbitions(crewed(s, 11), NO_POWER);
    expect(met(eleven)).toEqual([]);
    expect(campaignOf(eleven)?.ambitions[0]?.progress).toBe("11 of 12 crew aboard");
    const twelve = stepAmbitions(crewed(s, 12), NO_POWER);
    expect(met(twelve)).toEqual(["full-house"]);
    expect(campaign(twelve).money).toBe(campaign(s).money);
    expect(campaign(twelve).publicInterest).toBe(60);
    expect(campaign(twelve).news.at(-1)).toMatchObject({ text: expect.stringContaining("Full house"), change: 10 });
    expect(campaign(twelve).complete?.ambitions).toEqual([{ id: "full-house", orbit: 300 }]);
    expect(campaignOf(twelve)?.ambitions[0]).toMatchObject({ metOrbit: 300, progress: null });
  });

  it("stays met once met, even when the station falls below it, and pays only once", () => {
    const twelve = stepAmbitions(crewed(freePlay({ publicInterest: 50 }), 12), NO_POWER);
    const fewer = stepAmbitions(later(crewed(twelve, 3), 1), NO_POWER);
    const again = stepAmbitions(later(crewed(fewer, 12), 1), NO_POWER);
    expect(met(again)).toEqual(["full-house"]);
    expect(campaign(again).publicInterest).toBe(60);
  });

  it("Research campus: lab racks working, powered and tended, in 3 labs at once", () => {
    const s = freePlay();
    const [first] = s.modules as [PlacedModule];
    const lab = (id: number, crew: number): PlacedModule => ({ ...first, id, type: "lab", crew, slots: ["lab-rack", null, null, null] });
    const labs = { ...s, modules: [lab(101, 1), lab(102, 1), lab(103, 0)] };
    const running = (ids: number[]) => ({ modules: Object.fromEntries(ids.map((id) => [id, { running: { slots: [true] } }])) }) as unknown as PowerReport;
    // The third has no crew to tend it; then no power for it.
    expect(met(stepAmbitions(labs, running([101, 102, 103])))).toEqual([]);
    const tended = { ...labs, modules: [lab(101, 1), lab(102, 1), lab(103, 1)] };
    expect(met(stepAmbitions(tended, running([101, 102])))).toEqual([]);
    expect(campaignOf(tended, running([101, 102]))?.ambitions[1]?.progress).toBe("2 of 3 labs working");
    expect(met(stepAmbitions(tended, running([101, 102, 103])))).toEqual(["research-campus"]);
  });

  it("Cut the cord: 100 orbits of the self-sufficient run, counted from Free play's start at the earliest", () => {
    // The run began in chapter 6, 60 orbits before Free play: those don't count.
    const s = freePlay({ runSince: 240 * ORBIT });
    expect(campaignOf(s)?.ambitions[2]?.progress).toBe("0 of 100 orbits without supplies from Earth");
    expect(met(stepAmbitions(later(s, 99), NO_POWER))).toEqual([]);
    expect(met(stepAmbitions(later(s, 100), NO_POWER))).toEqual(["cut-the-cord"]);
    // A run that went back to zero in Free play counts from then.
    const reset = { ...later(s, 100), campaign: { ...campaign(s), runSince: 350 * ORBIT } };
    expect(met(stepAmbitions(reset, NO_POWER))).toEqual([]);
  });

  it("Even hand: both blocs at trusted or better, held for 20 orbits; the count resets when one drops", () => {
    const c = campaign(freePlay());
    const named = sponsorsFor(1)
      .filter((x) => x.kind !== "company" && x.tier !== "local")
      .map((x) => sponsorName(x))
      .filter((n) => !(n in STORY_SPONSORS));
    const aster = named.find((n) => blocOf(c, n) === "aster") as string;
    const talon = named.find((n) => blocOf(c, n) === "talon") as string;
    const trusted = freePlay({ standing: { [aster]: 1, [talon]: 2 } });
    const start = stepAmbitions(trusted, NO_POWER);
    expect(campaign(start).late?.heldSince?.["even-hand"]).toBe(300 * ORBIT);
    const nine = stepAmbitions(later(start, 19), NO_POWER);
    expect(met(nine)).toEqual([]);
    expect(campaignOf(nine)?.ambitions[3]?.progress).toBe("19 of 20 orbits held");
    // One bloc drops back to new: the count is gone.
    const dropped = stepAmbitions({ ...nine, campaign: { ...campaign(nine), standing: { [aster]: 0, [talon]: 2 } } }, NO_POWER);
    expect(campaign(dropped).late?.heldSince?.["even-hand"]).toBeUndefined();
    expect(campaignOf(dropped)?.ambitions[3]?.progress).toBe("1 of 2 blocs at trusted or better");
    const ten = stepAmbitions(later(start, 20), NO_POWER);
    expect(met(ten)).toEqual(["even-hand"]);
  });

  it("counts the orbits in Free play for the record", () => {
    const s = stepAmbitions(later(freePlay(), 25), NO_POWER);
    expect(campaign(s).complete?.freePlayOrbits).toBe(25);
  });

  it("are kept in saves, and a station already in Free play from an older save starts them on loading, with nothing met in hindsight", () => {
    const twelve = stepAmbitions(crewed(freePlay(), 12), NO_POWER);
    const saved = crewed(twelve, 2);
    const back = loadStation(saveStation(saved));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).late).toEqual(campaign(twelve).late);
    expect(campaign(back.station).complete?.ambitions).toEqual([{ id: "full-house", orbit: 300 }]);

    // An older Free play save: no late game, the run long since counting.
    const { late: _late, ...older } = campaign(freePlay({ runSince: 100 * ORBIT }));
    const { ambitions: _a, freePlayOrbits: _f, ...record } = older.complete as NonNullable<typeof older.complete>;
    const loaded = loadStation(saveStation({ ...saved, tick: 400 * ORBIT, campaign: { ...older, complete: record } }));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).late).toMatchObject({ since: 400 * ORBIT, met: [] });
    // Cut the cord counts from loading, not from the run's start.
    expect(campaignOf(loaded.station)?.ambitions[2]?.progress).toBe("0 of 100 orbits without supplies from Earth");
  });
});
