// Where the money comes from and goes (#122). Every change to the campaign's
// money goes through `moneyMoved`, which also notes it for the orbit's ledger
// entry, so the ledger's lines always add up to the change in money.
import type { CampaignState } from "./campaign";

export type MoneySource = "funding" | "payout" | "fee" | "crew" | "modules" | "launches" | "development" | "manoeuvres" | "reviews" | "grant";

/** One line of an orbit's money: $M in (positive) or out (negative), and where from. */
export interface MoneyLine {
  source: MoneySource;
  amount: number;
  /** What it was for: a contract, a launch vehicle, an unlock. */
  title?: string;
  /** Funding only: the base every orbit, the part from public interest, and the interest it came from. */
  base?: number;
  fromInterest?: number;
  interest?: number;
}

/** The campaign with money moved, and the move noted for this orbit's ledger entry. Nothing is noted for nothing. */
export function moneyMoved(c: CampaignState, line: MoneyLine): CampaignState {
  if (line.amount === 0) return c;
  return { ...c, money: c.money + line.amount, moneyThisOrbit: [...c.moneyThisOrbit, line] };
}
