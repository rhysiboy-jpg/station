// The Debris crossing and Shelter (#160): forecast 45 orbits into chapter 3,
// with mission control's news growing urgent; three passes 2 orbits apart,
// each a quarter orbit of 4 to 6 strikes; a warning before each offers
// Shelter, which keeps crew from being stranded but stops their jobs; coming
// through is the chapter's last milestone. All saved.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  CHAPTERS,
  createCampaign,
  CROSSING,
  hatchesOf,
  crossingStatus,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  withLeak,
  type Command,
  type CommandResult,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { stepCrossing } from "./crossing";
import { jobAssignments } from "./jobs";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const news = (station: Station) => campaign(station).news.map((n) => n.text);

/** Chapter 3 just opened, with the east side forward. */
function opened(): Station {
  const s = createCampaign(1);
  const finishing: Station = { ...s, campaign: { ...campaign(s), chapter: 2, milestonesMet: CHAPTERS[1]?.milestones.map((_, i) => i) ?? [] } };
  return run(stepChapters(finishing), { type: "set-attitude", attitude: "east" });
}

/** The crossing brought forward to start `orbits` from now, so a test needn't play 45 orbits. */
function soon(station: Station, orbits: number): Station {
  const x = campaign(station).crossing;
  if (!x) throw new Error("no crossing");
  return { ...station, campaign: { ...campaign(station), crossing: { ...x, at: station.tick + orbits * TICKS_PER_ORBIT } } };
}

/** Steps the crossing alone, tick by tick, collecting its news with when it came. */
function crossingOnly(station: Station, ticks: number): { station: Station; said: { tick: number; text: string }[] } {
  let s = station;
  const said: { tick: number; text: string }[] = [];
  for (let i = 0; i < ticks; i++) {
    const before = campaign(s).news.length;
    s = stepCrossing({ ...s, tick: s.tick + 1 });
    for (const n of campaign(s).news.slice(before)) said.push({ tick: n.tick, text: n.text });
  }
  return { station: s, said };
}

describe("the debris crossing", () => {
  it("is forecast 45 orbits after chapter 3 opens", () => {
    const s = opened();
    expect(campaign(s).crossing?.at).toBe(s.tick + CROSSING.afterOrbits * TICKS_PER_ORBIT);
    expect(crossingStatus(s)).toMatchObject({ phase: "coming", pass: 1, passes: 3, ticks: CROSSING.afterOrbits * TICKS_PER_ORBIT });
  });

  it("grows more urgent in the news at 20, 10, 5 and 1 orbits to go", () => {
    const { said } = crossingOnly(soon(opened(), 21), 21 * TICKS_PER_ORBIT - 5);
    const urgent = said.filter((n) => n.text.startsWith("Mission control:")).map((n) => n.text);
    expect(urgent).toHaveLength(4);
    expect(urgent[1]).toMatch(/^Mission control: 10 orbits to the debris crossing/);
  });

  it("is three passes 2 orbits apart, each a quarter orbit with 4 to 6 strikes, each warned a quarter orbit ahead", () => {
    const start = soon(opened(), 1);
    const at = campaign(start).crossing?.at as number;
    const { station, said } = crossingOnly(start, 6 * TICKS_PER_ORBIT);
    for (let pass = 0; pass < 3; pass++) {
      const from = at + pass * 2 * TICKS_PER_ORBIT;
      const warning = said.find((n) => n.text.startsWith(`Pass ${pass + 1} of 3 of the debris crossing begins`));
      expect(warning?.tick).toBe(from - TICKS_PER_ORBIT / 4);
      const strikes = said.filter((n) => n.text.startsWith("Debris") && n.tick >= from && n.tick < from + TICKS_PER_ORBIT / 4);
      expect(strikes.length).toBeGreaterThanOrEqual(4);
      expect(strikes.length).toBeLessThanOrEqual(6);
    }
    // No strikes from the crossing outside its passes.
    expect(said.filter((n) => n.text.startsWith("Debris") && ![0, 1, 2].some((p) => n.tick >= at + p * 2 * TICKS_PER_ORBIT && n.tick < at + p * 2 * TICKS_PER_ORBIT + 300))).toEqual([]);
    expect(crossingStatus(station)?.phase).toBe("through");
    expect(campaign(station).crossing?.through).toBe(true);
  });

  it("comes through as the chapter's last milestone", () => {
    const s = opened();
    const through: Station = { ...s, campaign: { ...campaign(s), crossing: { ...(campaign(s).crossing as NonNullable<Station["campaign"]>["crossing"] & object), through: true, passesDone: 3 } } };
    const milestones = campaignOf(advance(through, 1))?.milestones;
    expect(milestones?.[3]).toMatchObject({ label: "Come through the debris crossing without being abandoned", met: true });
  });

  it("pauses paced strikes from its warning to its last pass", () => {
    const s = soon(opened(), 1);
    const released: Station = { ...s, campaign: { ...campaign(s), debris: { random: 5, nextAt: s.tick + TICKS_PER_ORBIT, firstLeak: "patched" } } };
    const later = advance(released, TICKS_PER_ORBIT + 5);
    // Its strike was due in the crossing, so it's put off until after the last pass.
    expect(campaign(later).debris?.nextAt).toBeGreaterThan((campaign(later).crossing?.at as number) + 4 * TICKS_PER_ORBIT);
  });
});

