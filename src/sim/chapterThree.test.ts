// The chapter 3 opening (#159): finishing chapter 2 opens "Open for
// business" with 50 kg of spare parts and a first small leak a few orbits in;
// paced strikes wait until it's patched. Its milestones, and a save from
// before chapter 3 existed getting the opening when it loads.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  CHAPTERS,
  createCampaign,
  hardpointsOf,
  hatchesOf,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const news = (station: Station) => campaign(station).news.map((n) => n.text);

/** A campaign whose chapter 2 milestones are all met: the next tick opens chapter 3. */
function finishingChapter2(): Station {
  const s = createCampaign(1);
  return { ...s, campaign: { ...campaign(s), chapter: 2, milestonesMet: CHAPTERS[1]?.milestones.map((_, i) => i) ?? [] } };
}
const opened = () => stepChapters(finishingChapter2());

describe("opening chapter 3", () => {
  it("is “Open for business”, with 50 kg of spare parts in the hold and strikes held off", () => {
    const s = opened();
    expect(campaign(s).chapter).toBe(3);
    expect(campaignOf(s)?.chapterTitle).toBe("Open for business");
    expect(campaign(s).cargo.spares).toBe(50);
    expect(campaign(s).debris).toMatchObject({ held: true, firstLeakAt: s.tick + 3 * TICKS_PER_ORBIT });
    expect(campaignOf(s)?.briefing.join(" ")).toMatch(/about 45 orbits/);
  });

  it("brings a first small leak a few orbits in, once the front is chosen: hidden, not in the hub, in a module that can be sealed off", () => {
    const s = run(opened(), { type: "set-attitude", attitude: "east" });
    expect(advance(s, 3 * TICKS_PER_ORBIT - 10).leaks).toEqual([]);
    const leaking = advance(s, 3 * TICKS_PER_ORBIT + 5);
    expect(leaking.leaks).toHaveLength(1);
    const leak = leaking.leaks[0];
    expect(leak).toMatchObject({ size: "small", found: false });
    const module = leaking.modules.find((m) => m.id === leak?.moduleId);
    expect(module?.type).not.toBe("docking-hub");
    // Every hatch around it closes, sealing it off.
    const around = hatchesOf(leaking).filter(({ connection: { a, b } }) => a.moduleId === leak?.moduleId || b.moduleId === leak?.moduleId);
    expect(around.length).toBeGreaterThan(0);
    const sealed = run(leaking, ...around.map((h): Command => ({ type: "toggle-hatch", hatch: h.key, seal: leak?.moduleId })));
    expect(sealed.closedHatches).toHaveLength(around.length);
    expect(news(leaking).join(" ")).toMatch(/losing air\. A small leak, somewhere/);
  });

  it("holds paced strikes off until the first leak is patched; then they come, and the milestone is met", () => {
    const s = run(opened(), { type: "set-attitude", attitude: "east" });
    const leaking = advance(s, 3 * TICKS_PER_ORBIT + 5);
    expect(campaign(leaking).debris?.nextAt).toBeUndefined();
    // Found and patched.
    const found: Station = { ...leaking, leaks: leaking.leaks.map((l) => ({ ...l, found: true })) };
    const patching = run(found, { type: "queue-patch", moduleId: found.leaks[0]?.moduleId as number });
    const patched = advance(patching, (campaign(patching).jobs.at(-1)?.duration ?? 0) + 10);
    expect(patched.leaks).toEqual([]);
    expect(campaign(patched).debris).toMatchObject({ firstLeak: "patched", held: false });
    expect(campaign(patched).debris?.nextAt).toBeGreaterThan(patched.tick);
    expect(campaignOf(patched)?.milestones[0]).toMatchObject({ label: "Seal off and patch a first leak", met: true });
  });
});

describe("chapter 3's milestones", () => {
  it("count shielding on every open front face that can take it", () => {
    const s = run(opened(), { type: "set-attitude", attitude: "east" });
    // Shielding on every east-facing hardpoint that's free (the front, at this attitude).
    const shield = (station: Station): Station => ({
      ...station,
      modules: station.modules.map((m) => {
        const east = new Set(hardpointsOf(station, m).filter((h) => h.side === "east" && !h.blocked && !h.taken).map((h) => h.index));
        return { ...m, hardpoints: m.hardpoints.map((e, i) => (east.has(i) ? "shielding" : e)) };
      }),
    });
    expect(campaignOf(advance(s, 1))?.milestones[1]?.met).toBe(false);
    expect(campaignOf(advance(shield(s), 1))?.milestones[1]).toMatchObject({ label: "Shield the exposed front faces that can take it", met: true });
  });

  it("count funding of $5M an orbit: public interest 70", () => {
    const s = opened();
    expect(campaignOf(advance(s, 1))?.milestones[2]?.met).toBe(false);
    const popular: Station = { ...s, campaign: { ...campaign(s), publicInterest: 70 } };
    expect(campaignOf(popular)?.fundingPerOrbit).toBeCloseTo(5, 9);
    expect(campaignOf(advance(popular, 1))?.milestones[2]).toMatchObject({ label: "Reach $5M an orbit of funding", met: true });
  });
});

describe("a save from chapter 3 before it existed", () => {
  it("gets the opening when it loads: spares, and the first leak to come", () => {
    const s = createCampaign(1);
    const old: Station = { ...s, campaign: { ...campaign(s), chapter: 3 } };
    const loaded = loadStation(saveStation(old));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).cargo.spares).toBe((campaign(old).cargo.spares ?? 0) + 50);
    expect(campaign(loaded.station).debris).toMatchObject({ held: true, firstLeakAt: old.tick + 3 * TICKS_PER_ORBIT });
    // Loading again doesn't open it twice.
    const again = loadStation(saveStation(loaded.station));
    if (!again.ok) throw new Error(again.message);
    expect(campaign(again.station).cargo.spares).toBe(campaign(loaded.station).cargo.spares);
  });
});
