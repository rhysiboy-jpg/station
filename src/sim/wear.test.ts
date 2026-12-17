// Wear, failures and Service (#164): from chapter 4, running equipment wears;
// past half worn it can fail, becoming Damaged; a Service clears wear first, a
// Repair after. Failures come from a seeded generator of their own.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_STAGES,
  CHAPTERS,
  createCampaign,
  createStation,
  dueForService,
  failureChancePerOrbit,
  isDamaged,
  campaignOf,
  JOB_TICKS,
  loadStation,
  moduleWear,
  mountKey,
  powerOf,
  REPAIR_SPARES,
  saveStation,
  SERVICE_SPARES,
  startWear,
  TICKS_PER_ORBIT,
  WEAR,
  wearOf,
  wornPieces,
  type Command,
  type CommandResult,
  type MountRef,
  type PowerReport,
  type Station,
} from "./index";
import { milestoneProgress, stepChapters } from "./chapters";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const withSpares = (station: Station, spares: number): Station => ({ ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, spares } } });
const withWear = (station: Station, wear: Record<string, number>): Station => ({ ...station, wear });
const reports = (station: Station) => campaignOf(station)?.jobs ?? [];
const news = (station: Station) => campaign(station).news.map((n) => n.text);

// The starting campaign: docking hub (1, a battery), truss (2, two solar panels and a radiator),
// habitat (3), life support (4: oxygen generator, water recycler, a radiator), escape vehicle (5).
const LSS = 4;
const OXYGEN: MountRef = { kind: "slot", index: 0 };
const RADIATOR: MountRef = { kind: "hardpoint", index: 1 };

/** Chapter 4's wear, already running. */
const worn = (seed = 1) => startWear(createCampaign(seed));

/** The wear stage alone, with only the life support module's oxygen generator running. */
function oxygenOnly(station: Station): PowerReport {
  const report = powerOf(station);
  const modules = Object.fromEntries(
    Object.entries(report.modules).map(([id, m]) => [
      id,
      { ...m, running: { slots: m.running.slots.map((_, i) => Number(id) === LSS && i === OXYGEN.index), hardpoints: m.running.hardpoints.map(() => false) } },
    ]),
  );
  return { ...report, modules };
}
const wearTicks = (station: Station, ticks: number, power: PowerReport) => {
  let s = station;
  for (let i = 0; i < ticks; i++) s = CAMPAIGN_STAGES.wear(s, { before: s, after: s, power });
  return s;
};

describe("wear", () => {
  it("doesn't run before chapter 4, in the sandbox or in a challenge", () => {
    expect(advance(createCampaign(1), TICKS_PER_ORBIT).wear).toEqual({});
    expect(advance(createStation(), TICKS_PER_ORBIT).wear).toEqual({});
    expect(dueForService(withWear(createCampaign(1), { [mountKey(LSS, OXYGEN)]: 0.9 }))).toEqual([]);
  });

  it("builds up on running equipment, from none to fully worn in about 60 orbits", () => {
    const fresh = withWear(worn(), {});
    const later = advance(fresh, 6 * TICKS_PER_ORBIT);
    expect(wearOf(later, LSS, OXYGEN)).toBeCloseTo(6 / WEAR.orbitsToWearOut, 3);
    expect(wearOf(later, LSS, RADIATOR)).toBeCloseTo(6 / WEAR.orbitsToWearOut, 3);
    expect(WEAR.orbitsToWearOut).toBe(60);
  });

  it("doesn't build up on equipment that isn't running", () => {
    const fresh = withWear(worn(), {});
    const after = wearTicks(fresh, 100, oxygenOnly(fresh));
    expect(wearOf(after, LSS, OXYGEN)).toBeGreaterThan(0);
    expect(wearOf(after, LSS, RADIATOR)).toBe(0);
    expect(wearOf(after, 2, { kind: "hardpoint", index: 0 })).toBe(0);
  });

  it("is forgotten when the equipment is taken off: new equipment arrives with none", () => {
    const station = withWear(worn(), { [mountKey(LSS, RADIATOR)]: 0.6 });
    const removing = run(station, { type: "queue-removal", moduleId: LSS, mount: RADIATOR });
    const done = advance(removing, (reports(removing)[0]?.duration ?? 0) + 5);
    expect(done.modules.find((m) => m.id === LSS)?.hardpoints[RADIATOR.index]).toBeNull();
    expect(mountKey(LSS, RADIATOR) in done.wear).toBe(false);
  });

  it("is shown per module by the most worn piece, and listed when past half worn", () => {
    const station = withWear(worn(), { [mountKey(LSS, OXYGEN)]: 0.7, [mountKey(LSS, RADIATOR)]: 0.55, [mountKey(2, { kind: "hardpoint", index: 0 })]: 0.3 });
    expect(moduleWear(station)[LSS]).toBe(0.7);
    expect(moduleWear(station)[2]).toBe(0.3);
    expect(dueForService(station).map((p) => [p.moduleId, p.equipment])).toEqual([
      [LSS, "oxygen-generator"],
      [LSS, "radiator"],
    ]);
  });
});

