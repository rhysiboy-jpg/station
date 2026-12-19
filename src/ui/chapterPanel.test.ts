// The chapter guide's steps that wait for an event (#217), worked out without a page.
import { describe, expect, it } from "vitest";
import { advance, CHAPTERS, createCampaign, type Station } from "../sim";
import { ambitionLine, currentGuideStep, eraLines, freePlayText } from "./chapterPanel";

type Campaign = NonNullable<Station["campaign"]>;
const campaign = (station: Station) => station.campaign as Campaign;
const withCampaign = (station: Station, change: Partial<Campaign>): Station => ({ ...station, campaign: { ...campaign(station), ...change } });

/** The first tick of `chapter`, opened as the campaign opens it. */
function opened(chapter: number): Station {
  const start = createCampaign(1);
  const milestonesMet = (CHAPTERS[chapter - 2]?.milestones ?? []).map((_, i) => i);
  const after = advance(withCampaign(start, { chapter: chapter - 1, milestonesMet }), 1);
  expect(campaign(after).chapter).toBe(chapter);
  return after;
}

describe("the chapter guide (#217)", () => {
  it("in chapter 3, asks for the front, then waits for the first leak before saying the station is losing air", () => {
    const start = opened(3);
    expect(currentGuideStep(start)?.title).toBe("Choose the front");

    const faced = withCampaign(start, { attitude: "north" });
    expect(currentGuideStep(faced)).toBeNull();

    const debris = campaign(faced).debris as NonNullable<Campaign["debris"]>;
    const leaking = withCampaign(faced, { debris: { ...debris, firstLeak: "leaking" } });
    expect(currentGuideStep(leaking)?.title).toBe("Seal it off");
  });

  it("in chapter 4, waits for the first fire before saying there is one", () => {
    const start = opened(4);
    expect(currentGuideStep(start)).toBeNull();

    const failures = campaign(start).failures as NonNullable<Campaign["failures"]>;
    const burning = withCampaign(start, { failures: { ...failures, firstFire: "burning" } });
    expect(currentGuideStep(burning)?.title).toBe("Put it out");
  });
});

describe("the chapter guide says what the game does (#227)", () => {
  it("names only windows the bottom bar has", async () => {
    const { BUTTONS } = await import("./toolbar");
    const windows = new Set(BUTTONS.map((b) => b.label));
    const named = CHAPTERS.flatMap((c) => c.guide.flatMap((s) => [...s.text.matchAll(/\bOpen ([A-Z][a-z]+)/g)].map((m) => m[1] as string)));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((w) => !windows.has(w))).toEqual([]);
  });

  it("in chapter 1, asks for a launch that the install step can use: equipment, not supplies", () => {
    expect(CHAPTERS[0]?.guide[1]?.text).not.toMatch(/supplies/);
  });

  it("in chapter 2, orders the lab the way the planner does: under Module, with the vehicle picked to fit", () => {
    const text = CHAPTERS[1]?.guide[0]?.text ?? "";
    expect(text).toMatch(/Module/);
    expect(text).not.toMatch(/module carrier/);
  });

  it("in chapter 2, stays past the experiment step once an experiment has left its rack delivered", () => {
    const start = opened(2);
    const lab = { ...(start.modules[0] as Station["modules"][number]), id: 9999, type: "lab" as const };
    const withLab: Station = { ...start, modules: [...start.modules, lab] };
    expect(currentGuideStep(withLab)?.title).toBe("Run an experiment");
    const delivered = withCampaign(withLab, { completed: [...campaign(withLab).completed, { id: "cool-flames", kind: "research" }] });
    expect(currentGuideStep(delivered)).toBeNull();
  });
});

describe("Free play (#243)", () => {
  it("says the campaign is complete, and what still runs", () => {
    expect(freePlayText(244)).toBe("The campaign is complete, in 244 orbits. The station carries on: contracts, wear, damage and Fatigue still run, with no more milestones.");
  });
});

describe("Ambitions in Mission (#252)", () => {
  it("say the goal and how close it is, or the orbit it was met in", () => {
    expect(ambitionLine({ id: "full-house", name: "Full house", goal: "12 crew aboard at once.", metOrbit: null, progress: "9 of 12 crew aboard" })).toBe("Full house: 12 crew aboard at once. (9 of 12 crew aboard)");
    expect(ambitionLine({ id: "full-house", name: "Full house", goal: "12 crew aboard at once.", metOrbit: 312, progress: null })).toBe("Full house: met in orbit 312.");
  });
});

describe("eras in Mission (#253)", () => {
  it("say the era running, what it changes and the orbits left, then the next once announced", () => {
    expect(eraLines({ current: { name: "Launch boom", says: "Launches cost 0.7×.", orbitsLeft: 32 }, next: null })).toEqual(["Era: Launch boom. Launches cost 0.7×. 32 orbits left."]);
    expect(eraLines({ current: null, next: { name: "Debris season", says: "Debris strikes come twice as often.", inOrbits: 1 } })).toEqual([
      "No era: a quiet stretch.",
      "Next: Debris season, in 1 orbit. Debris strikes come twice as often.",
    ]);
  });
});
