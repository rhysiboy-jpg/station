import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_ECONOMY,
  campaignOf,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
  HANDOVER_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  lifeSupportOf,
  loadStation,
  MODULE_TYPES,
  saveStation,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type Manifest,
  type Station,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const run = (station: Station, ...commands: Command[]) => commands.reduce((s, c) => accepted(applyCommand(s, c)), station);
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const rich = (): Station => ({ ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), money: 1000 } });
const crewLaunch = (crew: number, window = WINDOW): Command => ({
  type: "order-launch",
  vehicle: "crew-carrier",
  window,
  manifest: { equipment: {}, food: 0, water: 0, crew } satisfies Manifest,
});
const vehicles = (station: Station) => station.modules.filter((m) => m.type === "crew-vehicle");

describe("the starting station's escape vehicle", () => {
  it("is docked from the start, with 4 seats, as Crew Dragon has", () => {
    const station = createCampaign(1);

    expect(vehicles(station)).toHaveLength(1);
    expect(MODULE_TYPES["crew-vehicle"].seats).toBe(4);
    expect(report(station).seats).toBe(4);
  });

  it("caps crew at the lower of beds and seats", () => {
    // One habitat (4 beds) and one escape vehicle (4 seats).
    expect(report(createCampaign(1)).crewCap).toBe(4);
    const noBeds = { ...createCampaign(1), modules: createCampaign(1).modules.filter((m) => m.type !== "habitat") };
    expect(report(noBeds).crewCap).toBe(0);
  });

  it("costs nothing to run", () => {
    const station = createCampaign(1);
    const modules = station.modules.filter((m) => m.type !== "crew-vehicle").length;

    expect(report(station).operatingCostPerOrbit).toBeCloseTo(
      2 * CAMPAIGN_ECONOMY.operatingCost.perCrew + modules * CAMPAIGN_ECONOMY.operatingCost.perModule,
      6,
    );
  });
});

describe("a crew launch", () => {
  it("brings crew up in a spacecraft that docks as their escape vehicle, at a port the player picks", () => {
    const ordered = run(rich(), crewLaunch(2));
    const here = advance(ordered, WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);

    expect(report(here).arrivals).toEqual([expect.objectContaining({ module: "crew-vehicle", crew: 2 })]);
    // Dock it at the hub's free east docking port, facing west.
    const id = report(here).arrivals[0]?.id ?? 0;
    const docking = run(here, { type: "dock", arrivalId: id, position: { x: 1, y: 0 }, rotation: 180 });
    const docked = advance(docking, DOCKING_TICKS);

    expect(vehicles(docked)).toHaveLength(2);
    expect(lifeSupportOf(docked).crew).toBe(4);
    expect(report(docked).seats).toBe(8);
  });

  it("is refused when it would bring more crew than beds or seats allow, counting crew already on the way", () => {
    // 2 aboard, 4 beds; a new spacecraft adds 4 seats, so beds (4) cap it.
    expect(applyCommand(rich(), crewLaunch(3))).toMatchObject({ ok: false, reason: "no-room-for-crew" });
    const one = run(rich(), crewLaunch(2));
    expect(applyCommand(one, crewLaunch(1, 2 * WINDOW))).toMatchObject({ ok: false, reason: "no-room-for-crew" });
  });

  it("needs at least one crew member, and no more than its seats", () => {
    expect(applyCommand(rich(), crewLaunch(0))).toMatchObject({ ok: false, reason: "bad-manifest" });
    expect(applyCommand(rich(), { type: "order-launch", vehicle: "light-cargo", window: WINDOW, manifest: { equipment: {}, food: 10, water: 0, crew: 1 } })).toMatchObject({
      ok: false,
      reason: "no-seats",
    });
  });
});

