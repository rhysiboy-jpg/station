import { describe, expect, it } from "vitest";
import {
  advance,
  campaignOf,
  CHAPTERS,
  createCampaign,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";

const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const milestones = (station: Station) => report(station).milestones.map((m) => m.met);
/** Patches the campaign state, as if things had happened. */
const withCampaign = (station: Station, patch: Partial<NonNullable<Station["campaign"]>>): Station => ({
  ...station,
  campaign: { ...campaign(station), ...patch },
});

describe("chapter 1", () => {
  it("opens the campaign, with its milestones unmet", () => {
    const station = createCampaign(1);

    expect(report(station).chapter).toBe(1);
    expect(report(station).chapterTitle).toBe(CHAPTERS[0]?.title);
    expect(milestones(station)).toEqual([false, false, false, false]);
  });

  it("ticks off keeping the crew safe after a few orbits", () => {
    const station = advance(createCampaign(1), 3 * TICKS_PER_ORBIT);

    expect(milestones(station)[0]).toBe(true);
  });

  it("ticks off a first launch arriving, a first install, and a first commercial contract, and keeps them met", () => {
    const station = withCampaign(createCampaign(1), { record: { launchesArrived: 1, installs: 1 }, completed: [{ id: "sleep-study", kind: "commercial" as const }] });
    const later = advance(station, 1);

    expect(milestones(later).slice(1)).toEqual([true, true, true]);
    // Met milestones stay met.
    const forgotten = withCampaign(later, { completed: [] });
    expect(milestones(advance(forgotten, 1)).slice(1)).toEqual([true, true, true]);
  });

  it("is finished when every milestone is met: public interest rises, news, the next chapter opens and the board is redrawn", () => {
    const station = withCampaign(advance(createCampaign(1), 3 * TICKS_PER_ORBIT - 1), {
      record: { launchesArrived: 1, installs: 1 },
      completed: [{ id: "sleep-study", kind: "commercial" as const }],
    });
    const before = report(station);
    const done = advance(station, 1);

    expect(report(done).chapter).toBe(2);
    expect(report(done).publicInterest).toBeGreaterThan(before.publicInterest);
    expect(report(done).news.some((n) => n.text.includes(CHAPTERS[0]?.title ?? "?"))).toBe(true);
    expect(report(done).board.map((o) => o.offerId)).not.toEqual(before.board.map((o) => o.offerId));
    expect(milestones(done)).toEqual([false, false, false]);
  });
});

describe("chapter 2", () => {
  const inChapter2 = () => withCampaign(createCampaign(1), { chapter: 2, chapterStartTick: 0, milestonesMet: [] });

  it("makes the lab available", () => {
    expect(report(inChapter2()).unlocks.find((u) => u.id === "lab")?.status).toBe("developed");
  });

  it("offers research contracts, which chapter 1 never does", () => {
    const boards = (chapter: number) =>
      // Jump to the tick before the board's redraw rather than simulating up to it.
      Array.from({ length: 12 }, (_, i) => {
        const station = { ...withCampaign(createCampaign(i + 1), { chapter }), tick: 4 * TICKS_PER_ORBIT - 1 };
        return report(advance(station, 1)).board.map((o) => o.contract);
      }).flat();

    expect(boards(1).some((k) => k.kind === "research")).toBe(false);
    expect(boards(2).some((k) => k.kind === "research")).toBe(true);
  });

  it("ticks off a docked and hooked-up lab, four experiments delivered (#204), and 4 crew, then is finished", () => {
    const base = inChapter2();
    const lab = { id: 9, type: "lab" as const, position: { x: -1, y: -2 }, rotation: 180 as const, slots: [null, null, null, null], hardpoints: [null, null], crew: 2 };
    // 4 crew: the 2 in the habitat and 2 in the lab; one experiment delivered so far.
    const station = withCampaign({ ...base, modules: [...base.modules, lab], nextModuleId: 10 }, { completed: [{ id: "cool-flames", kind: "research" as const }] });
    const later = advance(station, 1);
    expect(milestones(later)).toEqual([true, false, true]);

    const four = ["cool-flames", "protein-crystals", "sleep-study", "bone-cells"].map((id) => ({ id, kind: "research" as const }));
    expect(milestones(advance(withCampaign(later, { completed: four.slice(0, 3) }), 1))).toEqual([true, false, true]);
    const done = advance(withCampaign(later, { completed: four }), 1);
    expect(report(done).chapter).toBe(3);
    expect(report(done).news.at(-1)?.text).toMatch(/Science station/);
  });

  it("isn't finished by a lab still waiting for its hook-up", () => {
    const base = inChapter2();
    const lab = { id: 9, type: "lab" as const, position: { x: -1, y: -2 }, rotation: 180 as const, slots: [null, null, null, null], hardpoints: [null, null], crew: 0, attachment: { stage: "hook-up" as const } };

    expect(milestones(advance({ ...base, modules: [...base.modules, lab], nextModuleId: 10 }, 1))[0]).toBe(false);
  });
});

describe("after chapter 2", () => {
  it("play goes on, with contracts still offered", () => {
    const station = withCampaign(createCampaign(1), { chapter: CHAPTERS.length + 1, chapterStartTick: 0, milestonesMet: [] });
    const later = advance(station, 4 * TICKS_PER_ORBIT);

    expect(report(later).chapterTitle).toBeNull();
    expect(report(later).milestones).toEqual([]);
    expect(report(later).board.length).toBeGreaterThan(0);
    expect(later.abandoned).toBe(false);
  });
});

describe("a campaign save", () => {
  it("keeps the chapter and its milestones", () => {
    const station = advance(withCampaign(createCampaign(1), { record: { launchesArrived: 1, installs: 0 } }), 5);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});
