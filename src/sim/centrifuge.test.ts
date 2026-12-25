// The Centrifuge (#255, R31): a Spin hub and its ring, the envelope it keeps clear, spin-up, Fatigue at half the
// rate and recovery in the ring, and the spin disturbing labs near the hub.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  blocOf,
  campaignOf,
  CENTRIFUGE,
  CHAPTERS,
  createCampaign,
  FATIGUE,
  isFatigued,
  labDisturbance,
  loadStation,
  moduleUnlocked,
  moduleWaitsOf,
  saveStation,
  STORY_SPONSORS,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";
import { envelopePreview, spinEnvelope, stepSpinUp, workingRings } from "./centrifuge";
import { finishDocking } from "./docking";
import { fitEquipment, hardpointsOf } from "./equipment";
import { memberFatigueRate, stepFatigue } from "./fatigue";
import { checkPlacement } from "./placement";
import { unlockReports } from "./unlocks";
import type { PowerReport } from "./power";
import { bedsOf, newModule, type PlacedModule } from "./station";

const ORBIT = TICKS_PER_ORBIT;
const campaign = (s: Station) => s.campaign as NonNullable<Station["campaign"]>;
// The starting station: docking hub (1), truss (2), habitat (3) at (0,1), life support (4) at (0,4) with its south port at (0,5).
const HABITAT = 3;
const LIFE_SUPPORT = 4;
const SPIN = 10;
const RING = 11;
const hubAt = { type: "spin-hub" as const, position: { x: 0, y: 6 }, rotation: 0 as const };
const ringAt = { type: "centrifuge-ring" as const, position: { x: -3, y: 8 }, rotation: 0 as const };

/** Free play from orbit 300, Fatigue counting from orbit 260. */
function freePlay(standing: Record<string, number> = {}): Station {
  const s = { ...createCampaign(1), tick: 300 * ORBIT };
  const done: Station = {
    ...s,
    campaign: {
      ...campaign(s),
      chapter: CHAPTERS.length,
      money: 500,
      standing,
      fatigueSince: 260 * ORBIT,
      complete: { orbits: 300, difficulty: "standard", orbit: "LEO", seed: 1, money: 100, peakInterest: 80, contracts: 40, breakthroughs: [], favoured: [] },
    },
  };
  const r = applyCommand(done, { type: "carry-on" });
  if (!r.ok) throw new Error(r.message);
  return r.station;
}

/** The station with a Spin hub below the life support module and, if asked, its ring. */
function withCentrifuge(s: Station, ring: Partial<PlacedModule> | false = {}): Station {
  const modules = [...s.modules, newModule(SPIN, hubAt)];
  if (ring) modules.push({ ...newModule(RING, ringAt), ...ring });
  return { ...s, modules, nextModuleId: RING + 1 };
}

const reason = (s: Station, p: Parameters<typeof checkPlacement>[1]) => {
  const r = checkPlacement(s, p);
  return r.ok ? "ok" : r.reason;
};
const noPower = { modules: {} } as unknown as PowerReport;

