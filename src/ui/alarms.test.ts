import { describe, expect, it } from "vitest";
import { createCampaign, mountKey, withFire, withLeak } from "../sim";
import { alarmBetween, speedAfter } from "./alarms";

describe("alarms (#164)", () => {
  const station = createCampaign(1);

  it("go off when equipment is newly damaged or a leak opens, and not otherwise", () => {
    expect(alarmBetween(station, station)).toBeNull();
    expect(alarmBetween(station, { ...station, damaged: [mountKey(4, { kind: "slot", index: 0 })] })).toBe("slow");
    expect(alarmBetween(station, withLeak(station, 4, "small"))).toBe("slow");
    const leaking = withLeak(station, 4, "small");
    expect(alarmBetween(leaking, leaking)).toBeNull();
  });

  it("pause the game when a fire starts (#165)", () => {
    expect(alarmBetween(station, withFire(station, 3))).toBe("pause");
    expect(alarmBetween(withFire(station, 3), withFire(station, 3))).toBeNull();
    expect(speedAfter("pause", 10)).toBe(0);
    expect(speedAfter("pause", 1)).toBe(0);
  });

  it("drop 3× and 10× to 1×; never unpause or speed up", () => {
    expect(speedAfter("slow", 10)).toBe(1);
    expect(speedAfter("slow", 3)).toBe(1);
    expect(speedAfter("slow", 1)).toBe(1);
    expect(speedAfter("slow", 0)).toBe(0);
    expect(speedAfter(null, 10)).toBe(10);
  });
});
