// The contract limit (#123, #143): one, plus one for every 2 crew aboard, plus
// 2 with Mission control.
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

/** The first campaign with `crew` aboard, `count` long, distinct offers on its board, and Mission control developed or not. */
function offering(count: number, crew: number, missionControl = false): Station {
  const base = createCampaign(1);
  const board = Array.from({ length: count }, (_, i) => ({
    offerId: 100 + i,
    contract: { ...contractById("sleep-study"), id: `study-${i}`, title: `Study ${i}`, holds: [], orbits: 20 },
  }));
  const modules = base.modules.map((m) => (m.type === "habitat" ? { ...m, crew } : m));
  return { ...base, modules, campaign: { ...campaign(base), board, developed: missionControl ? ["mission-control"] : [] } };
}
const acceptAll = (station: Station, ids: number[]) => ids.reduce((s, offerId) => ok(applyCommand(s, { type: "accept-contract", offerId })), station);

describe("the contract limit", () => {
  it("is two, plus one for every 2 crew aboard (#204: a 2-crew station runs 3)", () => {
    expect(BOARD).toMatchObject({ limitBase: 2, crewPerContract: 2, missionControlContracts: 2 });
    expect(campaignOf(offering(1, 0))?.runningLimit).toBe(2);
    expect(campaignOf(offering(1, 1))?.runningLimit).toBe(2);
    expect(campaignOf(offering(1, 2))?.runningLimit).toBe(3);
    expect(campaignOf(offering(1, 5))?.runningLimit).toBe(4);
    expect(campaignOf(offering(1, 6))?.runningLimit).toBe(5);
  });

  it("refuses one past the limit, saying how many are running and what raises it", () => {
    const three = acceptAll(offering(4, 2), [100, 101, 102]);
    expect(campaign(three).contracts).toHaveLength(3);

    const fourth = applyCommand(three, { type: "accept-contract", offerId: 103 });
    expect(fourth).toMatchObject({ ok: false, reason: "at-limit" });
    if (!fourth.ok) expect(fourth.message).toBe("3 contracts are running, the most at once. Every 2 crew aboard raise the limit by one. Mission control adds 2.");
  });

  it("adds 2 with Mission control developed", () => {
    const five = acceptAll(offering(6, 2, true), [100, 101, 102, 103, 104]);
    expect(campaignOf(five)?.runningLimit).toBe(5);

    const sixth = applyCommand(five, { type: "accept-contract", offerId: 105 });
    expect(sixth).toMatchObject({ ok: false, reason: "at-limit", message: "5 contracts are running, the most at once. Every 2 crew aboard raise the limit by one." });
  });

  it("Mission control is a chapter 2 unlock with something to develop, described by what it adds", () => {
    expect(UNLOCKS["mission-control"]).toMatchObject({ name: "Mission control", chapter: 2 });
    expect(UNLOCKS["mission-control"].price).toBeGreaterThan(0);
    expect(UNLOCKS["mission-control"].description).toContain("2 more contracts");
  });

  it("contracts running over a new, lower limit carry on", () => {
    // Four running with 6 crew; then the crew drop to 2, a limit of 3.
    const four = acceptAll(offering(5, 6), [100, 101, 102, 103]);
    const fewer = { ...four, modules: four.modules.map((m) => (m.type === "habitat" ? { ...m, crew: 2 } : m)) };
    const loaded = loadStation(saveStation(fewer));
    if (!loaded.ok) throw new Error(loaded.message);

    const later = advance(loaded.station, TICKS_PER_ORBIT);
    expect(campaign(later).contracts).toHaveLength(4);
    expect(applyCommand(later, { type: "accept-contract", offerId: 104 })).toMatchObject({ ok: false, reason: "at-limit" });
  });
});
