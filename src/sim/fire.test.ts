// Fire, Smoke and Fight fire (#165): failing internal powered equipment can
// start a fire; it grows, burns oxygen, heats its module and makes smoke, and
// a large one spreads through open hatches. Crew put it out with extinguishers.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_STAGES,
  CHAPTERS,
  createCampaign,
  EXTINGUISHER,
  FIRE,
  hatchesOf,
  JOB_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  launchPrice,
  loadStation,
  mountKey,
  powerOf,
  saveStation,
  SMOKE,
  startWear,
  stationReadings,
  TICKS_PER_ORBIT,
  withFire,
  dockingSpots,
  type Command,
  type CommandResult,
  type MountRef,
  type PowerReport,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { lifeSupportOf } from "./lifeSupport";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const withExtinguishers = (station: Station, extinguishers: number): Station => ({ ...station, campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, extinguishers } } });
const news = (station: Station) => campaign(station).news.map((n) => n.text);
const smokeIn = (station: Station, id: number) => lifeSupportOf(station).modules[id]?.smoke ?? 0;

// The starting campaign: docking hub (1), truss (2), habitat (3, two crew), life support (4), escape vehicle (5).
const HUB = 1;
const HAB = 3;
const LSS = 4;
const OXYGEN: MountRef = { kind: "slot", index: 0 };
const RADIATOR: MountRef = { kind: "hardpoint", index: 1 };

/** Power with only one piece of the life support module's equipment running. */
function only(station: Station, mount: MountRef): PowerReport {
  const report = powerOf(station);
  const modules = Object.fromEntries(
    Object.entries(report.modules).map(([id, m]) => {
      const on = (kind: MountRef["kind"]) => (_: boolean, i: number) => Number(id) === LSS && mount.kind === kind && mount.index === i;
      return [id, { ...m, running: { slots: m.running.slots.map(on("slot")), hardpoints: m.running.hardpoints.map(on("hardpoint")) } }];
    }),
  );
  return { ...report, modules };
}
const wearTicks = (station: Station, ticks: number, power: PowerReport) => {
  let s = station;
  for (let i = 0; i < ticks; i++) s = CAMPAIGN_STAGES.wear(s, { before: s, after: s, power });
  return s;
};
/** A fire in the habitat, with time running. */
const burning = (size: "small" | "large" = "small"): Station => {
  const s = withFire(createCampaign(1), HAB);
  return { ...s, fires: s.fires.map((f) => ({ ...f, size })) };
};

describe("fires starting", () => {
  it("come from about one in three failures of internal equipment that draws power", () => {
    let failures = 0;
    let fires = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const station = { ...startWear(createCampaign(seed)), wear: { [mountKey(LSS, OXYGEN)]: 1 } };
      const after = wearTicks(station, 2 * TICKS_PER_ORBIT, only(station, OXYGEN));
      if (after.damaged.length > 0) failures += 1;
      if (after.fires.length > 0) {
        fires += 1;
        expect(after.fires[0]).toMatchObject({ moduleId: LSS, size: "small" });
        expect(news(after).some((t) => /^Fire! The failing oxygen generator/.test(t))).toBe(true);
      }
    }
    expect(failures).toBeGreaterThan(80);
    expect(fires / failures).toBeGreaterThan(0.2);
    expect(fires / failures).toBeLessThan(0.47);
  });

  it("never come from external equipment", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const station = { ...startWear(createCampaign(seed)), wear: { [mountKey(LSS, RADIATOR)]: 1 } };
      expect(wearTicks(station, 2 * TICKS_PER_ORBIT, only(station, RADIATOR)).fires).toEqual([]);
    }
  });
});

describe("a fire", () => {
  it("grows from small to large in about a quarter orbit", () => {
    const station = burning();
    expect(advance(station, FIRE.growOrbits * TICKS_PER_ORBIT - 2).fires[0]?.size).toBe("small");
    const grown = advance(station, FIRE.growOrbits * TICKS_PER_ORBIT + 2);
    expect(grown.fires[0]?.size).toBe("large");
    expect(news(grown).some((t) => /fire in the habitat has grown large/.test(t))).toBe(true);
  });

  it("burns oxygen, heats its module and makes smoke, more when large", () => {
    const ticks = 100;
    const calm = advance(createCampaign(1), ticks);
    const small = advance(burning("small"), ticks);
    const large = advance(burning("large"), ticks);
    const o2 = (s: Station) => lifeSupportOf(s).modules[HAB]?.o2 ?? 0;
    // Heat made in the habitat: the cooling loop carries it away while it can.
    const heat = (s: Station) => stationReadings(s).heat.modules[HAB]?.made ?? 0;
    expect(o2(small)).toBeLessThan(o2(calm));
    expect(o2(large)).toBeLessThan(o2(small));
    expect(heat(small)).toBeGreaterThan(heat(calm));
    expect(heat(large)).toBeGreaterThan(heat(small));
    expect(smokeIn(calm, HAB)).toBe(0);
    expect(smokeIn(small, HAB)).toBeGreaterThan(0);
    expect(smokeIn(large, HAB)).toBeGreaterThan(smokeIn(small, HAB));
  });

  it("spreads through open hatches only, a quarter orbit after it grows large", () => {
    const station = burning("large");
    const spread = FIRE.spreadOrbits * TICKS_PER_ORBIT;
    expect(advance(station, spread - 2).fires).toHaveLength(1);
    const open = advance(station, spread + 2);
    expect(open.fires.length).toBeGreaterThan(1);
    expect(news(open).some((t) => /spread from the habitat/.test(t))).toBe(true);
    // Every hatch around the habitat closed: it stays where it is.
    const around = hatchesOf(station).filter(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(HAB));
    const sealed = run(station, ...around.map((h): Command => ({ type: "toggle-hatch", hatch: h.key })));
    // (Sealed, it starves instead (#166): either way nowhere else catches.)
    expect(advance(sealed, spread + 2).fires.filter((f) => f.moduleId !== HAB)).toEqual([]);
  });
});

