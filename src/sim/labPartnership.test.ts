// Chapter 2's opener (#204): finishing chapter 1 puts the Lab partnership on
// the fresh board. Met, it pays 55% of the lab's cost (the module and the module
// carrier that launches it) as money off a launch. It's never drawn otherwise.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CHAPTERS,
  CONTRACTS,
  createCampaign,
  LAB_PARTNERSHIP_CREDIT,
  LAUNCH_VEHICLES,
  MODULE_COSTS,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Station,
} from "./index";
import { stepChapters } from "./chapters";
import { storiesFor } from "./generator";

function accepted(result: CommandResult): Station {
  if (!result.ok) throw new Error(`expected accepted, got ${result.reason}: ${result.message}`);
  return result.station;
}
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;

/** A campaign whose chapter 1 milestones are all met: the next tick opens chapter 2. */
function finishingChapter1(): Station {
  const s = createCampaign(1);
  return { ...s, campaign: { ...campaign(s), milestonesMet: CHAPTERS[0]?.milestones.map((_, i) => i) ?? [] } };
}
const offerOf = (s: Station) => campaign(s).board.find((o) => o.contract.id === "lab-partnership");

describe("the Lab partnership", () => {
  it("pays a little over half the lab's cost: 55% of its module and the module carrier, all usable off the carrier", () => {
    expect(LAB_PARTNERSHIP_CREDIT).toBeCloseTo((MODULE_COSTS.lab.price + LAUNCH_VEHICLES["module-carrier"].price) * 0.55);
    // Launch credit comes off a vehicle's price, so more than the carrier's would be lost.
    expect(LAB_PARTNERSHIP_CREDIT).toBeLessThanOrEqual(LAUNCH_VEHICLES["module-carrier"].price);
  });

  it("opens chapter 2's board, and is met with money off the next launch", () => {
    const s = stepChapters(finishingChapter1());
    expect(campaign(s).chapter).toBe(2);
    const offer = offerOf(s);
    expect(offer).toBeDefined();
    const taken = accepted(applyCommand(s, { type: "accept-contract", offerId: offer?.offerId ?? -1 }));
    const credit = campaign(taken).launchCredit;
    const done = advance(taken, 4 * TICKS_PER_ORBIT + 1);
    expect(campaign(done).contracts).toEqual([]);
    expect(campaign(done).launchCredit - credit).toBe(LAB_PARTNERSHIP_CREDIT);
  });

  it("is never drawn onto a board otherwise", () => {
    expect(CONTRACTS.some((k) => k.id === "lab-partnership")).toBe(true);
    for (const chapter of [1, 2, 3, 4, 5]) expect(storiesFor(chapter).map((k) => k.id)).not.toContain("lab-partnership");
  });
});
