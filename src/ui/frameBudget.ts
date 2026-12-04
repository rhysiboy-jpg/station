// Running ticks within a frame's time budget (#188): on a big station at
// speed, the ticks a frame asks for can take far longer than a frame. Ticks
// stop once the budget is spent, and the frame loop carries the rest over,
// so the game runs slower than the chosen speed but stays smooth. Each tick
// is the same whichever frame runs it, so the station is too.
import { advance, type Station } from "../sim";

/** About half a 60 Hz frame, leaving the rest for drawing. */
export const FRAME_BUDGET_MS = 8;

/** Runs up to `wanted` ticks, one at a time, until `budget` ms have passed on `now`'s clock. Always at least one, if any are wanted. */
export function runTicks(station: Station, wanted: number, budget = FRAME_BUDGET_MS, now: () => number = () => performance.now()): { station: Station; ran: number } {
  const start = now();
  let current = station;
  let ran = 0;
  while (ran < wanted && (ran === 0 || now() - start < budget)) {
    current = advance(current, 1);
    ran++;
  }
  return { station: current, ran };
}
