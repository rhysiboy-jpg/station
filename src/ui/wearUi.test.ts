// The Jobs window's "Due for service" list and the Wear overlay (#164).
import { describe, expect, it } from "vitest";
import { applyCommand, createCampaign, mountKey, startWear, type Station } from "../sim";
import { overlayFor } from "../view/overlays";
import { palette } from "../view/palette";
import { describeJob, serviceRows } from "./campaignPanels";

const OXYGEN = { kind: "slot", index: 0 } as const;
const worn = (wear: Record<string, number>): Station => ({ ...startWear(createCampaign(1)), wear });

describe("due for service", () => {
  it("lists everything past half worn, most worn first, and marks what's queued", () => {
    const station = worn({ [mountKey(4, OXYGEN)]: 0.7, [mountKey(2, { kind: "hardpoint", index: 0 })]: 0.9, [mountKey(4, { kind: "slot", index: 1 })]: 0.3 });
    expect(serviceRows(station).map((r) => r.text)).toEqual(["Solar panel on the truss segment · wear 90%", "Oxygen generator / CO2 scrubber in the life support module · wear 70%"]);
    const withSpares = { ...station, campaign: { ...(station.campaign as NonNullable<Station["campaign"]>), cargo: { ...(station.campaign as NonNullable<Station["campaign"]>).cargo, spares: 10 } } };
    const queued = applyCommand(withSpares, { type: "queue-service", moduleId: 4, mount: OXYGEN });
    if (!queued.ok) throw new Error(queued.message);
    expect(serviceRows(queued.station).map((r) => r.queued)).toEqual([false, true]);
  });

  it("is empty before chapter 4", () => {
    expect(serviceRows({ ...createCampaign(1), wear: { [mountKey(4, OXYGEN)]: 0.9 } })).toEqual([]);
  });
});

describe("the Wear overlay", () => {
  it("shades each module by its most worn piece: yellow when due, red when damaged", () => {
    const station = worn({ [mountKey(4, OXYGEN)]: 0.7, [mountKey(2, { kind: "hardpoint", index: 0 })]: 0.2 });
    const overlay = overlayFor("wear", station).modules;
    expect(overlay[4]).toMatchObject({ tint: palette.warning, figure: "wear 70%" });
    expect(overlay[2]).toMatchObject({ tint: palette.label, figure: "wear 20%" });
    expect(overlay[3]).toBeUndefined();
    const damaged = overlayFor("wear", { ...station, damaged: [mountKey(2, { kind: "hardpoint", index: 1 })] }).modules;
    expect(damaged[2]).toMatchObject({ tint: palette.danger, figure: "damaged" });
  });
});

describe("a service in the hold (#230)", () => {
  it("says it's from the hold, and where crew do it", () => {
    const job = { id: 1, kind: "service", moduleId: 3, equipment: "radiator", progress: 0, duration: 120, spacewalk: false, state: "waiting", workersFrom: [], behindHatch: false, engineerSpeed: false, fatigued: false } as const;
    expect(describeJob({ ...job, workersFrom: [] }, "habitat module")).toBe("Service the radiator from the hold, in the habitat module");
  });
});
