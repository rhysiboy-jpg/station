// #229: rules the UI used to work out for itself, now answered by the sim.
import { describe, expect, it } from "vitest";
import {
  arrivalTick,
  createCampaign,
  guideProgress,
  launchPrice,
  launchQuote,
  LAUNCH_TRANSIT_ORBITS,
  moduleDamaged,
  mountKey,
  parseMountKey,
  TICKS_PER_ORBIT,
  vehiclePrice,
  wishBonus,
  type Contract,
} from "./index";

describe("rules the UI asks the sim for (#229)", () => {
  it("a launch arrives two orbits after its window", () => {
    expect(arrivalTick(2400)).toBe(2400 + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
  });

  it("launch credit comes off the vehicle, no more than its price", () => {
    const s = createCampaign(7);
    const c = { ...s.campaign!, launchCredit: 1000 };
    const manifest = { equipment: {}, food: 100, water: 0 };
    const quote = launchQuote(c, "light-cargo", manifest);
    expect(quote.credit).toBe(vehiclePrice("light-cargo", c));
    expect(quote.price).toBeCloseTo(launchPrice("light-cargo", manifest, c) - quote.credit, 9);
    expect(launchQuote({ ...c, launchCredit: 0 }, "light-cargo", manifest).credit).toBe(0);
  });

  it("a wish pays a quarter of the reward to the nearest half million, at least half a million", () => {
    const k = (money: number) => ({ reward: { money } }) as Contract;
    expect(wishBonus(k(10))).toBe(2.5);
    expect(wishBonus(k(7))).toBe(2);
    expect(wishBonus(k(1))).toBe(0.5);
  });

  it("a module is damaged when anything fitted on it is, and keys read back as they were made", () => {
    const s = createCampaign(7);
    const key = mountKey(4, { kind: "slot", index: 1 });
    expect(parseMountKey(key)).toEqual({ moduleId: 4, mount: { kind: "slot", index: 1 } });
    expect(moduleDamaged({ ...s, damaged: [key] }, 4)).toBe(true);
    expect(moduleDamaged({ ...s, damaged: [mountKey(14, { kind: "hardpoint", index: 0 })] }, 4)).toBe(false);
    expect(moduleDamaged({ ...s, damaged: [mountKey(14, { kind: "hardpoint", index: 0 })] }, 1)).toBe(false);
  });

  it("the guide starts at its first step", () => {
    expect(guideProgress(createCampaign(7))).toEqual({ step: 0, waiting: false });
  });
});
