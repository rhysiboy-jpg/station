// The Money window's breakdown, in words (#122).
import { describe, expect, it } from "vitest";
import { INTEREST_EXPLAINED, ledgerRows } from "./moneyBreakdown";
import type { LedgerEntry } from "../sim";

describe("an orbit's money, in words", () => {
  it("names a chapter's grant, after funding (#242)", () => {
    const entry: LedgerEntry = { orbit: 9, funding: 3, operatingCost: 0, publicInterestChange: 0, lines: [{ source: "grant", amount: 450, title: "the self-sufficiency projects" }, { source: "funding", amount: 3 }] };
    expect(ledgerRows(entry).rows.map((r) => r.label)).toEqual(["Funding", "Grant: the self-sufficiency projects"]);
  });

  it("lists each line in and out, with the net", () => {
    const entry: LedgerEntry = {
      orbit: 3,
      funding: 3,
      operatingCost: 0.8,
      publicInterestChange: 0,
      lines: [
        { source: "payout", amount: 4, title: "Sleep study" },
        { source: "fee", amount: -1, title: "Earth imaging" },
        { source: "launches", amount: -42, title: "Light cargo vehicle" },
        { source: "launches", amount: 40, title: "Light cargo vehicle, cancelled" },
        { source: "development", amount: -15, title: "Airlock module" },
        { source: "funding", amount: 3, base: 1.5, fromInterest: 1.5, interest: 30 },
        { source: "crew", amount: -0.5 },
        { source: "modules", amount: -0.3 },
      ],
    };
    const { rows, net } = ledgerRows(entry);
    expect(rows).toEqual([
      { label: "Funding: $1.5M base, $1.5M from interest 30", amount: "+$3.0M", className: "money-in" },
      { label: "Paid: Sleep study", amount: "+$4.0M", className: "money-in" },
      { label: "Refund: Light cargo vehicle, cancelled", amount: "+$40.0M", className: "money-in" },
      { label: "Fee: Earth imaging", amount: "−$1.0M", className: "money-out" },
      { label: "Launch: Light cargo vehicle", amount: "−$42.0M", className: "money-out" },
      { label: "Developing: Airlock module", amount: "−$15.0M", className: "money-out" },
      { label: "Crew", amount: "−$0.5M", className: "money-out" },
      { label: "Modules", amount: "−$0.3M", className: "money-out" },
    ]);
    expect(net).toEqual({ amount: "−$11.8M", className: "money-out" });
  });

  it("an older entry without lines shows funding and operating cost", () => {
    const { rows, net } = ledgerRows({ orbit: 1, funding: 3, operatingCost: 0.8, publicInterestChange: 0 });
    expect(rows.map((r) => r.label)).toEqual(["Funding", "Operating cost"]);
    expect(net.amount).toBe("+$2.2M");
  });

  it("says what public interest does, from the economy's own numbers", () => {
    expect(INTEREST_EXPLAINED).toMatch(/^Public interest sets funding: \$1\.5M an orbit, plus \$0\.05M per point\./);
  });
});
