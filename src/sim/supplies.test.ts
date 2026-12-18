import { describe, expect, it } from "vitest";
import {
  advance,
  CAMPAIGN_START,
  campaignOf,
  createCampaign,
  CREW,
  failureOf,
  FOOD_LOW_ORBITS,
  lifeSupportOf,
  loadStation,
  saveStation,
  SECONDS_PER_TICK,
  TICKS_PER_ORBIT,
  type Station,
} from "./index";

const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const withCargo = (station: Station, cargo: Partial<NonNullable<Station["campaign"]>["cargo"]>): Station => ({
  ...station,
  campaign: { ...campaign(station), cargo: { ...campaign(station).cargo, ...cargo } },
});
const ORBITS_PER_DAY = 86_400 / (SECONDS_PER_TICK * TICKS_PER_ORBIT);

describe("the cargo hold", () => {
  it("starts with first supplies of food and water, and no equipment", () => {
    const cargo = report(createCampaign(1)).cargo;

    expect(cargo.food).toBe(CAMPAIGN_START.cargo.food);
    expect(cargo.water).toBe(CAMPAIGN_START.cargo.water);
    expect(cargo.food).toBeGreaterThan(0);
    expect(cargo.water).toBeGreaterThan(0);
    expect(cargo.equipment).toEqual({});
  });

  it("can hold equipment, which is saved", () => {
    const station = withCargo(createCampaign(1), { equipment: { "lab-rack": 2, antenna: 1 } });
    const loaded = loadStation(saveStation(station));

    expect(loaded.ok && report(loaded.station).cargo.equipment).toEqual({ "lab-rack": 2, antenna: 1 });
  });

  it("is filled with the starting supplies in a campaign saved before the hold existed", () => {
    const file = JSON.parse(saveStation(createCampaign(1))) as { station: { campaign: Record<string, unknown> } };
    for (const key of ["cargo", "waterAtOrbitStart", "waterUsedLastOrbit"]) delete file.station.campaign[key];
    const loaded = loadStation(JSON.stringify(file));

    expect(loaded.ok && report(loaded.station).cargo).toEqual({ ...CAMPAIGN_START.cargo, equipment: {} });
  });

  it("rejects a save holding equipment the game doesn't know", () => {
    const text = saveStation(withCargo(createCampaign(1), { equipment: { "lab-rack": 1 } })).replace('"lab-rack"', '"warp-core"');

    expect(loadStation(text)).toMatchObject({ ok: false });
  });
});

describe("food", () => {
  it("is eaten at 1.8 kg per person per day, the ISS figure with packaging", () => {
    expect(CREW.foodPerDay).toBe(1.8);
    const start = createCampaign(1);
    const eaten = report(start).cargo.food - report(advance(start, TICKS_PER_ORBIT)).cargo.food;

    expect(eaten).toBeCloseTo((2 * CREW.foodPerDay) / ORBITS_PER_DAY, 6);
  });

  it("says how many orbits are left at the current rate", () => {
    const station = createCampaign(1);

    expect(report(station).foodOrbitsLeft).toBeCloseTo((report(station).cargo.food * ORBITS_PER_DAY) / (2 * CREW.foodPerDay), 3);
  });

  it("warns yellow when fewer than a few orbits are left", () => {
    const perOrbit = (2 * CREW.foodPerDay) / ORBITS_PER_DAY;
    const low = withCargo(createCampaign(1), { food: perOrbit * (FOOD_LOW_ORBITS - 1) });
    const plenty = withCargo(createCampaign(1), { food: perOrbit * (FOOD_LOW_ORBITS + 5) });

    expect(failureOf(low).warnings).toEqual([expect.objectContaining({ condition: "food", level: "yellow" })]);
    expect(failureOf(plenty).warnings).toEqual([]);
  });

  it("warns red when it runs out, and leads to abandonment like water", () => {
    const hungry = withCargo(createCampaign(1), { food: 0 });

    expect(failureOf(hungry).warnings).toEqual([expect.objectContaining({ condition: "food", level: "red" })]);
    const later = advance(hungry, TICKS_PER_ORBIT);
    expect(later.abandoned).toBe(true);
    expect(later.abandonedBecause).toBe("food");
  });

  it("isn't eaten in the sandbox, where there is no hold", () => {
    expect(failureOf({ ...createCampaign(1), campaign: null }).warnings).toEqual([]);
  });
});

describe("water in the hold", () => {
  it("tops up the tanks as they empty", () => {
    const start = createCampaign(1);
    const later = advance(start, TICKS_PER_ORBIT * 2);
    const tanks = lifeSupportOf(later).water;

    expect(tanks.stored).toBeCloseTo(tanks.capacity, 6);
    expect(report(later).cargo.water).toBeLessThan(report(start).cargo.water);
  });

  it("doesn't refill an offline module's tank (#215)", () => {
    // Burnt out, so it stays offline through the tick.
    const start = createCampaign(1);
    const dry = { ...withCargo(start, { water: 100 }), water: { 3: 0, 4: 0 }, offline: [4], burntOut: [4] };
    const after = advance(dry, 1);

    expect(after.water[4]).toBe(0);
    expect(after.water[3]).toBeGreaterThan(0);
  });

  it("fills only the room there is, keeping the rest", () => {
    const start = createCampaign(1);
    const capacity = lifeSupportOf(start).water.capacity;
    const dry = { ...withCargo(start, { water: 100 }), water: { 3: 0, 4: 0 } };
    const after = advance(dry, 1);

    expect(lifeSupportOf(after).water.stored).toBeLessThanOrEqual(capacity + 1e-9);
    expect(report(after).cargo.water).toBeGreaterThan(100 - capacity - 1e-9);
  });

  it("says how many orbits of water are left, tanks and hold together, once an orbit has passed", () => {
    const start = createCampaign(1);
    const later = advance(start, TICKS_PER_ORBIT);
    const used = lifeSupportOf(start).water.stored + report(start).cargo.water - (lifeSupportOf(later).water.stored + report(later).cargo.water);

    expect(report(start).waterOrbitsLeft).toBeNull();
    expect(report(later).waterOrbitsLeft).toBeCloseTo((lifeSupportOf(later).water.stored + report(later).cargo.water) / used, 3);
  });
});
