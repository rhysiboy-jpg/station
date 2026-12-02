// The one rule for pausing for Decisions (#91). With the setting on, the game
// pauses while any Decision is waiting that the player hasn't put off; once
// none is, play resumes at the speed it paused from. Later (pop-ups) and ✕
// (notices) put a Decision off; opening it again brings it back. Pop-ups,
// notices and windows only report those; none of them pauses the game itself.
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
  /**
   * Each frame: given what's waiting, the current speed and the setting, the
   * speed to switch to, or null to leave it.
   */
  update(waiting: Decision[], speed: number, enabled: boolean): number | null;
  /** The Decisions waiting that the player hasn't put off. */
  facing(waiting: Decision[]): Decision[];
  /** A different station is loaded: forget what was put off and paused. */
  reset(): void;
}

export function pauseForDecisions(): PauseForDecisions {
  let putOff = new Set<string>();
  /** The speed it paused from, while paused for a Decision. */
  let pausedFrom: number | null = null;

  return {
    putOff: (d) => void putOff.add(key(d)),
    bringBack: (d) => void putOff.delete(key(d)),
    playerChose(speed, waiting) {
      if (speed === 0) return;
      pausedFrom = null;
      for (const d of waiting) putOff.add(key(d));
    },
    update(waiting, speed, enabled) {
      // Forget Decisions that have been answered.
      const now = new Set(waiting.map(key));
      putOff = new Set([...putOff].filter((k) => now.has(k)));
      const facing = enabled && waiting.some((d) => !putOff.has(key(d)));
      if (facing && pausedFrom === null && speed > 0) {
        pausedFrom = speed;
        return 0;
      }
      if (!facing && pausedFrom !== null) {
        const was = pausedFrom;
        pausedFrom = null;
        return speed === 0 ? was : null;
      }
      return null;
    },
    facing: (waiting) => waiting.filter((d) => !putOff.has(key(d))),
    reset() {
      putOff = new Set();
      pausedFrom = null;
    },
  };
}
