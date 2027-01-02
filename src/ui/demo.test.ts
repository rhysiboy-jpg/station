import { describe, expect, it } from "vitest";
import { advance, CHAPTERS, createCampaign, createStation, DEMO_CHAPTERS, loadStation, saveStation, summaryOf, TICKS_PER_SECOND_AT_1X, type Station } from "../sim";
import { demoOver, notInDemo } from "./demo";
import { demoOverWords } from "./demoOver";
import { simCore } from "./simCore";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const inChapter = (chapter: number, station = createCampaign(7)): Station => ({ ...station, campaign: { ...campaign(station), chapter } });
/** The demo's last chapter with everything in it done: the next tick finishes it. */
const lastTick = (): Station => {
  const station = inChapter(DEMO_CHAPTERS);
  return { ...station, campaign: { ...campaign(station), milestonesMet: CHAPTERS[DEMO_CHAPTERS - 1]!.milestones.map((_, i) => i) } };
};
const over = (station: Station) => demoOver(station, true);

describe("what the demo plays (#414)", () => {
  it("plays the first two chapters in low Earth orbit, and says why it doesn't play the rest", () => {
    const why = (station: Station) => notInDemo(summaryOf(station), true);
    expect(why(inChapter(1))).toBeNull();
    expect(why(inChapter(2))).toBeNull();
    expect(why(inChapter(3))).toContain("past the end of the demo");
    expect(why(createStation())).toContain("Sandbox");
    expect(why(createCampaign(7, "standard", "GEO"))).toContain("Geostationary");
  });

  it("takes a completed campaign for one past the end, whatever chapter its file says", () => {
    expect(notInDemo({ campaign: { chapter: 1, complete: true }, orbitType: "LEO" }, true)).toContain("past the end");
    expect(notInDemo({ campaign: { chapter: 1, complete: false }, orbitType: "LEO" }, true)).toBeNull();
  });

  it("leaves the full game alone", () => {
    for (const station of [createStation(), inChapter(6), createCampaign(7, "standard", "GEO")]) {
      expect(notInDemo(summaryOf(station))).toBeNull();
      expect(demoOver(station)).toBe(false);
    }
  });
});

describe("the demo's end (#414)", () => {
  it.each([[1, false], [10, false], [100, true]])("stops on the tick chapter 2 is finished, at %i×, and never starts again", (speed, skipping) => {
    const start = lastTick();
    const core = simCore(start, over);
    core.setSpeed(speed, skipping);
    const ran = core.run((20 * 1000) / TICKS_PER_SECOND_AT_1X, Infinity, () => 0);
    expect(ran).toMatchObject({ ran: 1, held: true });
    expect(campaign(core.station()).chapter).toBe(3);
    core.setSpeed(speed, skipping);
    expect(core.run(1000, Infinity, () => 0)).toBeNull();
    core.adopt(inChapter(4), 1);
    expect(core.run(1000, Infinity, () => 0)).toBeNull();
  });

  it("lets the speed test measure its own stations (#417), and only those", () => {
    const core = simCore(createStation(), over);
    core.adopt(createStation(), 1, true);
    core.setSpeed(10, false);
    expect(core.run(1000, Infinity, () => 0)?.ran).toBeGreaterThan(0);
    core.adopt(core.station(), 2);
    expect(core.run(1000, Infinity, () => 0)).toBeNull();
  });

  it("leaves a game that goes on in the full game as if it had been played there", () => {
    const core = simCore(lastTick(), over);
    core.setSpeed(1, false);
    core.run(1000, Infinity, () => 0);
    const read = loadStation(saveStation(core.station()));
    if (!read.ok) throw new Error(read.message);
    expect(advance(read.station, 50)).toEqual(advance(lastTick(), 51));
  });

  it("says what comes next from the campaign's own chapters, and where to get it", () => {
    const words = demoOverWords(inChapter(3));
    expect(words.next).toContain(`${CHAPTERS.length - 2} more chapters`);
    expect(words.next).toContain(CHAPTERS[2]!.title);
    expect(words.store).toContain("Steam");
  });
});
