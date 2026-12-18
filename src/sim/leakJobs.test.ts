// Spare parts, Find leak and Patch (#156): spares launched by the kg; a small
// leak hides until crew find it; a patch uses spares and stops the leak; the
// module fills back up and comes back online.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  dockingSpots,
  hatchesOf,
  JOB_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  launchPrice,
  leakAlerts,
  loadStation,
  NOMINAL_PRESSURE_KPA,
  PATCH_SPARES,
  pressureOf,
  saveStation,
  SUPPLY_COSTS,
  TICKS_PER_ORBIT,
  withLeak,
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

// The starting campaign: docking hub (1), truss (2), habitat (3, two crew), life support (4), escape vehicle (5).
const LSS = 4;
const HAB = 3;

describe("spare parts", () => {
  it("are bought by the kg on a launch, counting towards its mass and price", () => {
    const manifest = { equipment: {}, food: 0, water: 0, spares: 50 };
    expect(launchPrice("light-cargo", manifest)).toBeCloseTo(LAUNCH_VEHICLES["light-cargo"].price + 50 * SUPPLY_COSTS.spares.pricePerKg, 9);
  });

  it("arrive in the cargo hold when the cargo ship docks", () => {
    const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
    const ordered = run(createCampaign(1), { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: {}, food: 0, water: 0, spares: 50 } });
    const here = advance(ordered, window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const arrival = campaign(here).arrivals[0];
    if (!arrival) throw new Error("nothing arrived");
    const spot = dockingSpots(here, arrival.id)[0];
    if (!spot) throw new Error("no docking spot");
    const docked = advance(run(here, { type: "dock", arrivalId: arrival.id, position: spot.position, rotation: spot.rotation }), 400);
    expect(campaign(docked).cargo.spares).toBe(50);
    expect(campaignOf(docked)?.cargo.spares).toBe(50);
  });
});

describe("finding a leak", () => {
  it("a small leak starts hidden; a large one is known at once", () => {
    expect(withLeak(createCampaign(1), LSS, "small").leaks[0]?.found).toBe(false);
    expect(withLeak(createCampaign(1), LSS, "large").leaks[0]?.found).toBe(true);
  });

  it("a search of the right module finds it, in about a tenth of an orbit", () => {
    const station = run(withLeak(createCampaign(1), LSS, "small"), { type: "queue-find-leak", moduleId: LSS });
    expect(advance(station, JOB_TICKS["find-leak"] - 10).leaks[0]?.found).toBe(false);
    const done = advance(station, JOB_TICKS["find-leak"] + 5);
    expect(done.leaks[0]?.found).toBe(true);
    expect(news(done).at(-1)).toMatch(/found the leak in the life support module/);
    expect(JOB_TICKS["find-leak"]).toBe(TICKS_PER_ORBIT / 10);
  });

  it("a search of the wrong module rules it out", () => {
    const station = run(withLeak(createCampaign(1), LSS, "small"), { type: "queue-find-leak", moduleId: HAB });
    const done = advance(station, JOB_TICKS["find-leak"] + 5);
    expect(done.leaks[0]?.found).toBe(false);
    expect(news(done).at(-1)).toMatch(/No leak in the habitat: crew have ruled it out/);
  });

  it("can't search a module twice at once, or one whose leak is already found", () => {
    const station = run(withLeak(createCampaign(1), LSS, "large"), { type: "queue-find-leak", moduleId: HAB });
    expect(applyCommand(station, { type: "queue-find-leak", moduleId: HAB })).toMatchObject({ ok: false });
    expect(applyCommand(station, { type: "queue-find-leak", moduleId: LSS })).toMatchObject({ ok: false });
  });
});

