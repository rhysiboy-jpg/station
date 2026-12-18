// The self-sufficient run (#242, rule R25): 30 orbits without supplies from
// Earth, counted once a Greenhouse has harvested, the Harvester has delivered
// and a Workshop is joined; a supplies launch lifting off sets it back to zero.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  CHAPTERS,
  createCampaign,
  loadStation,
  resetsRun,
  runOrbits,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { milestoneProgress, openChapter } from "./chapters";
import { capabilityOf, generateContract, sponsorsFor, templatesFor } from "./generator";
import { newModule } from "./station";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ORBIT = TICKS_PER_ORBIT;
const RUN = CHAPTERS[5]?.milestones.findIndex((m) => m.kind === "selfSufficient") ?? -1;

/** Chapter 6, its first three milestones met: a harvest in, a delivery taken, a Workshop joined. */
function ready(): Station {
  const s = createCampaign(1);
  const id = s.nextModuleId;
  const shop = newModule(id, { type: "workshop", position: { x: 1, y: 6 }, rotation: 0 });
  const c = campaign(s);
  return {
    ...s,
    nextModuleId: id + 1,
    modules: [...s.modules, shop],
    campaign: { ...c, chapter: 6, fatigueSince: 0, money: 500, harvests: 1, harvester: { nextAt: 100 * ORBIT, delivered: 1 }, milestonesMet: [0, 1] },
  };
}

const order = (s: Station, manifest: { food: number; water: number; equipment?: Record<string, number>; spares?: number }) => {
  const r = applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: campaignOf(s)!.windows[0] ?? 2 * ORBIT, manifest: { equipment: {}, ...manifest } });
  if (!r.ok) throw new Error(r.message);
  return r.station;
};

describe("the self-sufficient run (#242)", () => {
  it("waits for a harvest, a delivery and a Workshop, saying what for", () => {
    const s = { ...ready(), campaign: { ...campaign(ready()), harvests: undefined } };
    const later = advance(s, ORBIT);
    expect(campaign(later).runSince).toBeUndefined();
    expect(milestoneProgress(later)[RUN]?.progress).toBe("Starts with a first harvest");
  });

  it("starts once all three are in, with news, and counts its orbits", () => {
    const s = advance(ready(), 1);
    expect(campaign(s).runSince).toBeDefined();
    expect(campaign(s).news.some((n) => n.text.startsWith("The self-sufficient run has begun"))).toBe(true);
    const later = advance(s, 12 * ORBIT);
    expect(milestoneProgress(later)[RUN]?.progress).toBe("12 of 30 orbits without supplies from Earth");
  });

  it("is met after 30 orbits in a row without supplies", () => {
    const s = advance(ready(), 30 * ORBIT + 2);
    expect(campaign(s).milestonesMet).toContain(RUN);
    // From chapter 6 the board offers no supplies as a reward in kind: 30 orbits on, every offer is new.
    expect(campaign(s).board.flatMap((o) => o.contract.rewardChoices ?? []).some((r) => r.kind === "supplies")).toBe(false);
  });

  it("goes back to zero when a launch with supplies lifts off, with news", () => {
    const s = advance(ready(), 1);
    const booked = order(s, { food: 20, water: 0 });
    const window = campaign(booked).launches[0]?.window ?? 0;
    const lifted = advance(booked, window - booked.tick + 1);
    // Seed 1 doesn't scrub this launch: it lifts off at its window.
    expect(lifted.campaign?.launches.some((l) => l.scrubbed)).toBe(false);
    expect(campaign(lifted).runSince).toBe(window);
    expect(campaign(lifted).news.some((n) => n.text.startsWith("A launch with supplies lifted off"))).toBe(true);
  });

  it("is left alone by a launch of equipment alone, and the planner warns only about supplies", () => {
    const s = advance(ready(), 1);
    expect(resetsRun(s, { equipment: { battery: 1 }, food: 0, water: 0 })).toBe(false);
    expect(resetsRun(s, { equipment: {}, food: 0, water: 0, spares: 10 })).toBe(true);
    const booked = order(s, { food: 0, water: 0, equipment: { battery: 1 } });
    const window = campaign(booked).launches[0]?.window ?? 0;
    const lifted = advance(booked, window - booked.tick + 1);
    expect(campaign(lifted).runSince).toBe(campaign(s).runSince);
    expect(runOrbits(lifted)).toBeGreaterThan(1);
  });

  it("tells the board the chapter, for its rewards in kind", () => {
    expect(capabilityOf(ready()).chapter).toBe(6);
  });

  it("offers no supplies in kind, and never a missing reward choice when nothing in kind fits", () => {
    // Small pay (under the launch credit's minimum) and no bed spare: before the fix, nothing in kind was left, and the hole broke saves.
    const cap = { ...capabilityOf(ready()), spareBeds: 0 };
    let x = 7;
    const draw = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
    const choices = templatesFor(6)
      .filter((tpl) => tpl.kind === "commercial")
      .flatMap((tpl) => Array.from({ length: 40 }, (_, i) => generateContract(tpl, cap, sponsorsFor(1), draw, i).rewardChoices ?? []))
      .filter((list) => list.length > 0);
    expect(choices.length).toBeGreaterThan(0);
    for (const list of choices) {
      expect(list.every((c) => c !== undefined)).toBe(true);
      expect(list.some((c) => c.kind === "supplies")).toBe(false);
    }
  });

  it("opens chapter 6 with a one-off grant, in the orbit's ledger", () => {
    const grant = CHAPTERS[5]?.opening?.grant;
    expect(grant?.amount).toBe(450);
    const s = createCampaign(1);
    const opened = openChapter(s, 6);
    expect(campaign(opened).money).toBe(campaign(s).money + 450);
    expect(campaign(opened).moneyThisOrbit.at(-1)).toMatchObject({ source: "grant", amount: 450 });
  });

  it("keeps its count in saves", () => {
    const s = advance(ready(), 5 * ORBIT);
    const back = loadStation(saveStation(s));
    if (!back.ok) throw new Error(back.message);
    expect(campaign(back.station).runSince).toBe(campaign(s).runSince);
  });
});
