// The chapter guide's steps that wait for an event (#217), worked out without a page.
import { describe, expect, it } from "vitest";
import { advance, CHAPTERS, createCampaign, type Station } from "../sim";
import { currentGuideStep } from "./chapterPanel";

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
