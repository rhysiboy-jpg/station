// Where the money comes from (#122): each orbit's ledger entry breaks the
// orbit's money down by source, and the lines add up to the change in money.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  CAMPAIGN_ECONOMY,
  campaignOf,
  contractById,
  createCampaign,
  LAUNCH_WINDOW_ORBITS,
  loadStation,
  saveStation,
  TICKS_PER_ORBIT,
  type CommandResult,
  type Station,
} from "./index";

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};
const report = (station: Station) => {
  const c = campaignOf(station);
  if (!c) throw new Error("not a campaign");
  return c;
};
const sum = (lines: { amount: number }[]) => lines.reduce((s, l) => s + l.amount, 0);

/** A first orbit with a payout, a fee, a launch order and a development, then the orbit's end. */
function busyOrbit(): { before: Station; after: Station } {
  const base = createCampaign(1);
  const c = base.campaign as NonNullable<Station["campaign"]>;
  // Two contracts on the board: one met at once (two crew aboard), one abandoned for its fee.
  const met = { ...contractById("sleep-study"), orbits: 0.001 };
  const dropped = { ...contractById("sleep-study"), id: "dropped", title: "Dropped study" };
  const offered: Station = { ...base, campaign: { ...c, board: [{ offerId: 1, contract: met }, { offerId: 2, contract: dropped }] } };
  let s = ok(applyCommand(offered, { type: "accept-contract", offerId: 1 }));
  s = ok(applyCommand(s, { type: "accept-contract", offerId: 2 }));
  const runningId = report(s).contracts.find((k) => k.contract.title === "Dropped study")?.id ?? 0;
  s = ok(applyCommand(s, { type: "abandon-contract", contractId: runningId }));
  s = ok(applyCommand(s, { type: "order-launch", vehicle: "light-cargo", window: LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT, manifest: { equipment: { battery: 1 }, food: 0, water: 0 } }));
  s = ok(applyCommand(s, { type: "develop", unlock: "airlock-module" }));
  return { before: base, after: advance(s, TICKS_PER_ORBIT) };
}

describe("the ledger's breakdown", () => {
  it("adds up exactly to the orbit's change in money", () => {
    const { before, after } = busyOrbit();
    const entry = report(after).ledger.at(-1);
    expect(entry?.lines).toBeDefined();
    expect(sum(entry?.lines ?? [])).toBeCloseTo(report(after).money - report(before).money, 6);
  });

  it("names every source: funding, payouts, fees, crew, modules, launches and development", () => {
    const { after } = busyOrbit();
    const lines = report(after).ledger.at(-1)?.lines ?? [];
    expect(new Set(lines.map((l) => l.source))).toEqual(new Set(["funding", "payout", "fee", "crew", "modules", "launches", "development"]));
    expect(lines.find((l) => l.source === "payout")).toMatchObject({ title: "Sleep study" });
    expect(lines.find((l) => l.source === "fee")).toMatchObject({ title: "Dropped study" });
    expect(lines.find((l) => l.source === "development")?.amount).toBeLessThan(0);
    expect(lines.find((l) => l.source === "launches")?.amount).toBeLessThan(0);
  });

  it("splits funding into its base and its part from public interest", () => {
    const start = createCampaign(1);
    const entry = report(advance(start, TICKS_PER_ORBIT)).ledger.at(-1);
    const funding = entry?.lines?.find((l) => l.source === "funding");
    expect(funding?.base).toBe(CAMPAIGN_ECONOMY.funding.base);
    expect((funding?.base ?? 0) + (funding?.fromInterest ?? 0)).toBeCloseTo(funding?.amount ?? 0, 6);
    expect(funding?.interest).toBeCloseTo(report(start).publicInterest, 6);
  });

  it("starts each orbit afresh", () => {
    const { after } = busyOrbit();
    const next = report(advance(after, TICKS_PER_ORBIT)).ledger.at(-1)?.lines ?? [];
    expect(next.map((l) => l.source).sort()).toEqual(["crew", "funding", "modules"]);
  });

  it("is kept in a save, and an older save without one still loads", () => {
    const { after } = busyOrbit();
    expect(loadStation(saveStation(after))).toEqual({ ok: true, station: after });
    const old = JSON.parse(saveStation(after));
    for (const e of old.station.campaign.ledger) delete e.lines;
    delete old.station.campaign.moneyThisOrbit;
    const loaded = loadStation(JSON.stringify(old));
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(report(loaded.station).ledger.at(-1)?.lines).toBeUndefined();
  });
});