describe("smoke", () => {
  it("spreads across the open air network and is scrubbed slowly once the fire is out", () => {
    const smoky = advance(burning("small"), 200);
    expect(smokeIn(smoky, HUB)).toBeGreaterThan(0);
    const out = { ...smoky, fires: [] };
    const later = advance(out, 2 * TICKS_PER_ORBIT);
    expect(smokeIn(later, HAB)).toBeLessThan(smokeIn(smoky, HAB));
    expect(smokeIn(advance(out, 8 * TICKS_PER_ORBIT), HAB)).toBe(0);
  });

  it("in red takes a module offline, crew or not", () => {
    const station = createCampaign(1);
    // The hub, with no crew, full of smoke well past red.
    const volume = 1000 * SMOKE.red;
    const smoky: Station = { ...station, air: { ...station.air, [HUB]: { o2: 10, co2: 0, smoke: volume } } };
    expect(advance(smoky, TICKS_PER_ORBIT / 2).offline).toContain(HUB);
  });
});

describe("fighting a fire", () => {
  it("uses 1 extinguisher on a small fire and puts it out, counting towards the milestone", () => {
    const queued = run(withExtinguishers(burning("small"), 3), { type: "queue-fight-fire", moduleId: HAB });
    expect(campaign(queued).cargo.extinguishers).toBe(3 - FIRE.extinguishers.small);
    const done = advance(queued, JOB_TICKS["fight-fire"] + 5);
    expect(done.fires).toEqual([]);
    expect(news(done).some((t) => /put out the fire in the habitat/.test(t))).toBe(true);
    expect(JOB_TICKS["fight-fire"]).toBe(TICKS_PER_ORBIT / 20);
  });

  it("uses 2 on a large fire; one that grew before crew got there is only knocked back", () => {
    const large = run(withExtinguishers(burning("large"), 3), { type: "queue-fight-fire", moduleId: HAB });
    expect(campaign(large).cargo.extinguishers).toBe(1);
    expect(advance(large, JOB_TICKS["fight-fire"] + 5).fires).toEqual([]);
    const grew = run(withExtinguishers(burning("small"), 3), { type: "queue-fight-fire", moduleId: HAB });
    const grown: Station = { ...grew, fires: grew.fires.map((f) => ({ ...f, size: "large" as const })) };
    const after = advance(grown, JOB_TICKS["fight-fire"] + 5);
    expect(after.fires).toMatchObject([{ moduleId: HAB, size: "small" }]);
  });

  it("is refused with a reason without extinguishers or a fire, and gives them back if cancelled", () => {
    expect(applyCommand(withExtinguishers(burning("large"), 1), { type: "queue-fight-fire", moduleId: HAB })).toMatchObject({ ok: false, reason: "no-extinguishers", message: expect.stringMatching(/Seal it off/) });
    expect(applyCommand(withExtinguishers(createCampaign(1), 4), { type: "queue-fight-fire", moduleId: HAB })).toMatchObject({ ok: false, reason: "no-fire" });
    const queued = run(withExtinguishers(burning("small"), 2), { type: "queue-fight-fire", moduleId: HAB });
    const job = campaign(queued).jobs[0];
    if (!job) throw new Error("no job");
    expect(campaign(run(queued, { type: "cancel-job", jobId: job.id })).cargo.extinguishers).toBe(2);
  });

  it("reaches a module sealed off behind its own hatches", () => {
    const station = withExtinguishers(burning("small"), 2);
    // Crew out in the hub, the habitat sealed off.
    const moved = run(station, { type: "move-crew", from: HAB, to: HUB }, { type: "move-crew", from: HAB, to: HUB });
    const around = hatchesOf(moved).filter(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(HAB));
    const sealed = run(moved, ...around.map((h): Command => ({ type: "toggle-hatch", hatch: h.key })), { type: "queue-fight-fire", moduleId: HAB });
    expect(advance(sealed, JOB_TICKS["fight-fire"] + 5).fires).toEqual([]);
  });
});

