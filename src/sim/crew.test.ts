import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_ECONOMY,
  campaignOf,
  createCampaign,
  DOCKING_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  lifeSupportOf,
  MODULE_TYPES,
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
  it("is docked from the start, with 3 seats", () => {
    const station = createCampaign(1);

    expect(vehicles(station)).toHaveLength(1);
    expect(MODULE_TYPES["crew-vehicle"].seats).toBe(3);
    expect(report(station).seats).toBe(3);
  });

  it("caps crew at the lower of beds and seats", () => {
    // One habitat (4 beds) and one escape vehicle (3 seats).
    expect(report(createCampaign(1)).crewCap).toBe(3);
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
    expect(report(docked).seats).toBe(6);
  });

  it("is refused when it would bring more crew than beds or seats allow, counting crew already on the way", () => {
    // 2 aboard, 4 beds; a new capsule adds 3 seats, so beds (4) cap it.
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
