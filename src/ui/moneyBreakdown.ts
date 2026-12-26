// The Money window's breakdown (#122): an orbit's ledger lines in words, money
// in first, then money out, with the net. Pure: no DOM, tested directly.
import { CAMPAIGN_ECONOMY, type LedgerEntry, type MoneyLine, type MoneySource } from "../sim";
import { money, moneyChange } from "./words";

export interface LedgerRow {
  label: string;
  amount: string;
  className: "money-in" | "money-out";
}

const plain = (m: number) => money(Math.abs(m));

const { funding } = CAMPAIGN_ECONOMY;

/** What public interest does, in one line, with funding scaled by the difficulty (#244). */
export const interestExplained = (scale = 1): string =>
  `Public interest sets funding: ${plain(scale * funding.base)} an orbit, plus $${(scale * funding.perPoint).toFixed(scale === 1 ? 2 : 3)}M per point. ` +
  "It rises with research and met contracts, falls with failures and slowly fades.";

/** What public interest does on Standard. */
export const INTEREST_EXPLAINED = interestExplained();

/** The order lines are listed in: in, then out. */
const ORDER: MoneySource[] = ["funding", "grant", "payout", "fee", "launches", "development", "manoeuvres", "reviews", "crew", "modules"];

function label(line: MoneyLine): string {
  switch (line.source) {
    case "funding":
      return line.base !== undefined && line.fromInterest !== undefined
        ? `Funding: ${plain(line.base)} base, ${plain(line.fromInterest)} from interest ${(line.interest ?? 0).toFixed(0)}`
        : "Funding";
    case "grant":
      return `Grant: ${line.title ?? "from Earth"}`;
    case "payout":
      return `Paid: ${line.title ?? "a contract"}`;
    case "fee":
      return `Fee: ${line.title ?? "a contract"}`;
    case "launches":
      return `${line.amount >= 0 ? "Refund" : "Launch"}: ${line.title ?? "a launch"}`;
    case "development":
      return `Developing: ${line.title ?? "an unlock"}`;
    case "manoeuvres":
      return `Turning the station: ${line.title ?? "a new attitude"}`;
    case "reviews":
      return line.amount >= 0 ? "Refund: an independent review" : "An independent review";
    case "crew":
      return "Crew";
    case "modules":
      return "Modules";
  }
}

const row = (text: string, amount: number): LedgerRow => ({ label: text, amount: moneyChange(amount), className: amount >= 0 ? "money-in" : "money-out" });

/** An orbit's lines, money in first, and its net. An older entry has only funding and operating cost. */
export function ledgerRows(entry: LedgerEntry): { rows: LedgerRow[]; net: { amount: string; className: "money-in" | "money-out" } } {
  const lines = entry.lines;
  if (!lines) {
    const net = entry.funding - entry.operatingCost;
    return { rows: [row("Funding", entry.funding), row("Operating cost", -entry.operatingCost)], net: { amount: moneyChange(net), className: net >= 0 ? "money-in" : "money-out" } };
  }
  const rank = (l: MoneyLine) => (l.amount >= 0 ? 0 : 100) + ORDER.indexOf(l.source);
  const rows = [...lines].sort((a, b) => rank(a) - rank(b)).map((l) => row(label(l), l.amount));
  const net = lines.reduce((sum, l) => sum + l.amount, 0);
  return { rows, net: { amount: moneyChange(net), className: net >= 0 ? "money-in" : "money-out" } };
}
