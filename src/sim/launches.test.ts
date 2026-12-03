import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  campaignOf,
  createCampaign,
  createStation,
  EQUIPMENT_COSTS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_VEHICLES,
  LAUNCH_WINDOW_ORBITS,
  launchWindowsAfter,
  lifeSupportOf,
  loadStation,
  saveStation,
  SUPPLY_COSTS,
  TICKS_PER_ORBIT,
  type Command,
  type CommandResult,
  type LaunchVehicleId,
  type Manifest,
  type Station,
  dockingSpots,
} from "./index";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

const WINDOW = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
const manifest: Manifest = { equipment: { "lab-rack": 2, battery: 1 }, food: 20, water: 10 };
const order = (window = WINDOW, m: Manifest = manifest, vehicle: LaunchVehicleId = "light-cargo"): Command => ({
  type: "order-launch",
  vehicle,
  window,
  manifest: m,
});
const priceOf = (vehicle: LaunchVehicleId, m: Manifest) =>
  LAUNCH_VEHICLES[vehicle].price +
  Object.entries(m.equipment).reduce((sum, [id, n]) => sum + EQUIPMENT_COSTS[id as keyof typeof EQUIPMENT_COSTS].price * (n ?? 0), 0) +
  m.food * SUPPLY_COSTS.food.pricePerKg +
  m.water * SUPPLY_COSTS.water.pricePerKg;

describe("launch windows", () => {
  it("come every few orbits", () => {
    expect(launchWindowsAfter(0, 3)).toEqual([WINDOW, 2 * WINDOW, 3 * WINDOW]);
    expect(launchWindowsAfter(WINDOW, 1)).toEqual([2 * WINDOW]);
  });

  it("are listed in the campaign", () => {
    expect(report(createCampaign(1)).windows[0]).toBe(WINDOW);
  });
});

describe("a launch on its way (#121, #135)", () => {
  it("runs from booking to arrival, however far ahead it was booked", () => {
    // Booked at tick 0 for the third window.
    const ordered = accepted(applyCommand(createCampaign(1), order(3 * WINDOW)));
    const arrives = 3 * WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;
    expect(report(ordered).launches[0]?.progress).toBeCloseTo(0, 6);
    expect(report(advance(ordered, WINDOW)).launches[0]?.progress).toBeCloseTo(WINDOW / arrives, 3);
    expect(report(advance(ordered, arrives - 1)).launches[0]?.progress).toBeGreaterThan(0.99);
  });

  it("keeps its booking time when changed", () => {
    const ordered = accepted(applyCommand(createCampaign(1), order(3 * WINDOW)));
    const later = advance(ordered, WINDOW);
    const id = campaign(later).launches[0]?.id ?? -1;
    const changed = accepted(applyCommand(later, { type: "change-launch", launchId: id, vehicle: "light-cargo", window: 3 * WINDOW, manifest: { ...manifest, food: 30 } }));
    expect(campaign(changed).launches[0]?.booked).toBe(0);
  });

  it("from an older save, with no booking time, counts from the window before its own", () => {
    const ordered = accepted(applyCommand(createCampaign(1), order(3 * WINDOW)));
    const { booked: _booked, ...older } = campaign(ordered).launches[0] as NonNullable<ReturnType<typeof campaign>["launches"][number]>;
    const loaded = loadStation(saveStation({ ...ordered, campaign: { ...campaign(ordered), launches: [older] } }));
    if (!loaded.ok) throw new Error(loaded.message);
    expect(report(advance(loaded.station, 2 * WINDOW)).launches[0]?.progress).toBeCloseTo(0, 6);
  });

  it("is 0% along when booked, and 100% on arrival", () => {
    // Ordered at tick 0 for the first window; it arrives two orbits after.
    const ordered = accepted(applyCommand(createCampaign(1), order()));
    const arrives = WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;
    expect(report(ordered).launches[0]?.progress).toBeCloseTo(0, 6);
    expect(report(advance(ordered, WINDOW)).launches[0]?.progress).toBeCloseTo(WINDOW / arrives, 3);
    expect(report(advance(ordered, arrives - 1)).launches[0]?.progress).toBeGreaterThan(0.99);
  });
});