describe("shelter", () => {
  it("can be ordered only once a pass is warned of", () => {
    const s = soon(opened(), 1);
    expect(applyCommand(s, { type: "shelter" })).toMatchObject({ ok: false, reason: "not-now" });
    expect(applyCommand(createCampaign(1), { type: "shelter" })).toMatchObject({ ok: false, reason: "no-crossing" });
    const warned = advance(s, TICKS_PER_ORBIT * 0.8);
    expect(crossingStatus(warned)).toMatchObject({ phase: "warning", canShelter: true });
    expect(applyCommand(warned, { type: "shelter" }).ok).toBe(true);
  });

  describe("coming back (#219)", () => {
    // Between passes 1 and 2, with the habitat's 2 crew sheltering in the escape vehicle.
    const HUB = 1;
    const HAB = 3;
    const LSS = 4;
    const between = (change: (s: Station) => Station = (s) => s): Station => {
      const s = opened();
      const x = campaign(s).crossing;
      if (!x) throw new Error("no crossing");
      const v = s.modules.find((m) => m.type === "crew-vehicle")?.id as number;
      const modules = s.modules.map((m) => (m.id === v ? { ...m, crew: 2 } : m.id === HAB ? { ...m, crew: 0 } : m));
      const crossing = { ...x, at: s.tick, passesDone: 1, passesScheduled: 1, warned: 1, sheltered: [{ from: HAB, to: v, crew: 2 }], shelterHatches: [] };
      return change({ ...s, modules, campaign: { ...campaign(s), crossing } });
    };
    const step = (s: Station) => stepCrossing({ ...s, tick: s.tick + 1 });
    const crewIn = (s: Station, id: number) => s.modules.find((m) => m.id === id)?.crew ?? 0;
    const vehicle = (s: Station) => s.modules.find((m) => m.type === "crew-vehicle")?.id as number;

    it("brings back whoever can come when a group splits", () => {
      // Only the life support module is fit, with room for one more.
      const s = between((s) => ({ ...s, pressure: { ...s.pressure, [HAB]: 0, [HUB]: 0 }, modules: s.modules.map((m) => (m.id === LSS ? { ...m, crew: 1 } : m)) }));
      const after = step(s);
      expect(crewIn(after, LSS)).toBe(2);
      expect(crewIn(after, vehicle(after))).toBe(1);
    });

    it("never into a burning module", () => {
      const after = step(between((s) => ({ ...s, fires: [{ moduleId: HAB, size: "small", since: s.tick }] })));
      expect(crewIn(after, HAB)).toBe(0);
    });

    it("ends the shelter when the station's air is fine but full: the hatches open and the crew stay aboard", () => {
      const full = between((s) => {
        const v = vehicle(s);
        const shut = hatchesOf(s).filter(({ connection: { a, b } }) => a.moduleId === v || b.moduleId === v).map((h) => h.key);
        const x = { ...(campaign(s).crossing as NonNullable<Station["campaign"]>["crossing"] & object), shelterHatches: shut };
        const modules = s.modules.map((m) => (m.type === "crew-vehicle" ? m : { ...m, crew: 99 }));
        return { ...s, modules, closedHatches: shut, campaign: { ...campaign(s), crossing: x } };
      });
      expect(full.closedHatches.length).toBeGreaterThan(0);
      const after = step(full);
      expect(crewIn(after, vehicle(after))).toBe(2);
      expect(crossingStatus(after)).toMatchObject({ sheltered: 0 });
      expect(after.closedHatches).toEqual([]);
    });

    it("only where a way through the hatches leads", () => {
      const s = between();
      const hatch = hatchesOf(s).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(HUB) && [a.moduleId, b.moduleId].includes(HAB))?.key as string;
      const after = step({ ...s, closedHatches: [hatch] });
      expect(crewIn(after, HAB)).toBe(0);
    });
  });

  it("is refused into a burning escape vehicle (#219)", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const v = warned.modules.find((m) => m.type === "crew-vehicle")?.id as number;
    expect(applyCommand({ ...warned, fires: [{ moduleId: v, size: "small", since: warned.tick }] }, { type: "shelter" })).toMatchObject({ ok: false });
  });

  it("never puts crew in a visitors' spacecraft (#218)", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const own = warned.modules.find((m) => m.type === "crew-vehicle")?.id;
    // The only escape vehicle is a visitors' spacecraft: there's nowhere for the crew to shelter.
    const visiting = { ...warned, modules: warned.modules.map((m) => (m.id === own ? { ...m, crew: 0, hostFor: 99, visitors: 1 } : m)) };
    expect(applyCommand(visiting, { type: "shelter" })).toMatchObject({ ok: false, reason: "no-seats" });
  });

  it("puts the crew in the escape vehicles with the hatches shut; they do no jobs, can't be stranded, and come back when the pass ends", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const sheltered = run(warned, { type: "shelter" });
    const ev = sheltered.modules.find((m) => m.type === "crew-vehicle");
    expect(ev?.crew).toBe(2);
    expect(sheltered.modules.filter((m) => m.type !== "crew-vehicle").every((m) => m.crew === 0)).toBe(true);
    expect(sheltered.closedHatches.length).toBeGreaterThan(0);
    expect(crossingStatus(sheltered)).toMatchObject({ sheltered: 2, canShelter: false });
    expect(applyCommand(sheltered, { type: "shelter" })).toMatchObject({ ok: false, reason: "sheltering" });
    // A quiet pass: out again when it ends, with the hatches open.
    const passOver = advance(sheltered, TICKS_PER_ORBIT * 0.55);
    expect(passOver.abandoned).toBe(false);
    expect(crossingStatus(passOver)).toMatchObject({ sheltered: 0 });
    expect(passOver.closedHatches).toEqual([]);
    expect(passOver.modules.find((m) => m.id === 3)?.crew).toBeGreaterThan(0);
  });

  it("does no job of any kind while sheltering, not even leak work next to their vehicle (#315)", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const v = warned.modules.find((m) => m.type === "crew-vehicle")?.id as number;
    const at = hatchesOf(warned).map(({ connection: { a, b } }) => (a.moduleId === v ? b.moduleId : b.moduleId === v ? a.moduleId : 0)).find((id) => id > 0) as number;
    const leaking = withLeak(warned, at, "small");
    const queued = run(leaking, { type: "queue-find-leak", moduleId: at });
    const job = campaign(queued).jobs.at(-1)?.id as number;
    expect(jobAssignments(queued).workers.has(job)).toBe(true);
    const sheltered = run(queued, { type: "shelter" });
    expect(jobAssignments(sheltered).workers.size).toBe(0);
    // It waits, and is worked once they're back.
    const x = campaign(sheltered).crossing as NonNullable<NonNullable<Station["campaign"]>["crossing"]>;
    const back: Station = { ...queued, campaign: { ...campaign(queued), crossing: { ...x, sheltered: [], shelterHatches: [] } } };
    expect(jobAssignments(back).workers.has(job)).toBe(true);
  });

  it("keeps crew in the escape vehicles past the pass while the station's air isn't fit, until it is", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const sheltered = run(warned, { type: "shelter" });
    // Two large holes in the habitat during the pass, and nothing else (the pass's own strikes taken out): the
    // station goes red, but the crew are safe.
    const inPass = advance(sheltered, TICKS_PER_ORBIT * 0.25);
    const quiet: Station = { ...inPass, leaks: [], damaged: [], campaign: { ...campaign(inPass), crossing: { ...(campaign(inPass).crossing as NonNullable<Station["campaign"]>["crossing"] & object), strikes: [] } } };
    const holed = withLeak(withLeak(quiet, 3, "large"), 3, "large");
    const passOver = advance(holed, TICKS_PER_ORBIT * 0.3);
    expect(passOver.abandoned).toBe(false);
    expect(crossingStatus(passOver)).toMatchObject({ sheltered: 2 });
    expect(passOver.closedHatches.length).toBeGreaterThan(0);
    expect(news(passOver).join(" ")).toMatch(/2 crew stay in the escape vehicles/);
    // Sealing off the holed habitat lets the rest fill back up; then they come back.
    const around = hatchesOf(passOver).filter(({ closed, connection: { a, b } }) => !closed && (a.moduleId === 3 || b.moduleId === 3));
    const sealed = run(passOver, ...around.map((h): Command => ({ type: "toggle-hatch", hatch: h.key, seal: 3 })));
    const back = advance(sealed, TICKS_PER_ORBIT);
    expect(back.abandoned).toBe(false);
    expect(crossingStatus(back)).toMatchObject({ sheltered: 0 });
    expect(news(back)).toContain("The station's air is fit again: the sheltering crew are back aboard.");
  });

  it("keeps crew from jobs while they shelter", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const searching = run(warned, { type: "queue-find-leak", moduleId: 3 }, { type: "shelter" });
    const later = advance(searching, 100);
    expect(campaign(later).jobs[0]?.progress).toBe(0);
  });

  it("unsheltered, crew keep working, and can be stranded", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const holed = withLeak(advance(warned, TICKS_PER_ORBIT * 0.25), 3, "large");
    expect(advance(holed, TICKS_PER_ORBIT).abandoned).toBe(true);
  });
});

describe("saves", () => {
  it("keep the crossing's schedule and shelter, and carry on identically", () => {
    const warned = advance(soon(opened(), 1), TICKS_PER_ORBIT * 0.8);
    const sheltered = advance(run(warned, { type: "shelter" }), 200);
    const loaded = loadStation(saveStation(sheltered));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).crossing).toEqual(campaign(sheltered).crossing);
    expect(news(advance(loaded.station, 400))).toEqual(news(advance(sheltered, 400)));
  });
});
