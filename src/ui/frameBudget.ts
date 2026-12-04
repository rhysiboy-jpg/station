// Running ticks within a frame's time budget (#188): on a big station at
// speed, the ticks a frame asks for can take far longer than a frame. Ticks
// stop once the budget is spent, and the frame loop carries the rest over,
// so the game runs slower than the chosen speed but stays smooth. Each tick
// is the same whichever frame runs it, so the station is too.
import { advance, type Station } from "../sim";

/** About half a 60 Hz frame, leaving the rest for drawing. */
export const FRAME_BUDGET_MS = 8;

/**
 * Runs up to `wanted` ticks, one at a time, until `budget` ms have passed on
 * `now`'s clock. Always at least one, if any are wanted. With `stop`, it also
 * stops after the first tick `stop` gives a reason for (Skip to next, #205),
 * and returns that reason.
 */
export function runTicks(
  station: Station,
  wanted: number,
  budget = FRAME_BUDGET_MS,
  now: () => number = () => performance.now(),
  stop?: (before: Station, after: Station) => string | null,
): { station: Station; ran: number; stopped: string | null } {
  const start = now();
  let current = station;
  let ran = 0;
  while (ran < wanted && (ran === 0 || now() - start < budget)) {
    const before = current;
    current = advance(current, 1);
    ran++;
    const why = stop?.(before, current) ?? null;
    if (why) return { station: current, ran, stopped: why };
  }
  return { station: current, ran, stopped: null };
}
