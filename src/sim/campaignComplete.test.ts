// Campaign complete and Free play (#243): finishing the last chapter records the run, and the station carries on
// with no more milestones.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, campaignOf, CHAPTERS, createCampaign, loadStation, saveStation, TICKS_PER_ORBIT, type Station } from "./index";
import { stepChapters } from "./chapters";

const ORBIT = TICKS_PER_ORBIT;
const LAST = CHAPTERS.length;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;

/** Chapter 6 with every milestone met but the run's, which meets on the next look: 30 orbits counted. */
function finishing(): Station {
  const s = { ...createCampaign(1), tick: 250 * ORBIT };
  const c = campaign(s);
  const milestones = CHAPTERS[LAST - 1]?.milestones ?? [];
  return {
    ...s,
    campaign: {
      ...c,
      chapter: LAST,
      fatigueSince: 200 * ORBIT,
      money: 120,
      publicInterest: 60,
      peakInterest: 97,
      milestonesMet: milestones.map((_, i) => i),
      breakthrough: { rest: {}, delivered: ["aster"] },
    },
  };
}

describe("Campaign complete (#243)", () => {
  it("finishes the last chapter with its interest reward and news, and records the run", () => {
    const done = stepChapters(finishing());
    const c = campaign(done);
    expect(c.chapter).toBe(LAST);
    expect(c.publicInterest).toBe(60 + (CHAPTERS[LAST - 1]?.publicInterest ?? 0));
    expect(c.news.at(-1)?.text).toContain("The campaign is complete");
    expect(c.complete).toEqual({ orbits: 250, difficulty: "standard", orbit: "LEO", seed: 1, money: 120, peakInterest: 97, contracts: 0, breakthroughs: ["aster"], favoured: [] });
  });

  it("then has no milestones, and the station runs on in Free play", () => {
    const done = stepChapters(finishing());
    expect(campaignOf(done)?.milestones).toEqual([]);
    const later = advance(done, 10 * ORBIT);
    expect(later.abandoned).toBe(false);
    expect(campaign(later).chapter).toBe(LAST);
    expect(campaign(later).complete?.orbits).toBe(250);
    // The board still runs.
    expect(campaignOf(later)?.board.length).toBeGreaterThan(0);
  });

  it("closes the screen for good when the player carries on", () => {
    const done = stepChapters(finishing());
    expect(applyCommand(createCampaign(1), { type: "carry-on" })).toMatchObject({ ok: false, reason: "not-complete" });
    const r = applyCommand(done, { type: "carry-on" });
    if (!r.ok) throw new Error(r.message);
    expect(campaign(r.station).complete?.freePlay).toBe(true);
  });

  it("keeps the record, and Free play, in saves", () => {
    const r = applyCommand(stepChapters(finishing()), { type: "carry-on" });
    if (!r.ok) throw new Error(r.message);
    const back = loadStation(saveStation(r.station));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).complete).toEqual(campaign(r.station).complete);
  });

  it("keeps the peak public interest as it goes", () => {
    const s = createCampaign(1);
    const raised = stepChapters({ ...s, campaign: { ...campaign(s), publicInterest: 88, peakInterest: 70 } });
    expect(campaign(raised).peakInterest).toBe(88);
    const fallen = stepChapters({ ...raised, campaign: { ...campaign(raised), publicInterest: 40 } });
    expect(campaign(fallen).peakInterest).toBe(88);
  });
});