describe("the Centrifuge's envelope (#255)", () => {
  it("is the 9×3 cells around where the ring goes, the hub's own cell apart", () => {
    const cells = spinEnvelope(hubAt);
    expect(cells.size).toBe(26);
    expect(cells.has("-4,7") && cells.has("4,9") && cells.has("0,8")).toBe(true);
    expect(cells.has("0,7")).toBe(false);
    expect(cells.has("5,8") || cells.has("0,10")).toBe(false);
  });

  it("takes the ring at the hub's Spin port, and refuses anything else inside it, saying why", () => {
    const s = withCentrifuge(freePlay(), false);
    expect(reason(s, ringAt)).toBe("ok");
    // A corridor at the Spin port, or anywhere in the envelope.
    expect(reason(s, { type: "corridor", position: { x: 0, y: 8 }, rotation: 0 })).toBe("in-spin-envelope");
    const r = checkPlacement(s, { type: "truss", position: { x: 3, y: 7 }, rotation: 0 });
    expect(!r.ok && r.message).toMatch(/spin envelope/);
  });

  it("joins the ring only to a Spin hub's Spin port", () => {
    const s = freePlay();
    // Across the life support module's south port: a module port.
    const r = checkPlacement(s, { type: "centrifuge-ring", position: { x: -3, y: 6 }, rotation: 0 });
    expect(r).toMatchObject({ ok: false, reason: "wrong-port" });
    expect(!r.ok && r.message).toMatch(/only a Spin hub's Spin port/);
    const away = checkPlacement(s, { type: "centrifuge-ring", position: { x: 4, y: 12 }, rotation: 0 });
    expect(!away.ok && away.message).toMatch(/only a Spin hub's Spin port/);
  });

  it("refuses a hub whose envelope isn't clear", () => {
    const s = freePlay();
    const blocked = { ...s, modules: [...s.modules, newModule(20, { type: "core-node", position: { x: 3, y: 9 }, rotation: 0 })] };
    const r = checkPlacement(blocked, hubAt);
    expect(r).toMatchObject({ ok: false, reason: "in-spin-envelope" });
    expect(!r.ok && r.message).toMatch(/envelope isn't clear/);
    expect(reason(s, hubAt)).toBe("ok");
  });

  it("keeps external equipment from hanging into it", () => {
    const s = withCentrifuge(freePlay());
    // A corridor beside the envelope: its west hardpoint faces (4,8), inside it.
    const corridor = newModule(30, { type: "corridor", position: { x: 5, y: 7 }, rotation: 0 });
    const t = { ...s, modules: [...s.modules, corridor] };
    const west = hardpointsOf(t, corridor).find((h) => h.side === "west");
    expect(west?.inEnvelope).toBe(true);
    const r = fitEquipment(t, corridor, { kind: "hardpoint", index: west?.index ?? -1 }, "radiator");
    expect(!r.ok && r.message).toMatch(/spin envelope/);
  });

  it("is what the placement preview marks: the station's hubs' and the previewed hub's", () => {
    expect(envelopePreview(freePlay(), undefined)).toEqual([]);
    expect(envelopePreview(freePlay(), hubAt)).toHaveLength(26);
    expect(envelopePreview(withCentrifuge(freePlay(), false), { type: "corridor", position: { x: 9, y: 9 }, rotation: 0 })).toHaveLength(26);
  });
});

describe("the Centrifuge unlock (#255)", () => {
  it("is Free play's: $250M over 12 orbits, letting both parts be ordered", () => {
    const s = freePlay();
    expect(campaignOf(s)?.unlocks.find((u) => u.id === "centrifuge")).toMatchObject({ status: "available", price: 250, orbits: 12 });
    expect(moduleUnlocked(s, "spin-hub") || moduleUnlocked(s, "centrifuge-ring")).toBe(false);
    const r = applyCommand(s, { type: "develop", unlock: "centrifuge" });
    if (!r.ok) throw new Error(r.message);
    expect(campaign(r.station).money).toBe(250);
    expect(moduleUnlocked(r.station, "spin-hub")).toBe(false);
    const developed = advance(r.station, 12 * ORBIT);
    expect(moduleUnlocked(developed, "spin-hub") && moduleUnlocked(developed, "centrifuge-ring")).toBe(true);
  });

  it("costs half while the Talon Compact is Favoured: its Free play capstone", () => {
    const c = { ...campaign(createCampaign(1)), chapter: 6 };
    const sponsor = Object.keys(STORY_SPONSORS).find((n) => blocOf(c, n) === "talon") as string;
    const s = freePlay({ [sponsor]: 2 });
    expect(unlockReports(s).find((u) => u.id === "centrifuge")).toMatchObject({ partner: "talon", partnerDiscount: 125 });
    const r = applyCommand(s, { type: "develop", unlock: "centrifuge" });
    if (!r.ok) throw new Error(r.message);
    expect(campaign(s).money - campaign(r.station).money).toBeCloseTo(125, 6);
  });
});

describe("the Centrifuge ring's spin-up (#255)", () => {
  it("starts when the ring has docked, and counts no beds and takes no crew until it's done", () => {
    const s = freePlay();
    const docking = withCentrifuge(s, { attachment: { stage: "docking", until: s.tick } });
    const docked = finishDocking(docking);
    const ring = docked.station.modules.find((m) => m.id === RING) as PlacedModule;
    expect(ring.attachment).toBeUndefined();
    expect(ring.spinUntil).toBe(s.tick + CENTRIFUGE.spinUpOrbits * ORBIT);
    expect(docked.news.join(" ")).toMatch(/spins up over 4 orbits/);
    expect(bedsOf(docked.station.modules)).toBe(bedsOf(s.modules));
    const move = applyCommand(docked.station, { type: "move-crew", from: HABITAT, to: RING });
    expect(!move.ok && move.message).toMatch(/still spinning up/);
    // Shown as a wait, not a warning.
    const half = { ...docked.station, tick: s.tick + 2 * ORBIT };
    expect(moduleWaitsOf(half).find((w) => w.moduleId === RING)).toMatchObject({ kind: "spin-up", progress: 0.5 });
  });

  it("finishes after 4 orbits: the ring's 8 beds count, with news", () => {
    const s = withCentrifuge(freePlay(), { spinUntil: 304 * ORBIT });
    expect(stepSpinUp({ ...s, tick: 304 * ORBIT - 1 })).toEqual({ ...s, tick: 304 * ORBIT - 1 });
    const ready = stepSpinUp({ ...s, tick: 304 * ORBIT });
    expect(ready.modules.find((m) => m.id === RING)?.spinUntil).toBeUndefined();
    expect(bedsOf(ready.modules)).toBe(bedsOf(s.modules) + 8);
    expect(campaign(ready).news.at(-1)?.text).toMatch(/spun up: its 8 beds are ready/);
  });

  it("is kept in a save, with a member's recovery", () => {
    const s = withCentrifuge(freePlay(), { spinUntil: 304 * ORBIT });
    const c = campaign(s);
    const t = { ...s, campaign: { ...c, members: c.members.map((p, i) => (i === 0 ? { ...p, recovering: true as const } : p)) } };
    const loaded = loadStation(saveStation(t));
    if (!loaded.ok) throw new Error(loaded.message);
    const back = loaded.station;
    expect(back.modules.find((m) => m.id === RING)?.spinUntil).toBe(304 * ORBIT);
    expect(campaign(back).members[0]?.recovering).toBe(true);
  });
});

/** The station with a spun-up ring, and the first crew member moved into it. */
function sleepingInRing(s: Station): Station {
  const t = withCentrifuge(s);
  const c = campaign(t);
  const [first] = c.members;
  return {
    ...t,
    modules: t.modules.map((m) => (m.id === RING ? { ...m, crew: 1 } : m.id === first?.moduleId ? { ...m, crew: m.crew - 1 } : m)),
    campaign: { ...c, members: c.members.map((p) => (p === first ? { ...p, moduleId: RING } : p)) },
  };
}

describe("Fatigue in the Centrifuge ring (#255)", () => {
  it("comes at half the rate for crew sleeping in a working ring, and only while the hub is online and it's spun up", () => {
    // Crew who came aboard an orbit ago: not fatigued.
    const fresh = sleepingInRing(freePlay());
    const s = { ...fresh, campaign: { ...campaign(fresh), members: campaign(fresh).members.map((p) => ({ ...p, arrived: fresh.tick - ORBIT })) } };
    const [inRing, outside] = campaign(s).members;
    if (!inRing || !outside) throw new Error("needs two crew");
    expect(workingRings(s).has(RING)).toBe(true);
    expect(memberFatigueRate(s, noPower, inRing)).toBe(0.5);
    expect(memberFatigueRate(s, noPower, outside)).toBe(1);
    expect(workingRings({ ...s, offline: [SPIN] }).size).toBe(0);
    expect(workingRings({ ...s, modules: s.modules.map((m) => (m.id === RING ? { ...m, spinUntil: s.tick + 1 } : m)) }).size).toBe(0);
    const after = stepFatigue(s, noPower);
    expect(campaign(after).members[0]?.rest).toBe(0.5);
    expect(campaign(after).members[1]?.rest).toBeUndefined();
  });

  it("stacks with Exercise kits that keep everyone fit: about 0.4×", () => {
    const s = sleepingInRing(freePlay());
    const kits = {
      ...s,
      modules: s.modules.map((m) => (m.id === HABITAT ? { ...m, slots: m.slots.map(() => "exercise-kit" as const) } : m)),
    };
    const running = { modules: Object.fromEntries(kits.modules.map((m) => [m.id, { running: { slots: m.slots.map(() => m.id === HABITAT) } }])) } as unknown as PowerReport;
    expect(memberFatigueRate(kits, running, campaign(kits).members[0] as never)).toBeCloseTo(0.375);
  });

  it("lets a fatigued crew member recover in the ring: fresh after 10 orbits, without going home", () => {
    // Everyone arrived well before Fatigue began counting: 40 orbits aboard, past Standard's threshold.
    let s = sleepingInRing(freePlay());
    const c = campaign(s);
    s = { ...s, campaign: { ...c, members: c.members.map((p) => ({ ...p, arrived: 0 })) } };
    const p0 = () => campaign(s).members[0] as NonNullable<ReturnType<typeof campaign>["members"][number]>;
    const p1 = () => campaign(s).members[1] as NonNullable<ReturnType<typeof campaign>["members"][number]>;
    expect(isFatigued(s, p0())).toBe(true);
    for (let i = 0; i < 5 * ORBIT; i++) s = stepFatigue({ ...s, tick: s.tick + 1 }, noPower);
    expect(p0().recovering).toBe(true);
    expect(isFatigued(s, p1())).toBe(true);
    for (let i = 0; i < 5 * ORBIT + 1; i++) s = stepFatigue({ ...s, tick: s.tick + 1 }, noPower);
    expect(p0().recovering).toBeUndefined();
    expect(isFatigued(s, p0())).toBe(false);
    expect(FATIGUE.orbits.standard).toBeGreaterThan(10);
  });
});

describe("the Centrifuge's spin disturbs labs near its hub (#255)", () => {
  it("disturbs a lab joined to the hub, or joined to a module joined to it, and nothing further, while the hub is online", () => {
    const s = withCentrifuge(freePlay());
    expect(labDisturbance(s, LIFE_SUPPORT)).toEqual({ cause: "spin", text: "the Centrifuge spinning next door" });
    expect(labDisturbance(s, HABITAT)).toEqual({ cause: "spin", text: "the Centrifuge spinning nearby" });
    expect(labDisturbance(s, 1)?.cause).not.toBe("spin");
    expect(labDisturbance({ ...s, offline: [SPIN] }, LIFE_SUPPORT)).toBeNull();
    // A hub with no ring doesn't spin.
    expect(labDisturbance(withCentrifuge(freePlay(), false), LIFE_SUPPORT)).toBeNull();
  });
});
