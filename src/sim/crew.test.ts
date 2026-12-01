import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_ECONOMY,
  campaignOf,
  createCampaign,
  DOCKING_TICKS,
  dockingSpots,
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
  vehicle: "crew-capsule",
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
  it("brings crew up in a capsule that docks as their escape vehicle, at a port the player picks", () => {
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
    // 2 aboard, 4 beds; a new capsule adds 4 seats, so beds (4) cap it.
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

describe("a crew capsule docking beside the old escape vehicle", () => {
  /** Two new crew whose capsule has just docked at the hub's east docking port. */
  let cached: Station | undefined;
  const docked = () => {
    if (cached) return cached;
    const here = advance(run(rich(), crewLaunch(2)), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
    const id = report(here).arrivals[0]?.id ?? 0;
    cached = advance(run(here, { type: "dock", arrivalId: id, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
    return cached;
  };
  const decision = (station: Station) => report(station).decisions[0];
  const capsule = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === 1);
  const old = (station: Station) => station.modules.find((m) => m.type === "crew-vehicle" && m.position.x === -1);

  it("asks whether to keep the old one or send it home, and until then keeps both", () => {
    const station = docked();

    expect(decision(station)).toMatchObject({ capsuleId: capsule(station)?.id, oldVehicles: [old(station)?.id] });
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

    expect(vehicles(sent)).toEqual([capsule(station)]);
    expect(report(sent).seats).toBe(4);
    expect(report(sent).news.at(-1)?.text).toMatch(/gone home empty/);
    const waiting = { ...sent, campaign: { ...campaign(sent), arrivals: [{ id: 99, module: "cargo-ship" as const }] } };
    expect(dockingSpots(waiting, 99)).toEqual([expect.objectContaining({ side: "west" })]);
  });

  it("won't send home the new capsule, a vehicle with crew aboard, or one whose seats are needed", () => {
    const station = docked();
    const id = decision(station)?.id ?? 0;
    expect(applyCommand(station, { type: "decide-crew", decisionId: id, sendHome: capsule(station)?.id ?? 0 })).toMatchObject({ ok: false, reason: "not-an-old-vehicle" });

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
