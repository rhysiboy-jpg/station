// A limit on running contracts (#123): 3 at once, 5 with Mission control.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BOARD,
  campaignOf,
  contractById,
  createCampaign,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  UNLOCKS,
  type CommandResult,
  type Station,
} from "./index";

const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};

/** The first campaign with `count` long, distinct offers on its board, and Mission control developed or not. */
function offering(count: number, missionControl = false): Station {
  const base = createCampaign(1);
  const board = Array.from({ length: count }, (_, i) => ({
    offerId: 100 + i,
    contract: { ...contractById("sleep-study"), id: `study-${i}`, title: `Study ${i}`, orbits: 20 },
  }));
  return { ...base, campaign: { ...campaign(base), board, developed: missionControl ? ["mission-control"] : [] } };
}
const acceptAll = (station: Station, ids: number[]) => ids.reduce((s, offerId) => ok(applyCommand(s, { type: "accept-contract", offerId })), station);

describe("the running limit", () => {
  it("runs at most 3 contracts at once, refusing a fourth with how many are running", () => {
    const three = acceptAll(offering(4), [100, 101, 102]);
    expect(campaign(three).contracts).toHaveLength(BOARD.running);
    expect(campaignOf(three)?.runningLimit).toBe(3);

    const fourth = applyCommand(three, { type: "accept-contract", offerId: 103 });
    expect(fourth).toMatchObject({ ok: false, reason: "at-limit" });
    if (!fourth.ok) expect(fourth.message).toBe("3 contracts are running, the most at once. Mission control raises the limit to 5.");
  });

  it("runs 5 with Mission control developed", () => {
    const five = acceptAll(offering(6, true), [100, 101, 102, 103, 104]);
    expect(campaign(five).contracts).toHaveLength(BOARD.runningWithMissionControl);
    expect(campaignOf(five)?.runningLimit).toBe(5);

    const sixth = applyCommand(five, { type: "accept-contract", offerId: 105 });
    expect(sixth).toMatchObject({ ok: false, reason: "at-limit", message: "5 contracts are running, the most at once." });
  });

  it("Mission control is a chapter 2 unlock with something to develop", () => {
    expect(UNLOCKS["mission-control"]).toMatchObject({ name: "Mission control", chapter: 2 });
    expect(UNLOCKS["mission-control"].price).toBeGreaterThan(0);
  });

  it("an older save running more than the limit carries on with all of them", () => {
    // Four running, as a save from before the limit could have.
    const four = acceptAll(offering(5, true), [100, 101, 102, 103]);
    const older = { ...four, campaign: { ...campaign(four), developed: [] } };
    const loaded = loadStation(saveStation(older));
    if (!loaded.ok) throw new Error(loaded.message);

    const later = advance(loaded.station, TICKS_PER_ORBIT);
    expect(campaign(later).contracts).toHaveLength(4);
    expect(applyCommand(later, { type: "accept-contract", offerId: 104 })).toMatchObject({ ok: false, reason: "at-limit" });
  });
});