describe("failures", () => {
  it("never come below half worn", () => {
    expect(failureChancePerOrbit(WEAR.safeBelow - 0.01)).toBe(0);
    const station = withWear(worn(), Object.fromEntries(wornPieces(worn()).map((p) => [mountKey(p.moduleId, p.mount), 0.3])));
    // Only from wear: the hub's battery can still Burst (#166), rarely, at any wear. Its fire, once it has used
    // up the oxygen, burns its modules out (#214), damaging what's inside: that's fire, not a wear failure.
    const battery = mountKey(1, { kind: "slot", index: 0 });
    const later = advance(station, 10 * TICKS_PER_ORBIT);
    const burnt = (k: string) => later.burntOut.some((id) => k.startsWith(`${id}:s`));
    expect(later.damaged.filter((k) => k !== battery && !burnt(k))).toEqual([]);
  });

  it("climb past half worn, to about 1 in 4 an orbit at full wear, over many seeds", () => {
    expect(failureChancePerOrbit(1)).toBe(WEAR.failuresPerOrbit);
    expect(failureChancePerOrbit(0.75)).toBeCloseTo(WEAR.failuresPerOrbit / 2, 9);
    let failed = 0;
    const seeds = 300;
    for (let seed = 1; seed <= seeds; seed++) {
      const station = withWear(worn(seed), { [mountKey(LSS, OXYGEN)]: 1 });
      if (wearTicks(station, TICKS_PER_ORBIT, oxygenOnly(station)).damaged.length > 0) failed += 1;
    }
    // A hazard of 0.25 an orbit fails a piece within the orbit about 22% of the time.
    expect(failed / seeds).toBeGreaterThan(0.15);
    expect(failed / seeds).toBeLessThan(0.3);
  });

  it("leave the piece Damaged, doing nothing, with news; the same seed fails the same way", () => {
    const station = withWear(worn(7), { [mountKey(LSS, OXYGEN)]: 1 });
    const play = () => advance(station, 12 * TICKS_PER_ORBIT);
    const a = play();
    expect(a.damaged).toContain(mountKey(LSS, OXYGEN));
    expect(isDamaged(a, LSS, OXYGEN.index, "slot")).toBe(true);
    expect(powerOf(a).modules[LSS]?.running.slots[OXYGEN.index]).toBe(false);
    expect(news(a).some((t) => /oxygen generator \/ CO2 scrubber in the life support module has failed from wear/.test(t))).toBe(true);
    expect(play().damaged).toEqual(a.damaged);
  });
});

describe("repair", () => {
  it("fixes damaged internal equipment as inside work, and clears its wear", () => {
    const key = mountKey(LSS, OXYGEN);
    const station = withSpares({ ...withWear(worn(), { [key]: 0.8 }), damaged: [key] }, 50);
    const queued = run(station, { type: "queue-repair", moduleId: LSS, slot: OXYGEN.index });
    expect(campaign(queued).cargo.spares).toBe(50 - (REPAIR_SPARES["oxygen-generator"] ?? 0));
    expect(reports(queued)[0]?.spacewalk).toBe(false);
    const done = advance(queued, JOB_TICKS.repair + 5);
    expect(done.damaged).toEqual([]);
    expect(wearOf(done, LSS, OXYGEN)).toBeLessThan(0.01);
  });
});

