// Diminishing gains in Public interest (#203): a rise shrinks in a straight
// line from full size at `full` to `floor` of its size at the maximum (70 and
// half), so high interest is hard to reach. Losses never shrink. The
// Breakthrough's rise is news everyone hears, and doesn't go through here.
import { CAMPAIGN_ECONOMY } from "./content";

/** The share of a rise that lands at this level of interest: 1 up to `full`, falling to `floor` at the maximum. */
export function riseShare(interest: number): number {
  const { full, floor } = CAMPAIGN_ECONOMY.publicInterest.gains;
  const max = CAMPAIGN_ECONOMY.publicInterest.max;
  const t = Math.min(1, Math.max(0, (interest - full) / (max - full)));
  return 1 - (1 - floor) * t;
}

/**
 * Moves interest by `change`, a rise shrunk by how high interest already is:
 * the new level, the points it actually moved, and, when a rise shrank, the
 * points it would have moved.
 */
export function moveInterest(interest: number, change: number): { interest: number; moved: number; full?: number } {
  const { max } = CAMPAIGN_ECONOMY.publicInterest;
  const landed = change > 0 ? change * riseShare(interest) : change;
  const to = Math.min(max, Math.max(0, interest + landed));
  const moved = to - interest;
  const unshrunk = Math.min(max, Math.max(0, interest + change)) - interest;
  return { interest: to, moved, ...(change > 0 && unshrunk - moved > 1e-9 ? { full: unshrunk } : {}) };
}