describe("patching a leak", () => {
  it("closes the size of leak it was paid for, even if a smaller one is found meanwhile (#219)", () => {
    const leaking: Station = { ...withSpares(createCampaign(1), 100), leaks: [{ moduleId: LSS, size: "small", found: false }, { moduleId: LSS, size: "large", found: true }] };
    const queued = run(leaking, { type: "queue-patch", moduleId: LSS });
    expect(campaign(queued).cargo.spares).toBe(100 - PATCH_SPARES.large);
    const bothFound = { ...queued, leaks: queued.leaks.map((l) => ({ ...l, found: true })) };
    const patched = advance(bothFound, JOB_TICKS.patch + 5);
    expect(patched.leaks).toEqual([{ moduleId: LSS, size: "small", found: true }]);
  });

  it("needs the leak found first", () => {
    const station = withSpares(withLeak(createCampaign(1), LSS, "small"), 50);
    expect(applyCommand(station, { type: "queue-patch", moduleId: LSS })).toMatchObject({ ok: false, reason: "no-leak", message: "Find the leak first." });
  });

  it("takes 20 kg of spares for a small leak, 60 for a large one, from the hold when queued; without enough, it says why", () => {
    const large = withSpares(withLeak(createCampaign(1), LSS, "large"), 50);
    expect(applyCommand(large, { type: "queue-patch", moduleId: LSS })).toMatchObject({ ok: false, reason: "no-spares" });
    const enough = withSpares(withLeak(createCampaign(1), LSS, "large"), 70);
    expect(campaign(run(enough, { type: "queue-patch", moduleId: LSS })).cargo.spares).toBe(70 - PATCH_SPARES.large);
    const small = { ...withSpares(withLeak(createCampaign(1), LSS, "small"), 50) };
    const found: Station = { ...small, leaks: small.leaks.map((l) => ({ ...l, found: true })) };
    expect(campaign(run(found, { type: "queue-patch", moduleId: LSS })).cargo.spares).toBe(50 - PATCH_SPARES.small);
  });

  it("gives its spares back if cancelled", () => {
    const station = run(withSpares(withLeak(createCampaign(1), LSS, "large"), 70), { type: "queue-patch", moduleId: LSS });
    const job = campaign(station).jobs[0];
    if (!job) throw new Error("no job");
    expect(campaign(run(station, { type: "cancel-job", jobId: job.id })).cargo.spares).toBe(70);
  });

  it("stops the leak in about a fifth of an orbit; the station fills back up and the module comes back online", () => {
    // A large leak, caught early and patched.
    const leaking = advance(withSpares(withLeak(createCampaign(1), LSS, "large"), 70), 60);
    expect(pressureOf(leaking, LSS)).toBeLessThan(NOMINAL_PRESSURE_KPA);
    const patching = run(leaking, { type: "queue-patch", moduleId: LSS });
    const patched = advance(patching, JOB_TICKS.patch + 5);
    expect(patched.leaks).toEqual([]);
    expect(leakAlerts(patched)).toEqual([]);
    expect(news(patched).at(-1)).toMatch(/leak in the life support module is patched/);
    const recovered = advance(patched, TICKS_PER_ORBIT);
    expect(pressureOf(recovered, LSS)).toBe(NOMINAL_PRESSURE_KPA);
    expect(recovered.offline).toEqual([]);
  });

  it("goes ahead in a module sealed off and offline for want of air: crew go in suited, shutting the hatch behind them", () => {
    // Seal the life support module off with its large leak until it's offline.
    const station = withSpares(withLeak(createCampaign(1), LSS, "large"), 70);
    const hatch = hatchesOf(station).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(LSS));
    if (!hatch) throw new Error("no hatch");
    const sealed = advance(run(station, { type: "toggle-hatch", hatch: hatch.key, seal: LSS }), 600);
    expect(sealed.offline).toContain(LSS);
    // The patch goes ahead with the hatch still shut, and the rest of the station keeps its air.
    const queued = run(sealed, { type: "queue-patch", moduleId: LSS });
    const patched = advance(queued, JOB_TICKS.patch + 5);
    expect(patched.leaks).toEqual([]);
    expect(patched.closedHatches).toEqual([hatch.key]);
    expect(pressureOf(patched, HAB)).toBe(NOMINAL_PRESSURE_KPA);
  });

  it("only reaches through the hatches around its own module", () => {
    // The habitat sealed off from the hub: inside work elsewhere behind it waits, leak work in it doesn't.
    const station = withSpares(withLeak(createCampaign(1), LSS, "small"), 70);
    const hubSide = hatchesOf(station).find(({ connection: { a, b } }) => [a.moduleId, b.moduleId].includes(HAB) && ![a.moduleId, b.moduleId].includes(LSS));
    if (!hubSide) throw new Error("no hatch");
    // Crew in the hub; the habitat and life support module beyond a closed hatch.
    const moved = run(station, { type: "move-crew", from: HAB, to: 1 }, { type: "move-crew", from: HAB, to: 1 }, { type: "toggle-hatch", hatch: hubSide.key });
    const searching = run(moved, { type: "queue-find-leak", moduleId: LSS });
    expect(campaign(advance(searching, JOB_TICKS["find-leak"] + 5)).jobs).toHaveLength(1);
  });
});

describe("saves", () => {
  it("keep spares, found leaks and leak jobs; older saves have no spares", () => {
    const station = run(withSpares(withLeak(createCampaign(1), LSS, "large"), 70), { type: "queue-patch", moduleId: LSS });
    const loaded = loadStation(saveStation(station));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(campaign(loaded.station).cargo.spares).toBe(10);
    expect(loaded.station.leaks).toEqual(station.leaks);
    expect(campaign(loaded.station).jobs[0]).toMatchObject({ kind: "patch", spares: PATCH_SPARES.large });
  });
});
