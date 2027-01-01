// The moment Earth is shown at, so it glides behind the station (#401). The game's clock ticks ten times a second at
// 1×, and Earth drawn only then moves in jumps of many pixels.
import { TICKS_PER_SECOND_AT_1X } from "../sim";

/** Further than this many ticks from the game's moment, Earth goes straight there: a game loaded, undone or skipping. */
const FAR = 3;
/** How much of what it's out by is made up in a second, gently, so ticks that come early or late don't show. */
const CATCH_UP = 4;
/** How far past the next tick it may run while that's late, in seconds of play. Further, and a game slower than its speed would pull it back. */
const AHEAD = 0.05;

export interface EarthClock {
  /** The moment to show, in ticks. `tick` is the game's, and `since` how much of the next has gone by (0 to 1). */
  at(tick: number, since: number, speed: number, now: number): number;
}

export function createEarthClock(): EarthClock {
  let shown: number | null = null;
  let last = 0;
  return {
    at(tick, since, speed, now) {
      const passed = Math.min(0.25, Math.max(0, now - last) / 1000);
      last = now;
      // While paused it stays where it stopped, and doesn't slip back to the tick.
      if (shown !== null && speed === 0) return Math.abs(tick - shown) > FAR ? (shown = tick) : shown;
      const moment = tick + since;
      const rate = TICKS_PER_SECOND_AT_1X * speed;
      const next = shown === null ? moment : Math.min(shown + passed * rate, tick + 1 + AHEAD * rate);
      const out = moment - next;
      shown = shown === null || Math.abs(out) > Math.max(FAR, speed) ? moment : Math.max(shown, next + out * Math.min(1, passed * CATCH_UP));
      return shown;
    },
  };
}