describe("ordering a launch", () => {
  it("charges the vehicle and everything on it", () => {
    const station = accepted(applyCommand(createCampaign(1), order()));

    expect(report(station).money).toBeCloseTo(100 - priceOf("light-cargo", manifest), 6);
    expect(report(station).launches).toEqual([
      expect.objectContaining({ vehicle: "light-cargo", window: WINDOW, arrives: WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT, status: "ordered" }),
    ]);
  });

  it("is refused over the vehicle's mass limit", () => {
    const heavy: Manifest = { equipment: {}, food: LAUNCH_VEHICLES["light-cargo"].massLimit + 1, water: 0 };

    expect(applyCommand(createCampaign(1), order(WINDOW, heavy))).toMatchObject({ ok: false, reason: "too-heavy" });
    expect(applyCommand(createCampaign(1), order(WINDOW, heavy, "medium-cargo")).ok).toBe(true);
  });

  it("is refused in debt, or without the money", () => {
    const broke = { ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), money: -1 } };
    const poor = { ...createCampaign(1), campaign: { ...campaign(createCampaign(1)), money: 5 } };

    expect(applyCommand(broke, order())).toMatchObject({ ok: false, reason: "in-debt" });
    expect(applyCommand(poor, order())).toMatchObject({ ok: false, reason: "no-money" });
  });

  it("is refused for a window that has passed or isn't a window", () => {
    const later = advance(createCampaign(1), WINDOW + 1);

    expect(applyCommand(later, order(WINDOW))).toMatchObject({ ok: false, reason: "no-window" });
    expect(applyCommand(createCampaign(1), order(WINDOW + 7))).toMatchObject({ ok: false, reason: "no-window" });
  });

  it("is refused when empty", () => {
    expect(applyCommand(createCampaign(1), order(WINDOW, { equipment: {}, food: 0, water: 0 }))).toMatchObject({
      ok: false,
      reason: "empty-launch",
    });
  });

  it("is only in the campaign", () => {
    expect(applyCommand(createStation(), order())).toMatchObject({ ok: false, reason: "sandbox" });
  });
});

describe("changing or cancelling an order", () => {
  it("can change it before its window, settling the difference", () => {
    const ordered = accepted(applyCommand(createCampaign(1), order()));
    const id = report(ordered).launches[0]?.id ?? 0;
    const smaller: Manifest = { equipment: {}, food: 30, water: 0 };
    const changed = accepted(applyCommand(ordered, { type: "change-launch", launchId: id, vehicle: "light-cargo", window: 2 * WINDOW, manifest: smaller }));

    expect(report(changed).money).toBeCloseTo(100 - priceOf("light-cargo", smaller), 6);
    expect(report(changed).launches[0]).toMatchObject({ id, window: 2 * WINDOW, manifest: smaller });
  });

  it("can cancel it before its window, with a full refund", () => {
    const ordered = accepted(applyCommand(createCampaign(1), order()));
    const id = report(ordered).launches[0]?.id ?? 0;
    const cancelled = accepted(applyCommand(ordered, { type: "cancel-launch", launchId: id }));

    expect(report(cancelled).money).toBe(100);
    expect(report(cancelled).launches).toEqual([]);
  });

  it("can't once it has launched", () => {
    const flying = advance(accepted(applyCommand(createCampaign(1), order())), WINDOW - createCampaign(1).tick);
    const id = report(flying).launches[0]?.id ?? 0;

    expect(report(flying).launches[0]?.status).toBe("in-flight");
    expect(applyCommand(flying, { type: "cancel-launch", launchId: id })).toMatchObject({ ok: false, reason: "launched" });
  });
});

describe("a launch's arrival", { timeout: 30_000 }, () => {
  // Built once and shared: stations never mutate, and the run is long.
  let cached: Station | undefined;
  const arrived = () => (cached ??= advance(accepted(applyCommand(createCampaign(1), order())), WINDOW + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT));

  it("arrives as a cargo ship waiting for a docking port, its manifest aboard, and is gone from the list", () => {
    const station = arrived();

    expect(report(station).arrivals).toEqual([
      expect.objectContaining({ module: "cargo-ship", cargo: { food: 20, water: 10, equipment: { "lab-rack": 2, battery: 1 } } }),
    ]);
    expect(report(station).cargo.equipment).toEqual({});
    expect(report(station).launches).toEqual([]);
  });

  it("makes the news", () => {
    expect(report(arrived()).news.at(-1)?.text).toMatch(/cargo ship has arrived/i);
  });

  it("doesn't count delivered water as water used", () => {
    // Docked, its 10 kg of water reach the hold mid-orbit. Counted as used, they would make that
    // orbit's use negative and leave no estimate.
    const station = arrived();
    const id = report(station).arrivals[0]?.id ?? 0;
    const spot = dockingSpots(station, id)[0];
    if (!spot) throw new Error("no free docking port");
    const docked = advance(accepted(applyCommand(station, { type: "dock", arrivalId: id, position: spot.position, rotation: spot.rotation })), TICKS_PER_ORBIT);

    expect(report(docked).waterOrbitsLeft).toBeGreaterThan(100);
    expect(lifeSupportOf(docked).water.stored).toBeCloseTo(lifeSupportOf(docked).water.capacity, 6);
  });
});

describe("a campaign save", () => {
  it("keeps launches ordered and in flight", () => {
    const station = advance(accepted(applyCommand(createCampaign(1), order())), 10);
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && loaded.station).toEqual({ ...station, history: [] });
  });
});