describe("abandonment in a campaign", () => {
  it("ends it: the crew leave in their escape vehicles, and nothing more can be done", () => {
    const station = { ...createCampaign(1), abandoned: true, abandonedBecause: "food" as const };

    expect(report(station).over).toBe(true);
    expect(applyCommand(station, crewLaunch(1))).toMatchObject({ ok: false, reason: "campaign-over" });
    expect(report(createCampaign(1)).over).toBe(false);
  });
});

describe("a crew spacecraft docking beside the old escape vehicle", () => {
  /** Two new crew whose spacecraft has just docked at the hub's east docking port. */
  let cached: Station | undefined;
  const docked = () => {
    if (cached) return cached;
    const here = advance(run(rich(), crewLaunch(2)), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const id = report(here).arrivals[0]?.id ?? 0;
    cached = advance(run(here, { type: "dock", arrivalId: id, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
    return cached;
  };
  const decision = (station: Station) => report(station).decisions[0];
  const spacecraft = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === 1);
  const old = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === -1);

  it("asks whether to keep the old one or send it home, and until then keeps both", () => {
    const station = docked();

    expect(decision(station)).toMatchObject({ newVehicleId: spacecraft(station)?.id, oldVehicles: [old(station)?.id] });
    expect(vehicles(advance(station, TICKS_PER_ORBIT))).toHaveLength(2);
    expect(decision(advance(station, TICKS_PER_ORBIT))).toBeDefined();
  });

  it("keeps both, with every seat, when the player keeps it", () => {
    const kept = run(docked(), { type: "decide-crew", decisionId: decision(docked())?.id ?? 0, sendHome: null });

    expect(vehicles(kept)).toHaveLength(2);
    expect(report(kept).seats).toBe(8);
    expect(report(kept).decisions).toEqual([]);
  });

  it("sends the old one home empty when asked, freeing its docking port", () => {
    const station = docked();
    const sent = run(station, { type: "decide-crew", decisionId: decision(station)?.id ?? 0, sendHome: old(station)?.id ?? 0 });

    expect(vehicles(sent)).toEqual([spacecraft(station)]);
    expect(report(sent).seats).toBe(4);
    expect(report(sent).news.at(-1)?.text).toMatch(/gone home empty/);
    const waiting = { ...sent, campaign: { ...campaign(sent), arrivals: [{ id: 99, module: "cargo-ship" as const }] } };
    expect(dockingSpots(waiting, 99)).toEqual([expect.objectContaining({ side: "west" })]);
  });

  it("won't send home the new spacecraft, a vehicle with crew aboard, or one whose seats are needed", () => {
    const station = docked();
    const id = decision(station)?.id ?? 0;
    expect(applyCommand(station, { type: "decide-crew", decisionId: id, sendHome: spacecraft(station)?.id ?? 0 })).toMatchObject({ ok: false, reason: "not-an-old-vehicle" });

    const crewed = { ...station, modules: station.modules.map((m) => (m.id === old(station)?.id ? { ...m, crew: 1 } : m.type === "habitat" ? { ...m, crew: m.crew - 1 } : m)) };
    expect(applyCommand(crewed, { type: "decide-crew", decisionId: id, sendHome: old(station)?.id ?? 0 })).toMatchObject({ ok: false, reason: "crew-aboard" });

    const crowded = { ...station, modules: station.modules.map((m) => (m.type === "habitat" ? { ...m, crew: m.crew + 1 } : m)) };
    expect(applyCommand(crowded, { type: "decide-crew", decisionId: id, sendHome: old(station)?.id ?? 0 })).toMatchObject({ ok: false, reason: "too-few-seats" });
  });

  it("is saved while it waits", () => {
    const loaded = loadStation(saveStation(docked()));

    expect(loaded.ok && report(loaded.station).decisions).toEqual(report(docked()).decisions);
  });
});

describe("the crew cap at ordering", () => {
  it("allows for every choice the docking decision offers: a launch is refused only if keeping every vehicle wouldn't fit", () => {
    // 2 aboard: 2 more fit even if the old vehicle then goes home (4 seats, 4 beds); 3 more fit no choice (beds).
    expect(applyCommand(rich(), crewLaunch(2))).toMatchObject({ ok: true });
    expect(applyCommand(rich(), crewLaunch(3))).toMatchObject({ ok: false, reason: "no-room-for-crew" });
  });
});

describe("a crew rotation", () => {
  const rotation = (crew: number, window = WINDOW): Command => ({
    type: "order-launch",
    vehicle: "crew-carrier",
    window,
    manifest: { equipment: {}, food: 0, water: 0, crew, rotation: true },
  });
  /** Two replacement crew whose spacecraft has just docked at the hub's east port: the handover has begun. */
  let cached: Station | undefined;
  const docked = () => {
    if (cached) return cached;
    const here = advance(run(rich(), rotation(2)), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const id = report(here).arrivals[0]?.id ?? 0;
    cached = advance(run(here, { type: "dock", arrivalId: id, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
    return cached;
  };
  const decision = (station: Station) => report(station).decisions[0];
  const old = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === -1);
  const spacecraft = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === 1);

  it("replaces as many old crew as it brings, so the cap counts it that way; it can't replace more than are aboard", () => {
    // 2 aboard and 4 beds: a rotation of 2 leaves 2 aboard; 3 can't replace 2.
    expect(applyCommand(rich(), rotation(2))).toMatchObject({ ok: true });
    expect(applyCommand(rich(), rotation(3))).toMatchObject({ ok: false, reason: "no-room-for-crew" });
    // Growth to 4 plus a rotation of 2 still fits the 4 beds.
    expect(applyCommand(run(rich(), crewLaunch(2)), rotation(2, 2 * WINDOW))).toMatchObject({ ok: true });
  });

  it("carries no crew won as a reward, so they don't block it at full beds and are never sent home in place of old crew (#218)", () => {
    // 2 aboard and 4 beds, with 3 won as a reward and waiting for a crew launch with room for them.
    const owed = { ...rich(), campaign: { ...campaign(rich()), crewJoining: 3 } };
    const ordered = applyCommand(owed, rotation(2));
    expect(ordered).toMatchObject({ ok: true });
    if (!ordered.ok) return;
    const here = advance(ordered.station, WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    expect(report(here).arrivals.find((a) => a.rotation)?.crew).toBe(2);
    expect(campaign(here).crewJoining).toBe(3);
  });

  it("starts a quarter-orbit handover when it docks, with the old crew still aboard", () => {
    const station = docked();

    expect(decision(station)?.rotation).toEqual({ crew: 2, handoverUntil: station.tick + HANDOVER_TICKS, leaving: null });
    expect(HANDOVER_TICKS).toBe(TICKS_PER_ORBIT / 4);
    expect(lifeSupportOf(station).crew).toBe(4);
    expect(report(station).news.at(-1)?.text).toMatch(/handover/);
  });

  it("sends the old crew home in the escape vehicle picked, freeing its docking port, once the handover is done", () => {
    const station = docked();
    const picked = run(station, { type: "decide-crew", decisionId: decision(station)?.id ?? 0, sendHome: old(station)?.id ?? 0 });
    expect(decision(picked)?.rotation?.leaving).toBe(old(station)?.id);

    expect(old(advance(picked, HANDOVER_TICKS - 1))).toBeDefined();
    const done = advance(picked, HANDOVER_TICKS);
    expect(old(done)).toBeUndefined();
    expect(spacecraft(done)).toBeDefined();
    expect(lifeSupportOf(done).crew).toBe(2);
    expect(report(done).decisions).toEqual([]);
    expect(report(done).seats).toBe(4);
    expect(report(done).news.at(-1)?.text).toMatch(/2 crew members have gone home in the old escape vehicle/);
    const waiting = { ...done, campaign: { ...campaign(done), arrivals: [{ id: 99, module: "cargo-ship" as const }] } };
    expect(dockingSpots(waiting, 99)).toEqual([expect.objectContaining({ side: "west" })]);
  });

  it("uses the oldest escape vehicle if none is picked, so it never stalls", () => {
    const done = advance(docked(), HANDOVER_TICKS);

    expect(old(done)).toBeUndefined();
    expect(lifeSupportOf(done).crew).toBe(2);
  });

  it("can't keep every vehicle, nor send the new spacecraft home", () => {
    const station = docked();
    const id = decision(station)?.id ?? 0;

    expect(applyCommand(station, { type: "decide-crew", decisionId: id, sendHome: null })).toMatchObject({ ok: false, reason: "not-an-old-vehicle" });
    expect(applyCommand(station, { type: "decide-crew", decisionId: id, sendHome: spacecraft(station)?.id ?? 0 })).toMatchObject({ ok: false, reason: "not-an-old-vehicle" });
  });

  it("loads from a save made before #322, by its old names, and carries on the same: booked, and through the handover", () => {
    const asBefore = (s: Station) => saveStation(s).replaceAll('"newVehicleId"', '"capsuleId"').replaceAll('"crew-carrier"', '"crew-capsule"');
    const booked = run(rich(), rotation(2));
    for (const [s, was] of [[booked, "crew-capsule"], [docked(), "capsuleId"]] as const) {
      expect(asBefore(s)).toContain(`"${was}"`);
      const loaded = loadStation(asBefore(s));
      if (!loaded.ok) throw new Error(loaded.message);
      const now = loadStation(saveStation(s));
      if (!now.ok) throw new Error(now.message);
      expect(loaded.station).toEqual(now.station);
      expect(advance(loaded.station, WINDOW + HANDOVER_TICKS)).toEqual(advance(now.station, WINDOW + HANDOVER_TICKS));
      expect(advance(loaded.station, WINDOW + HANDOVER_TICKS)).toEqual(advance(s, WINDOW + HANDOVER_TICKS));
    }
  });

  it("is saved through the handover", () => {
    const loaded = loadStation(saveStation(docked()));

    expect(loaded.ok && loaded.station).toEqual({ ...docked(), history: [] });
  });

  it("can be saved and loaded at every moment of docking and handover, with beds full (#212)", () => {
    const start = rich();
    const full = { ...start, modules: start.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 4 } : m)) };
    const here = advance(run(full, rotation(2)), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const id = report(here).arrivals[0]?.id ?? 0;
    let s = run(here, { type: "dock", arrivalId: id, position: { x: 1, y: 0 }, rotation: 180 });
    for (let t = 0; t <= DOCKING_TICKS + HANDOVER_TICKS + 1; t += 5) {
      const loaded = loadStation(saveStation(s));
      if (!loaded.ok) throw new Error(`tick ${t}: ${loaded.message}`);
      expect(loaded.station.modules.map((m) => m.crew)).toEqual(s.modules.map((m) => m.crew));
      expect(report(loaded.station).decisions).toEqual(report(s).decisions);
      expect(campaign(loaded.station).deliveries).toEqual(campaign(s).deliveries);
      const d = decision(s);
      if (d?.rotation && d.rotation.leaving === null) s = run(s, { type: "decide-crew", decisionId: d.id, sendHome: old(s)?.id ?? 0 });
      s = advance(s, 5);
    }
  });
});

describe("crew moves in the campaign (#228)", () => {
  it("keep no undo history: there's no undo in the campaign, so it would only grow", () => {
    const s = createCampaign(1);
    const hab = s.modules.find((m) => m.type === "habitat");
    const hub = s.modules.find((m) => m.type === "docking-hub");
    if (!hab || !hub) throw new Error("no habitat or hub");
    const moved = applyCommand(s, { type: "move-crew", from: hab.id, to: hub.id });
    if (!moved.ok) throw new Error(moved.message);
    expect(moved.station.history).toEqual([]);
  });
});
