// The speed buttons, Space, Skip to next, and the pop-ups that hold the clock (#229, out of main.ts). It ties
// the clock (#224) and pausing for Decisions (#91) to the station each frame; the clock itself is pure.
import { orbitOf, waitingDecisions, type Station } from "../sim";
import { alarmBetween, speedAfter } from "./alarms";
import { clock } from "./clock";
import { pauseForDecisions } from "./pause";
import { cantSkip } from "./skip";

const PAUSE_KEY = "orbitwright.pauseDecisions";
/** Whether Decisions pause the clock: the setting, on unless turned off. */
export const pauseSettingOn = (): boolean => {
  try {
    return localStorage.getItem(PAUSE_KEY) !== "off";
  } catch {
    return true;
  }
};

/** Turns the setting on or off. */
export function setPauseSetting(on: boolean): void {
  try {
    localStorage.setItem(PAUSE_KEY, on ? "on" : "off");
  } catch {
    // Storage blocked: the setting lasts for this visit only.
  }
}

export interface TimeControls {
  /** Pausing for Decisions: one rule, fed by what's waiting each frame (#91). */
  readonly decisions: ReturnType<typeof pauseForDecisions>;
  speed(): number;
  skipping(): boolean;
  /** Whether a pop-up or briefing named `by` (or any, with none named) waits for an answer. */
  waiting(by?: string): boolean;
  /** The player chose a speed by hand. Playing on while Decisions wait puts them off; a skip is over. */
  setSpeed(next: number): void;
  /** Space: pause, or resume the speed it was paused from (#224). */
  togglePause(): void;
  /** Skip to next (#205): top speed until something needs the player. Pressed again while skipping, it stops. */
  skipToNext(): void;
  /** Ends a skip, back at the speed it started from, saying why it stopped. */
  endSkip(why: string | null): void;
  /** A pop-up or briefing that must be answered opened: Skip to next waits for it, and it pauses the clock if `pauses`. */
  popupOpened(by: string, pauses?: boolean): void;
  /** It closed: once nothing holds the clock, the earlier speed comes back. */
  popupClosed(by: string): void;
  /** After ticks ran: something that went wrong at speed (#164) drops to 1×, never unpausing. */
  ticked(before: Station, after: Station): void;
  /** Each frame: pause while a Decision waits that the player hasn't put off; resume once none does. */
  frame(station: Station): void;
  /** A different station is loaded: forget holds, skips and what was put off. */
  reset(): void;
}

/** `station` reads the station now; `say` reports; `changed` asks for a redraw. */
export function bindTimeControls(station: () => Station, say: (text: string, bad?: boolean) => void, changed: () => void): TimeControls {
  const time = clock();
  const decisions = pauseForDecisions();
  /** Pop-ups and briefings open that must be answered: Skip to next waits for them (#224). */
  const waitingOn = new Set<string>();

  /** The speed buttons show the clock's speed; Skip to next shows while skipping. */
  const showSpeed = (): void => {
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
      button.setAttribute("aria-pressed", String(!time.skipping() && Number(button.dataset.speed) === time.speed()));
    }
    document.getElementById("skip-next")?.setAttribute("aria-pressed", String(time.skipping()));
    changed();
  };

  const controls: TimeControls = {
    decisions,
    speed: () => time.speed(),
    skipping: () => time.skipping(),
    waiting: (by) => (by === undefined ? waitingOn.size > 0 : waitingOn.has(by)),
    setSpeed(next) {
      decisions.playerChose(next, waitingDecisions(station()));
      time.choose(next);
      showSpeed();
    },
    togglePause() {
      const next = time.togglePause();
      decisions.playerChose(next, waitingDecisions(station()));
      showSpeed();
    },
    skipToNext() {
      if (time.skipping()) return controls.endSkip(null);
      const s = station();
      const why = cantSkip(s, decisions.facing(waitingDecisions(s)).length, waitingOn.size > 0);
      if (why) return say(`Can't skip ahead: ${why}`, true);
      time.startSkip();
      showSpeed();
    },
    endSkip(why) {
      if (time.endSkip() === null) return;
      showSpeed();
      if (why) say(`Skipped to orbit ${orbitOf(station()).orbit}: ${why}.`);
    },
    popupOpened(by, pauses = true) {
      waitingOn.add(by);
      if (pauses) time.hold(by);
      showSpeed();
    },
    popupClosed(by) {
      if (!waitingOn.delete(by)) return;
      time.release(by);
      showSpeed();
    },
    ticked(before, after) {
      const speed = time.speed();
      if (time.alarm(speedAfter(alarmBetween(before, after), speed)) !== speed) showSpeed();
    },
    frame(s) {
      const speed = time.speed();
      if (decisions.update(waitingDecisions(s), pauseSettingOn())) time.hold("decisions");
      else time.release("decisions");
      if (time.speed() !== speed) showSpeed();
    },
    reset() {
      decisions.reset();
      time.reset();
      waitingOn.clear();
    },
  };
  return controls;
}
