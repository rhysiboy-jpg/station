// What the systems' bars in the status panel show (#369).
import { describe, expect, it } from "vitest";
import { createCampaign, createStation, type Station, stationReadings } from "../sim";
import { systemBar } from "./systemBars";

const campaign = createCampaign(7);
const withFood = (food: number): Station => ({ ...campaign, campaign: { ...(campaign.campaign as NonNullable<Station["campaign"]>), cargo: { ...(campaign.campaign as NonNullable<Station["campaign"]>).cargo, food } } });

describe("the systems' bars", () => {
  it("has none where a level means nothing", () => {
    for (const id of ["air", "data", "crew"] as const) expect(systemBar(id, campaign)).toBeNull();
    expect(systemBar("food", createStation())).toBeNull();
  });

  it("fills Power to the batteries' charge, with the shedding floors marked", () => {
    const at = (kwh: number) => systemBar("power", { ...campaign, batteries: { "1:0": kwh } });
    expect(at(4)).toEqual({ fill: 0.8, title: "Batteries at 80%: nothing shed.", marks: [0.5, 0.3, 0.15] });
    expect(at(2)?.level).toBe("warn");
    expect(at(0.3)?.level).toBe("bad");
  });

  it("fills Heat to the share of the cooling in use", () => {
    const { networks } = stationReadings(campaign).heat;
    const used = networks.reduce((n, x) => n + x.load, 0) / networks.reduce((n, x) => n + x.capacity, 0);
    expect(systemBar("heat", campaign)?.fill).toBeCloseTo(used, 5);
    expect(systemBar("heat", createStation())).toBeNull();
  });

  it("fills Food at 10 orbits left, and Water once its use has been measured", () => {
    const { foodOrbitsLeft } = stationReadings(withFood(10)).campaign!;
    const perOrbit = 10 / (foodOrbitsLeft as number);
    expect(systemBar("food", withFood(perOrbit * 5))).toEqual({ fill: expect.closeTo(0.5, 5), title: "Food for 5.0 of 10 orbits." });
    expect(systemBar("food", withFood(perOrbit * 40))).toEqual({ fill: 1, title: "Food for 10 orbits or more." });
    expect(systemBar("water", campaign)).toBeNull();
    expect(systemBar("water", { ...campaign, campaign: { ...campaign.campaign!, waterUsedLastOrbit: stationReadings(campaign).campaign!.waterAboard / 2 } })?.fill).toBeCloseTo(0.2, 5);
  });
});
