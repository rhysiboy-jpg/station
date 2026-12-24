// Decisions (#91): every choice the game waits on the player for, listed in
// one place for the pause rule. A spacecraft waiting for a docking port, a
// crew spacecraft's keep or send home, and a complication's new terms.
import { describe, expect, it } from "vitest";
import { advance, applyCommand, campaignOf, contractById, createCampaign, TICKS_PER_ORBIT, type CommandResult, type Contract, type Station } from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const campaign = (station: Station) => station.campaign as NonNullable<Station["campaign"]>;
const waiting = (station: Station) => campaignOf(station)?.waiting ?? [];

describe("decisions waiting", () => {
  it("none at the start", () => {
    expect(waiting(createCampaign(1))).toEqual([]);
  });

  it("a spacecraft waiting for a docking port; a module waiting to be placed is not one", () => {
    const base = createCampaign(1);
    const s = { ...base, campaign: { ...campaign(base), arrivals: [{ id: 4, module: "cargo-ship" as const }, { id: 5, module: "corridor" as const }], nextArrivalId: 6 } };
    expect(waiting(s)).toEqual([{ kind: "dock", id: 4 }]);
  });

  it("a crew spacecraft's keep or send home, until a rotation's vehicle is picked", () => {
    const base = createCampaign(1);
    const spacecraft = base.modules.find((m) => m.type === "crew-vehicle")?.id ?? 0;
    const s = { ...base, campaign: { ...campaign(base), decisions: [{ id: 2, newVehicleId: spacecraft }], nextDecisionId: 3 } };
    expect(waiting(s)).toEqual([{ kind: "crew", id: 2 }]);
    const kept = ok(applyCommand(s, { type: "decide-crew", decisionId: 2, sendHome: null }));
    expect(waiting(kept)).toEqual([]);
    const picked = { ...base, campaign: { ...campaign(base), decisions: [{ id: 3, newVehicleId: spacecraft, rotation: { crew: 2, handoverUntil: 999, leaving: spacecraft } }] } };
    expect(waiting(picked)).toEqual([]);
  });

  it("a complication once it comes, until it's answered", () => {
    const base = createCampaign(1);
    const contract: Contract = {
      ...contractById("sleep-study"),
      complication: { kind: "extension", at: 0.5, text: "Keep the crew aboard 3 orbits longer, for more pay.", orbits: 3, reward: { money: 2, publicInterest: 0 } },
    };
    const running = ok(applyCommand({ ...base, campaign: { ...campaign(base), board: [{ offerId: 99, contract }] } }, { type: "accept-contract", offerId: 99 }));
    expect(waiting(running)).toEqual([]);
    const come = advance(running, 3 * TICKS_PER_ORBIT + 1);
    const id = campaign(come).contracts[0]?.id ?? 0;
    expect(waiting(come)).toEqual([{ kind: "complication", id }]);
    expect(waiting(ok(applyCommand(come, { type: "decide-complication", contractId: id, take: false })))).toEqual([]);
  });
});
