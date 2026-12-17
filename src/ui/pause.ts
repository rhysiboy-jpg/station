// The one rule for pausing for Decisions (#91). With the setting on, the game
// pauses while any Decision is waiting that the player hasn't put off; once
// none is, play resumes at the speed it paused from. Later (pop-ups) and ✕
// (notices) put a Decision off; opening it again brings it back. This says
// whether a Decision faces the player; the clock (clock.ts, #224) does the
// pausing and resuming, as it does for every pop-up.
// Pure: no DOM, so it's tested directly.
import type { Decision } from "../sim";

const key = (d: Decision) => `${d.kind}:${d.id}`;

export interface PauseForDecisions {
  /** The player put this Decision off: play may carry on while it waits. */
  putOff(decision: Decision): void;
  /** This Decision is in front of the player again (its pop-up reopened). */
  bringBack(decision: Decision): void;
  /** The player chose a speed by hand. Playing on puts off everything waiting now. */
  playerChose(speed: number, waiting: Decision[]): void;
  /** Each frame: whether, with the setting, a Decision waiting faces the player, so the clock holds. */
  update(waiting: Decision[], enabled: boolean): boolean;
  /** The Decisions waiting that the player hasn't put off. */
  facing(waiting: Decision[]): Decision[];
  /** A different station is loaded: forget what was put off. */
  reset(): void;
}

export function pauseForDecisions(): PauseForDecisions {
  let putOff = new Set<string>();

  return {
    putOff: (d) => void putOff.add(key(d)),
    bringBack: (d) => void putOff.delete(key(d)),
    playerChose(speed, waiting) {
      if (speed === 0) return;
      for (const d of waiting) putOff.add(key(d));
    },
    update(waiting, enabled) {
      // Forget Decisions that have been answered.
      const now = new Set(waiting.map(key));
      putOff = new Set([...putOff].filter((k) => now.has(k)));
      return enabled && waiting.some((d) => !putOff.has(key(d)));
    },
    facing: (waiting) => waiting.filter((d) => !putOff.has(key(d))),
    reset() {
      putOff = new Set();
    },
  };
}
