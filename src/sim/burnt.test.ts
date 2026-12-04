// Burnt out, Refit and Bursts (#166): a fire sealed off behind its hatches
// starves, leaving the module burnt out (offline, everything inside damaged)
// until crew refit it. A battery can burst, likelier worn and hot.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BURST,
  burstChancePerOrbit,
  CAMPAIGN_STAGES,
  createCampaign,
  FIRE,
  hatchesOf,
  JOB_TICKS,
  loadStation,
  mountKey,
  powerOf,
  REFIT_SPARES,
  REPAIR_SPARES,
  saveStation,
  startWear,
  TICKS_PER_ORBIT,
  withFire,
  type Command,
  type CommandResult,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const withSpares = (station: Station, spares: number): Station => ({ ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, spares } } });
const news = (station: Station) => campaign(station).news.map((n) => n.text);

// The starting campaign: docking hub (1, a battery), truss (2), habitat (3, two crew), life support (4), escape vehicle (5).
const HUB = 1;
const LSS = 4;
const STARVE = FIRE.starveOrbits * TICKS_PER_ORBIT;

/** A small fire in the life support module, every hatch around it closed. */
function sealedFire(): Station {
  const station = withFire(createCampaign(1), LSS);
  const around = hatchesOf(station).filter(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(LSS));
  return run(station, ...around.map((h): Command => ({ type: "toggle-hatch", hatch: h.key })));
}

describe("a sealed fire", () => {
  it("starves after about a quarter orbit, leaving the module burnt out: offline, everything inside damaged", () => {
    const station = sealedFire();
    expect(advance(station, STARVE - 2).fires).toHaveLength(1);
    const out = advance(station, STARVE + 2);
    expect(out.fires).toEqual([]);
    expect(out.burntOut).toEqual([LSS]);
    expect(out.offline).toContain(LSS);
    const lss = out.modules.find((m) => m.id === LSS);
    lss?.slots.forEach((piece, index) => {
      if (piece) expect(out.damaged).toContain(mountKey(LSS, { kind: "slot", index }));
    });
    expect(news(out).some((t) => /burnt itself out/.test(t))).toBe(true);
  });

  it("stays burnt out however long it cools", () => {
    const out = advance(sealedFire(), STARVE + 2);
    expect(advance(out, 3 * TICKS_PER_ORBIT).offline).toContain(LSS);
  });

  it("doesn't starve while a hatch is open", () => {
    const open = withFire(createCampaign(1), LSS);
    expect(advance(open, STARVE + 2).burntOut).toEqual([]);
  });
});

describe("a refit", () => {
  it(`takes ${REFIT_SPARES} kg of spare parts and half an orbit, more than any repair, and brings the module back`, () => {
    expect(JOB_TICKS.refit).toBe(TICKS_PER_ORBIT / 2);
    expect(Math.max(...Object.values(REPAIR_SPARES))).toBeLessThan(REFIT_SPARES);
    const out = withSpares(advance(sealedFire(), STARVE + 2), 50);
    const queued = run(out, { type: "queue-refit", moduleId: LSS });
    expect(campaign(queued).cargo.spares).toBe(50 - REFIT_SPARES);
    const done = advance(queued, 2 * TICKS_PER_ORBIT);
    expect(done.burntOut).toEqual([]);
    expect(done.offline).not.toContain(LSS);
    expect(done.damaged.filter((k) => k.startsWith(`${LSS}:s`))).toEqual([]);
  });

  it("is refused with a reason when not burnt out or short of spares, and gives them back if cancelled", () => {
    const out = advance(sealedFire(), STARVE + 2);
    expect(applyCommand(withSpares(createCampaign(1), 50), { type: "queue-refit", moduleId: LSS })).toMatchObject({ ok: false, reason: "not-burnt-out" });
    expect(applyCommand(withSpares(out, REFIT_SPARES - 1), { type: "queue-refit", moduleId: LSS })).toMatchObject({ ok: false, reason: "no-spares" });
    const queued = run(withSpares(out, 45), { type: "queue-refit", moduleId: LSS });
    const job = campaign(queued).jobs[0];
    if (!job) throw new Error("no job");
    expect(campaign(run(queued, { type: "cancel-job", jobId: job.id })).cargo.spares).toBe(45);
  });
});

describe("a battery", () => {
  it("bursts rarely, likelier as it wears and as its module heats up", () => {
    expect(burstChancePerOrbit(0, 20)).toBe(BURST.perOrbit);
    expect(burstChancePerOrbit(1, 20)).toBeGreaterThan(burstChancePerOrbit(0.5, 20));
    expect(burstChancePerOrbit(0.5, 35)).toBeGreaterThan(burstChancePerOrbit(0.5, 20));
    expect(BURST.perOrbit).toBeLessThan(0.01);
  });

  it("that bursts is damaged and sets its module alight", () => {
    // A worn battery in a hot hub: run wear until it bursts.
    const BAT = mountKey(HUB, { kind: "slot", index: 0 });
    let s = startWear(createCampaign(1));
    s = { ...s, wear: { ...s.wear, [BAT]: 1 }, temperature: { ...s.temperature, [HUB]: 60 } };
    const power = powerOf(s);
    for (let i = 0; i < 40 * TICKS_PER_ORBIT && !s.damaged.includes(BAT); i++) s = CAMPAIGN_STAGES.wear(s, { before: s, after: s, power });
    expect(s.damaged).toContain(BAT);
    expect(s.fires.map((f) => f.moduleId)).toContain(HUB);
    expect(news(s).some((t) => /battery in the docking hub has burst/.test(t))).toBe(true);
  });
});

describe("saves", () => {
  it("keep burnt-out modules and refit jobs; older saves have none", () => {
    const station = run(withSpares(advance(sealedFire(), STARVE + 2), 50), { type: "queue-refit", moduleId: LSS });
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.burntOut).toEqual([LSS]);
    expect(campaign(loaded.station).jobs[0]).toMatchObject({ kind: "refit", spares: REFIT_SPARES });

    const file = JSON.parse(saveStation(createCampaign(1)));
    delete file.station.burntOut;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    expect(old.station.burntOut).toEqual([]);
  });
});
