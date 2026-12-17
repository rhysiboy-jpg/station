// Progress on the Contracts and Launches buttons (#121).
import { describe, expect, it } from "vitest";
import { contractsProgress, launchesProgress } from "./buttonProgress";
import type { CampaignReport } from "../sim";

type Contracts = CampaignReport["contracts"];
type Launches = CampaignReport["launches"];

const running = (title: string, elapsed: number, orbitsLeft: number, holds: boolean[] = [true]) =>
  ({ id: 1, contract: { title }, elapsed, orbitsLeft, holds: holds.map((met) => ({ met })) }) as unknown as Contracts[number];

const launch = (id: number, vehicle: string, arrives: number, progress: number) =>
  ({ id, vehicle, arrives, progress, manifest: { equipment: {}, food: 0, water: 0 } }) as unknown as Launches[number];

describe("the Contracts button", () => {
  it("is empty with nothing running", () => {
    expect(contractsProgress([])).toEqual({ fill: null, alert: false, list: [] });
  });

  it("fills for the contract closest to finishing, and lists them all", () => {
    const p = contractsProgress([running("Sleep study", 0.3, 4), running("Earth imaging", 0.8, 1)]);
    expect(p.fill).toBeCloseTo(0.8);
    expect(p.alert).toBe(false);
    expect(p.list.map((l) => l.title)).toEqual(["Earth imaging", "Sleep study"]);
    expect(p.list[0]).toMatchObject({ share: 0.8, detail: "1.0 orbits left", lights: ["good"] });
  });

  it("alerts while any contract is failing, not only the one filling", () => {
    const p = contractsProgress([running("Sleep study", 0.3, 4, [true, false]), running("Earth imaging", 0.8, 1)]);
    expect(p.fill).toBeCloseTo(0.8);
    expect(p.alert).toBe(true);
    expect(p.list[1]?.lights).toEqual(["good", "bad"]);
  });
});

describe("a Retainer past its minimum term (#225)", () => {
  it("lists last, says it's free to end, and doesn't fill the button", () => {
    const free = { ...running("Weather watch", 1, 0), retainer: { perOrbit: 2, freeFrom: 0, free: true, lapses: 0 } } as Contracts[number];
    const p = contractsProgress([free, running("Sleep study", 0.3, 4)]);
    expect(p.list.map((l) => l.title)).toEqual(["Sleep study", "Weather watch"]);
    expect(p.list[1]).toMatchObject({ detail: "free to end" });
    expect(p.fill).toBeCloseTo(0.3);
    expect(contractsProgress([free]).fill).toBeNull();
  });
});

describe("the Launches button", () => {
  it("is empty with nothing on its way", () => {
    expect(launchesProgress([])).toEqual({ fill: null, alert: false, list: [] });
  });

  it("fills for the next arrival, and lists every launch on its way", () => {
    const p = launchesProgress([launch(2, "module-carrier", 5000, 0.2), launch(1, "light-cargo", 3000, 0.6)]);
    expect(p.fill).toBeCloseTo(0.6);
    expect(p.list.map((l) => l.title)).toEqual(["Light cargo vehicle", "Module carrier"]);
    expect(p.list[0]?.detail).toMatch(/^arrives orbit \d+$/);
  });
});