describe("service", () => {
  const station = () => withSpares(withWear(worn(), { [mountKey(LSS, OXYGEN)]: 0.7, [mountKey(LSS, RADIATOR)]: 0.6 }), 20);

  it("takes 5 kg of spares when queued and gives them back if cancelled", () => {
    const queued = run(station(), { type: "queue-service", moduleId: LSS, mount: OXYGEN });
    expect(campaign(queued).cargo.spares).toBe(20 - SERVICE_SPARES);
    const job = campaign(queued).jobs[0];
    if (!job) throw new Error("no job");
    expect(campaign(run(queued, { type: "cancel-job", jobId: job.id })).cargo.spares).toBe(20);
  });

  it("is refused with a reason without spares, on a damaged piece, or on one with no wear", () => {
    expect(applyCommand(withSpares(station(), 4), { type: "queue-service", moduleId: LSS, mount: OXYGEN })).toMatchObject({ ok: false, reason: "no-spares" });
    const damaged = { ...station(), damaged: [mountKey(LSS, OXYGEN)] };
    expect(applyCommand(damaged, { type: "queue-service", moduleId: LSS, mount: OXYGEN })).toMatchObject({ ok: false, reason: "not-worn", message: expect.stringMatching(/repair it/) });
    expect(applyCommand(withWear(station(), {}), { type: "queue-service", moduleId: LSS, mount: OXYGEN })).toMatchObject({ ok: false, reason: "not-worn" });
    expect(applyCommand(withSpares(createCampaign(1), 20), { type: "queue-service", moduleId: LSS, mount: OXYGEN })).toMatchObject({ ok: false, reason: "not-worn" });
  });

  it("clears the wear: inside work for internal equipment, a spacewalk for external", () => {
    const queued = run(station(), { type: "queue-service", moduleId: LSS, mount: OXYGEN }, { type: "queue-service", moduleId: LSS, mount: RADIATOR });
    const [inside, outside] = reports(queued);
    expect(inside?.spacewalk).toBe(false);
    expect(outside?.spacewalk).toBe(true);
    // Two crew: the spacewalk waits for the inside work to finish.
    const done = advance(queued, (inside?.duration ?? 0) + (outside?.duration ?? 0) + 10);
    expect(wearOf(done, LSS, OXYGEN)).toBeLessThan(0.01);
    expect(wearOf(done, LSS, RADIATOR)).toBeLessThan(0.01);
    expect(news(done).some((t) => /serviced: as good as new/.test(t))).toBe(true);
  });
});

describe("chapter 4", () => {
  /** A campaign at chapter 3 with every milestone met: the next tick finishes it. */
  const finishingChapter3 = (seed: number): Station => {
    const c = createCampaign(seed);
    return { ...c, campaign: { ...campaign(c), chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } };
  };

  it("opens after chapter 3, every piece at a seeded 20 to 50% wear", () => {
    const opened = stepChapters(finishingChapter3(1));
    expect(campaign(opened).chapter).toBe(4);
    expect(CHAPTERS[3]?.title).toBe("Keep it running");
    const pieces = wornPieces(opened);
    expect(pieces.length).toBeGreaterThan(0);
    for (const p of pieces) {
      expect(p.wear).toBeGreaterThanOrEqual(WEAR.startingWear.min);
      expect(p.wear).toBeLessThanOrEqual(WEAR.startingWear.max);
    }
    expect(wornPieces(stepChapters(finishingChapter3(1)))).toEqual(pieces);
    expect(wornPieces(stepChapters(finishingChapter3(2)))).not.toEqual(pieces);
  });

  it("asks for a first service, met by one", () => {
    const opened = withSpares(stepChapters(finishingChapter3(1)), 20);
    expect(milestoneProgress(opened)[0]).toEqual({ label: "Service a first piece of equipment", met: false });
    const queued = run(opened, { type: "queue-service", moduleId: LSS, mount: OXYGEN });
    const done = advance(queued, JOB_TICKS.service + 5);
    // Met (and, while it's the chapter's only milestone so far, the chapter with it).
    expect(campaign(done).milestonesMet.includes(0) || campaign(done).chapter > 4).toBe(true);
  });
});

describe("saves", () => {
  it("keep wear, damage on slots and the failure generator; older saves have none", () => {
    const station = { ...withWear(worn(), { [mountKey(LSS, OXYGEN)]: 0.6 }), damaged: [mountKey(LSS, { kind: "slot", index: 1 })] };
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.wear).toEqual(station.wear);
    expect(loaded.station.damaged).toEqual(station.damaged);
    expect(campaign(loaded.station).failures).toEqual(campaign(station).failures);
    // A queued service keeps its spares.
    const servicing = run(withSpares(station, 10), { type: "queue-service", moduleId: LSS, mount: OXYGEN });
    const reloaded = loadStation(saveStation(servicing));
    if (!reloaded.ok) throw new Error(reloaded.message);
    expect(campaign(reloaded.station).jobs[0]).toMatchObject({ kind: "service", spares: SERVICE_SPARES, mount: OXYGEN });
    // Carries on identically.
    expect(advance(loaded.station, 2 * TICKS_PER_ORBIT).wear).toEqual(advance(station, 2 * TICKS_PER_ORBIT).wear);

    const file = JSON.parse(saveStation(createCampaign(1)));
    delete file.station.wear;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    expect(old.station.wear).toEqual({});
    expect(campaign(old.station).failures).toBeUndefined();
  });

  it("past chapter 3 but from before wear, get chapter 4's opening when loaded", () => {
    const c = createCampaign(1);
    const file = JSON.parse(saveStation({ ...c, campaign: { ...campaign(c), chapter: 4 } }));
    const loaded = loadStation(JSON.stringify(file));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).failures).toBeDefined();
    expect(wornPieces(loaded.station).every((p) => p.wear >= WEAR.startingWear.min)).toBe(true);
  });
});
