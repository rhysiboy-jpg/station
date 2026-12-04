// Chapter 4's opening (#167): its briefing warns of failed launchers; a first
// small fire breaks out 3 orbits in, from worn internal equipment that isn't
// the battery, in a module crew can reach; paced failures wait until it's out.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CHAPTERS,
  createCampaign,
  JOB_TICKS,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const news = (station: Station) => campaign(station).news.map((n) => n.text);
const CHAPTER_4 = CHAPTERS[3] as (typeof CHAPTERS)[number];

/** A campaign that has just finished chapter 3 and opened chapter 4. */
function opened(seed = 1): Station {
  const c = createCampaign(seed);
  return stepChapters({ ...c, campaign: { ...campaign(c), chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
}
const FIRST = 3 * TICKS_PER_ORBIT;

describe("chapter 4's opening", () => {
  it("warns that launchers fail and a reserve must be kept", () => {
    const text = CHAPTER_4.briefing.join(" ");
    expect(text).toMatch(/launchers fail/i);
    expect(text).toMatch(/reserve/i);
    expect(CHAPTER_4.guide.map((g) => g.title)).toEqual(["Put it out", "Service something"]);
  });

  // Ten seeds' openings played through: given room for a slow CI runner, which once took 23s.
  it("brings a first small fire 3 orbits in, from worn internal equipment that isn't the battery", { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 10; seed++) {
      const station = opened(seed);
      expect(advance(station, FIRST - 2).fires).toEqual([]);
      const lit = advance(station, FIRST + 2);
      expect(lit.fires).toHaveLength(1);
      const fire = lit.fires[0] as Station["fires"][number];
      expect(fire.size).toBe("small");
      const module = lit.modules.find((m) => m.id === fire.moduleId);
      expect(module?.type).not.toBe("docking-hub");
      const damaged = lit.damaged.filter((k) => k.startsWith(`${fire.moduleId}:s`));
      expect(damaged).toHaveLength(1);
      const index = Number((damaged[0] as string).split(":s")[1]);
      expect(module?.slots[index]).not.toBe("battery");
      expect(campaign(lit).failures?.firstFire).toBe("burning");
      expect(news(lit).some((t) => /^Fire! The worn/.test(t))).toBe(true);
    }
  });

  it("holds paced failures until the first fire is out, then lets them come", () => {
    const station = opened();
    // Everything fully worn: without the hold, failures would come within the orbit.
    const worn: Station = { ...station, wear: Object.fromEntries(Object.keys(station.wear).map((k) => [k, 1])) };
    expect(advance(worn, FIRST - 2).damaged).toEqual([]);
    const lit = advance(worn, FIRST + 2);
    const fire = lit.fires[0] as Station["fires"][number];
    const fighting = accepted(applyCommand(lit, { type: "queue-fight-fire", moduleId: fire.moduleId }));
    const out = advance(fighting, JOB_TICKS["fight-fire"] + TICKS_PER_ORBIT / 10);
    expect(out.fires).toEqual([]);
    expect(campaign(out).failures?.firstFire).toBe("out");
    expect(news(out).some((t) => /the fire is out/.test(t))).toBe(true);
    const later = advance(out, 4 * TICKS_PER_ORBIT);
    expect(later.damaged.length).toBeGreaterThan(out.damaged.length);
  });

  it("asks for public interest held at 70", () => {
    const station = opened();
    const index = CHAPTER_4.milestones.findIndex((m) => m.kind === "publicInterest");
    expect(index).toBeGreaterThanOrEqual(0);
    const at = (points: number) => stepChapters({ ...station, campaign: { ...campaign(station), publicInterest: points } });
    expect(campaign(at(69)).milestonesMet).not.toContain(index);
    expect(campaign(at(70)).milestonesMet).toContain(index);
  });
});

describe("saves", () => {
  it("keep the first fire's schedule; a save in chapter 4 without the opening gets it once on loading", () => {
    const station = opened();
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).failures).toEqual(campaign(station).failures);

    const file = JSON.parse(saveStation(station));
    delete file.station.campaign.failures;
    file.station.campaign.cargo.extinguishers = 0;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    expect(campaign(old.station).failures?.firstFireAt).toBe(station.tick + FIRST);
    expect(campaign(old.station).cargo.extinguishers).toBe(4);
    // Once: loading it again changes nothing more.
    const again = loadStation(saveStation(old.station));
    if (!again.ok) throw new Error(again.message);
    expect(campaign(again.station).cargo.extinguishers).toBe(4);
  });
});