describe("extinguishers", () => {
  it("are launched by the unit at $0.5M and 10 kg each, and arrive in the hold", () => {
    const manifest = { equipment: {}, food: 0, water: 0, extinguishers: 2 };
    expect(launchPrice("light-cargo", manifest)).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price + 2 * EXTINGUISHER.price, 9);
    expect(EXTINGUISHER).toEqual({ price: 0.5, mass: 10 });
    const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
    const ordered = run(createCampaign(1), { type: "order-launch", vehicle: "light-cargo", window, manifest });
    const here = advance(ordered, window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const arrival = campaign(here).arrivals[0];
    if (!arrival) throw new Error("nothing arrived");
    const spot = dockingSpots(here, arrival.id)[0];
    if (!spot) throw new Error("no docking spot");
    const docked = advance(run(here, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation }), 400);
    expect(campaign(docked).cargo.extinguishers).toBe(2);
  });

  it("chapter 4 opens with 4, and asks for a first fire put out", () => {
    const c = createCampaign(1);
    const opened = stepChapters({ ...c, campaign: { ...campaign(c), chapter: 3, milestonesMet: CHAPTERS[2]?.milestones.map((_, i) => i) ?? [] } });
    expect(campaign(opened).cargo.extinguishers).toBe(4);
    expect(CHAPTERS[3]?.milestones.map((m) => m.kind)).toContain("fireOut");
    const fire = run(withFire(opened, HAB), { type: "queue-fight-fire", moduleId: HAB });
    const out = advance(fire, JOB_TICKS["fight-fire"] + 5);
    expect(campaign(out).failures?.firesOut).toBe(1);
  });
});

describe("saves", () => {
  it("keep fires, smoke, extinguishers and fire jobs; older saves have none", () => {
    const station = run(withExtinguishers(advance(burning("large"), 50), 3), { type: "queue-fight-fire", moduleId: HAB });
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.station.fires).toEqual(station.fires);
    expect(loaded.station.air[HAB]?.smoke).toBeCloseTo(station.air[HAB]?.smoke ?? -1, 9);
    expect(campaign(loaded.station).cargo.extinguishers).toBe(1);
    expect(campaign(loaded.station).jobs[0]).toMatchObject({ kind: "fight-fire", extinguishers: 2 });

    const file = JSON.parse(saveStation(createCampaign(1)));
    delete file.station.fires;
    const old = loadStation(JSON.stringify(file));
    if (!old.ok) throw new Error(old.message);
    expect(old.station.fires).toEqual([]);
    expect(campaign(old.station).cargo.extinguishers).toBeUndefined();
  });
});

// docs/specs/chapter-3b-wear-and-fire.md: a fire burns oxygen; with none left it starves (#214).
describe("a fire's air (#214)", () => {
  const starve = FIRE.starveOrbits * TICKS_PER_ORBIT;
  const spread = FIRE.spreadOrbits * TICKS_PER_ORBIT;
  const closeAround = (station: Station, id: number) =>
    run(station, ...hatchesOf(station).filter(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(id)).map((h): Command => ({ type: "toggle-hatch", hatch: h.key, seal: id })));

  it("starves when sealed, even beside a truss: a truss joint has no hatch, but carries no air", () => {
    const hub = withFire(createCampaign(1), HUB);
    const sealed = closeAround(hub, HUB);
    const later = advance(sealed, starve + 2);
    expect(later.fires.some((f) => f.moduleId === HUB)).toBe(false);
    expect(later.burntOut).toContain(HUB);
  });

  it("starves at once with no oxygen left, and neither grows nor spreads", () => {
    // Sealed off and its oxygen gone: it doesn't wait out the starve timer.
    const large = closeAround(burning("large"), HAB);
    const airless = { ...large, air: { ...large.air, [HAB]: { ...(large.air[HAB] ?? { co2: 0 }), o2: 0 } } };
    const next = advance(airless, 1);
    expect(next.fires).toEqual([]);
    expect(next.burntOut).toContain(HAB);
    const small = closeAround(burning("small"), HAB);
    expect(advance({ ...small, pressure: { [HAB]: 0 } }, 1).fires).toEqual([]);
  });

  it("doesn't relight a neighbour just put out, and never burns a burnt-out module again", () => {
    const caught = advance(burning("large"), spread + 2);
    const neighbours = caught.fires.filter((f) => f.moduleId !== HAB).map((f) => f.moduleId);
    expect(neighbours.length).toBeGreaterThan(0);
    const putOut = { ...caught, fires: caught.fires.filter((f) => f.moduleId === HAB) };
    expect(advance(putOut, 2).fires.filter((f) => f.moduleId !== HAB)).toEqual([]);
    const ruined = { ...burning("large"), burntOut: neighbours };
    expect(advance(ruined, spread + 2).fires.filter((f) => neighbours.includes(f.moduleId))).toEqual([]);
  });

  it("calls off a Fight fire whose fire is already out, and gives its extinguishers back", () => {
    const queued = run(withExtinguishers(burning("small"), 2), { type: "queue-fight-fire", moduleId: HAB });
    const held = campaign(queued).cargo.extinguishers ?? 0;
    const out = advance({ ...queued, fires: [] }, 1);
    expect(campaign(out).jobs).toEqual([]);
    expect(campaign(out).cargo.extinguishers).toBe(2);
    expect(held).toBeLessThan(2);
  });
});
