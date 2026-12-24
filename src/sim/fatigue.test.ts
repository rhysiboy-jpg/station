// Fatigue (#236, rule R19): from chapter 6, crew aboard too long are fatigued
// and work slower; a rotation sends them home, and their replacements start fresh.
import { describe, expect, it } from "vitest";
import {
  advance,
  CHAPTERS,
  createCampaign,
  crewFatigueIn,
  FATIGUE,
  fatigueRuns,
  goingHomeChoices,
  isFatigued,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { openChapter, openingIfMissed } from "./chapters";
import { jobAssignments, jobReports, workRate, type Job } from "./jobs";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;
const habitat = (station: Station) => station.modules.find((m) => m.type === "habitat")?.id ?? 0;

/** A chapter 6 campaign whose Fatigue began at tick 0, now `orbits` later. */
function chapter6(orbits: number, difficulty: Station["difficulty"] = "standard"): Station {
  const s = createCampaign(1);
  return { ...s, difficulty, tick: orbits * ORBIT, campaign: { ...campaign(s), chapter: 6, fatigueSince: 0 } };
}

/** An inside job in the habitat, queued as if by the player. */
function withJobs(station: Station, count: number): Station {
  const jobs: Job[] = Array.from({ length: count }, (_, i) => ({ id: 100 + i, kind: "install", moduleId: habitat(station), mount: { kind: "slot", index: i }, equipment: "lab-rack", progress: 0, duration: 600 }));
  return { ...station, campaign: { ...campaign(station), jobs } };
}

describe("fatigue (#236)", () => {
  it("doesn't count before chapter 6, nor in the sandbox", () => {
    const s = createCampaign(1);
    const late = { ...s, tick: 200 * ORBIT };
    expect(fatigueRuns(late)).toBe(false);
    expect(campaign(late).members.some((p) => isFatigued(late, p))).toBe(false);
    expect(crewFatigueIn(late, habitat(late))).toEqual([]);
  });

  it("starts counting at chapter 6's opening, from that tick", () => {
    expect(CHAPTERS[5]?.opening?.fatigue).toBe(true);
    const s = { ...createCampaign(1), tick: 77 * ORBIT };
    const opened = openChapter(s, 6);
    expect(campaign(opened).fatigueSince).toBe(77 * ORBIT);
    // Crew aboard since the start count only from the opening.
    expect(crewFatigueIn(opened, habitat(opened)).every((p) => p.orbits === 0)).toBe(true);
  });

  it("gives a chapter 6 save from before Fatigue a count from now", () => {
    const s = { ...createCampaign(1), tick: 90 * ORBIT };
    const saved = { ...s, campaign: { ...campaign(s), chapter: 6 } };
    expect(campaign(openingIfMissed(saved)).fatigueSince).toBe(90 * ORBIT);
  });

  it("fatigues crew at the threshold for the difficulty: 40 orbits on Standard, 30 on Hard", () => {
    const p = (s: Station) => campaign(s).members[0] as NonNullable<Station["campaign"]>["members"][number];
    expect(isFatigued(chapter6(FATIGUE.orbits.standard - 1), p(chapter6(0)))).toBe(false);
    expect(isFatigued(chapter6(FATIGUE.orbits.standard), p(chapter6(0)))).toBe(true);
    expect(isFatigued(chapter6(FATIGUE.orbits.hard, "hard"), p(chapter6(0)))).toBe(true);
    expect(isFatigued(chapter6(FATIGUE.orbits.hard), p(chapter6(0)))).toBe(false);
  });

  it("counts a crew member who came aboard later from their arrival", () => {
    const s = chapter6(FATIGUE.orbits.standard);
    const c = campaign(s);
    const fresh = { ...s, campaign: { ...c, members: c.members.map((p, i) => (i === 0 ? { ...p, arrived: 10 * ORBIT } : p)) } };
    const rows = crewFatigueIn(fresh, habitat(fresh));
    expect(rows.map((r) => r.fatigued)).toEqual([true, false]);
    expect(rows[1]?.orbits).toBe(FATIGUE.orbits.standard - 10);
  });

  it("says so in the news the first time anyone is fatigued, and only once", () => {
    const s = advance(chapter6(FATIGUE.orbits.standard), 1);
    const said = campaign(s).news.filter((n) => n.text.includes("fatigued"));
    expect(said).toHaveLength(1);
    expect(said[0]?.text).toMatch(/crew rotation/);
    expect(campaign(advance(s, 5)).news.filter((n) => n.text.includes("fatigued"))).toHaveLength(1);
  });

  it("slows a job a fatigued crew member works on, and the jobs list says why", () => {
    const tired = withJobs(chapter6(FATIGUE.orbits.standard), 1);
    const job = campaign(tired).jobs[0] as Job;
    expect(workRate(job, jobAssignments(tired))).toBeCloseTo(1 / FATIGUE.jobSlowdown);
    expect(jobReports(tired)[0]).toMatchObject({ state: "working", fatigued: true });
    const rested = withJobs(chapter6(FATIGUE.orbits.standard - 1), 1);
    expect(workRate(job, jobAssignments(rested))).toBe(1);
    expect(jobReports(rested)[0]?.fatigued).toBe(false);
  });

  it("puts the most rested crew in a module on its jobs first", () => {
    const s = chapter6(FATIGUE.orbits.standard);
    const c = campaign(s);
    const one = { ...s, campaign: { ...c, members: c.members.map((p, i) => (i === 1 ? { ...p, arrived: 30 * ORBIT } : p)) } };
    expect(jobReports(withJobs(one, 1)).map((j) => j.fatigued)).toEqual([false]);
    expect(jobReports(withJobs(one, 2)).map((j) => j.fatigued)).toEqual([false, true]);
  });

  it("offers a rotation's old crew, most fatigued first", () => {
    const s = chapter6(FATIGUE.orbits.standard);
    const c = campaign(s);
    const newVehicleId = 999;
    const staged: Station = {
      ...s,
      campaign: {
        ...c,
        members: c.members.map((p, i) => (i === 0 ? { ...p, arrived: 20 * ORBIT } : p)),
        decisions: [{ id: 5, newVehicleId, rotation: { crew: 2, handoverUntil: s.tick + 100 } } as NonNullable<Station["campaign"]>["decisions"][number]],
      },
    };
    const choices = goingHomeChoices(staged, 5);
    expect(choices.map((p) => p.fatigued)).toEqual([true, false]);
    expect(choices[0]?.orbits).toBeGreaterThan(choices[1]?.orbits ?? Infinity);
    expect(goingHomeChoices({ ...staged, campaign: { ...campaign(staged), fatigueSince: undefined } }, 5)).toEqual([]);
  });

  it("keeps its count and its news in saves", () => {
    const s = advance(chapter6(FATIGUE.orbits.standard), 1);
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).fatigueSince).toBe(0);
    expect(campaign(back.station).fatigueNoticed).toBe(true);
  });

  it("keeps chapter 6 open while it has no milestones", () => {
    const s = advance(chapter6(1), 10);
    expect(campaign(s).chapter).toBe(6);
  });
});
