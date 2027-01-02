// Achievements (#418): each can be earned, and by nothing less than what it asks.
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, achievementsEarned, advance, AMBITIONS, applyCommand, CHALLENGES, CHAPTERS, createCampaign, createStation, loadStation, saveStation, TICKS_PER_ORBIT, type PastResults, type Station } from "./index";
import { stepAmbitions } from "./ambitions";
import { stepSpinUp } from "./centrifuge";
import { stepChapters } from "./chapters";
import type { PowerReport } from "./power";
import { newModule } from "./station";

const ORBIT = TICKS_PER_ORBIT;
const NOTHING: PastResults = { scores: {}, campaigns: [] };
const earned = (s: Station | null, past: PastResults = NOTHING) => achievementsEarned(s, past);
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
const changed = (s: Station, changes: Partial<NonNullable<Station["campaign"]>>): Station => ({ ...s, campaign: { ...campaign(s), ...changes } });
const steamName = (id: string) => id.toUpperCase().replaceAll("-", "_");
const STORY = ["PAYING_ITS_WAY", "PEER_REVIEWED", "THROUGH_THE_CLOUD", "RUNNING_REPAIRS", "BREAKTHROUGH", "SELF_SUFFICIENT"];

/** A campaign in this chapter with all its milestones met, as it finishes the chapter. */
const finish = (s: Station, chapter: number): Station =>
  stepChapters(changed({ ...s, tick: 250 * ORBIT }, { chapter, milestonesMet: (CHAPTERS[chapter - 1]?.milestones ?? []).map((_, i) => i) }));
function freePlay(): Station {
  const r = applyCommand(finish(createCampaign(1), CHAPTERS.length), { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

describe("achievements (#418)", () => {
  it("are 26, each with its own id, name and description, in ids Steam takes", () => {
    expect(ACHIEVEMENTS).toHaveLength(26);
    for (const key of ["id", "name", "description"] as const) expect(new Set(ACHIEVEMENTS.map((a) => a[key])).size).toBe(26);
    for (const a of ACHIEVEMENTS) expect(a.id).toMatch(/^[A-Z_]+$/);
  });

  it("cover every chapter, challenge and Ambition, the last two by their own names", () => {
    expect(STORY).toHaveLength(CHAPTERS.length);
    for (const part of [...CHALLENGES, ...AMBITIONS]) expect(ACHIEVEMENTS.find((a) => a.id === steamName(part.id))?.name).toBe(part.name);
  });

  it("aren't there at the start of any game", () => {
    for (const s of [null, createStation(), createCampaign(1), createCampaign(1, "hard", "GEO")]) expect(earned(s)).toEqual([]);
  });

  it("come with each chapter finished, and the last completes the campaign", () => {
    CHAPTERS.forEach((_, i) => expect(earned(finish(createCampaign(1), i + 1))).toEqual(STORY.slice(0, i + 1)));
  });

  it("mark a campaign completed on Hard, and one in geostationary orbit", () => {
    expect(earned(finish(createCampaign(1, "hard"), 6))).toEqual([...STORY, "NO_GOING_BACK"]);
    expect(earned(finish(createCampaign(1, "standard", "GEO"), 6))).toEqual([...STORY, "ALWAYS_IN_SUNLIGHT"]);
  });

  it("mark both blocs' Breakthroughs in one campaign, and not one alone", () => {
    const delivered = (...blocs: ("aster" | "talon")[]) => earned(changed(createCampaign(1), { breakthrough: { rest: {}, delivered: blocs } }));
    expect(delivered("talon")).toEqual([]);
    expect(delivered("talon", "aster")).toEqual(["BOTH_SIDES_OF_THE_TABLE"]);
  });

  it("come with a challenge won, not while it runs or once it's lost", () => {
    const habitat = applyCommand(createStation(), { type: "place", module: "habitat", position: { x: 0, y: 1 }, rotation: 0 });
    if (!habitat.ok) throw new Error(habitat.message);
    const crewed = applyCommand(habitat.station, { type: "crew", moduleId: 2, headcount: 2 });
    if (!crewed.ok) throw new Error(crewed.message);
    const started = applyCommand(crewed.station, { type: "challenge", challenge: "shakedown" });
    if (!started.ok) throw new Error(started.message);
    expect(earned(started.station)).toEqual([]);
    const won = advance(started.station, 3 * ORBIT + 1);
    expect(earned(won)).toEqual(["SHAKEDOWN"]);
    const run = won.challenge as NonNullable<Station["challenge"]>;
    // winnable.test.ts wins each of them on a real station.
    for (const { id } of CHALLENGES) {
      expect(earned({ ...won, challenge: { ...run, id } })).toEqual([steamName(id)]);
      expect(earned({ ...won, challenge: { ...run, id, outcome: "failed" } })).toEqual([]);
    }
  });

  it("mark a lean Night shift by the score kept when it was won", () => {
    expect(earned(null, { ...NOTHING, scores: { "night-shift": 680 } })).toEqual(["NIGHT_SHIFT"]);
    expect(earned(null, { ...NOTHING, scores: { "night-shift": 700 } })).toEqual(["NIGHT_SHIFT", "LESS_IS_MORE"]);
  });

  it("come with each Ambition, when the game itself says it's met", () => {
    const s = freePlay();
    const full = stepAmbitions({ ...s, modules: s.modules.map((m, i) => ({ ...m, crew: i === 0 ? 12 : 0 })) }, { modules: {} } as unknown as PowerReport);
    expect(earned(full)).toEqual([...STORY, "FULL_HOUSE"]);
    const late = campaign(s).late as NonNullable<ReturnType<typeof campaign>["late"]>;
    for (const { id } of AMBITIONS) expect(earned(changed(s, { late: { ...late, met: [{ id, tick: s.tick }] } }))).toEqual([...STORY, steamName(id)]);
  });

  it("mark a Centrifuge ring once it has spun up, not before", () => {
    const s = freePlay();
    const ring = { ...newModule(11, { type: "centrifuge-ring", position: { x: -3, y: 8 }, rotation: 0 }), spinUntil: s.tick + ORBIT };
    const docked = { ...s, modules: [...s.modules, newModule(10, { type: "spin-hub", position: { x: 0, y: 6 }, rotation: 0 }), ring] };
    expect(earned(docked)).toEqual(STORY);
    expect(earned(stepSpinUp({ ...docked, tick: s.tick + ORBIT }))).toEqual([...STORY, "DOWN_IS_OUTWARD"]);
  });

  it("are still earned by a saved game when it's opened", () => {
    const back = loadStation(saveStation(finish(createCampaign(1, "hard"), 6)));
    if (!back.ok) throw new Error(back.message);
    expect(earned(back.station)).toEqual([...STORY, "NO_GOING_BACK"]);
  });

  it("count campaigns completed before, whatever became of their saves", () => {
    expect(earned(null, { ...NOTHING, campaigns: [{ difficulty: "hard", orbit: "GEO" }] })).toEqual([...STORY, "NO_GOING_BACK", "ALWAYS_IN_SUNLIGHT"]);
  });
});
