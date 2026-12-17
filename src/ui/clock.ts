// The one controller for speed, pause and Skip to next (#224). Every way the
// speed changes goes through it: the speed buttons and Space, a pop-up or
// briefing that must be answered (it holds the clock paused, and the earlier
// speed comes back once nothing holds it), a skip, and an alarm slowing it.
// Pure: no DOM, so it's tested directly.
import { SKIP_SPEED } from "./skip";

export interface Clock {
  speed(): number;
  /** Whether a skip is under way. */
  skipping(): boolean;
  /** Whether a pop-up or briefing that must be answered holds the clock. */
  held(): boolean;
  /** The player chose a speed by hand: a skip is over, and that speed stands even while a pop-up is open. */
  choose(speed: number): number;
  /** Space: pause, or resume the speed it was paused from. */
  togglePause(): number;
  /** A pop-up or briefing that must be answered is open: pause until it's closed. */
  hold(by: string): number;
  /** It's closed: once nothing holds the clock, the earlier speed comes back. */
  release(by: string): number;
  /** Skip to next: top speed, from this speed. */
  startSkip(): number;
  /** A skip ends: back at the speed it began from; null if none was under way. */
  endSkip(): number | null;
  /** Something went wrong (#164): only ever slowed, never unpaused. */
  alarm(speed: number): number;
  /** A different station is loaded: forget holds and any skip. */
  reset(): void;
}

export function clock(): Clock {
  let speed = 1;
  /** The speed to resume when Space unpauses. */
  let playing = 1;
  /** The speed a skip began from, while skipping. */
  let skipFrom: number | null = null;
  /** What holds the clock paused, and the speed to go back to once nothing does. */
  const holds = new Set<string>();
  let heldFrom: number | null = null;

  const set = (next: number) => {
    speed = next;
    if (next > 0 && skipFrom === null) playing = next;
    return speed;
  };
  /** The speed the player was playing at, before any skip. */
  const before = () => skipFrom ?? speed;

  return {
    speed: () => speed,
    skipping: () => skipFrom !== null,
    held: () => holds.size > 0,
    choose(next) {
      if (next === 0 && before() > 0) playing = before();
      skipFrom = null;
      heldFrom = null;
      return set(next);
    },
    togglePause() {
      return this.choose(speed === 0 ? playing : 0);
    },
    hold(by) {
      if (holds.has(by)) return speed;
      holds.add(by);
      if (heldFrom === null) {
        heldFrom = before();
        if (heldFrom > 0) playing = heldFrom;
      }
      skipFrom = null;
      return set(0);
    },
    release(by) {
      if (!holds.delete(by) || holds.size > 0 || heldFrom === null) return speed;
      const was = heldFrom;
      heldFrom = null;
      return speed === 0 ? set(was) : speed;
    },
    startSkip() {
      skipFrom ??= speed;
      speed = SKIP_SPEED;
      return speed;
    },
    endSkip() {
      if (skipFrom === null) return null;
      const was = skipFrom;
      skipFrom = null;
      return set(was);
    },
    alarm(next) {
      if (next >= speed) return speed;
      if (next === 0 && speed > 0) playing = before();
      return set(next);
    },
    reset() {
      holds.clear();
      heldFrom = null;
      skipFrom = null;
    },
  };
}
