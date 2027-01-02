// The game's clock, apart from the screen (#263): it runs the station's ticks
// at the chosen speed and stops at the first tick that needs the player. It
// runs on a Web Worker (sim.worker.ts), so drawing never waits on the
// simulation, or on the page when there's no worker. Pure: no DOM and no
// timers, so it's tested directly.
//
// The page owns every command. It applies a command to the station it shows,
// then hands the result here with `adopt`: the clock carries on from it, and
// any ticks it had run past that station are dropped. So a command lands on
// the tick the player saw, as before, and the same commands from the same
// save always give the same station.
import { TICKS_PER_SECOND_AT_1X, type Station } from "../sim";
import { alarmBetween, speedAfter } from "./alarms";
import { demoOver } from "./demo";
import { runTicks } from "./frameBudget";
import { skipStop } from "./skip";

/** At most this much time is owed at once (a stalled thread doesn't race to catch up). */
const MAX_OWED_SECONDS = 0.25;
/** Marks an alarm stop, which isn't a skip's and has no words of its own. */
export const ALARM = "\u0000alarm";

/** What the clock ran: the station now, the ticks it ran, and why it stopped, if it did. */
export interface Ran {
  station: Station;
  /** Which station the page last handed over this one follows on from. */
  generation: number;
  ran: number;
  /** A skip ended here, and why, in words for a notice. */
  stopped: string | null;
  /**
   * The clock stopped and waits for the page to set the speed again: a skip
   * ended, or something went wrong that changes the speed (#164).
   */
  held: boolean;
}

export interface SimCore {
  station(): Station;
  generation(): number;
  /** Carry on from this station (the page applied a command, or loaded one), dropping any ticks run past it. `unplayed`: it's only being measured, so it runs even where the demo is over. */
  adopt(station: Station, generation: number, unplayed?: boolean): void;
  /** Speed in multiples of 1× (0 is paused), and whether a skip is under way. Releases a hold. */
  setSpeed(speed: number, skipping: boolean): void;
  /** Runs the ticks owed after `elapsedMs`, until `budgetMs` of `now` is spent. Null if none ran. */
  run(elapsedMs: number, budgetMs: number, now?: () => number): Ran | null;
}

/**
 * Whether the clock stops between these two moments, a tick apart: while
 * skipping, at the skip's stop (alarms among them); otherwise when something
 * went wrong at a speed it changes (#164), to wait for the page to slow or
 * pause. A skip's stop is in words; an alarm's is `ALARM`. Null to carry on.
 */
export function clockStop(before: Station, after: Station, speed: number, skipping: boolean): string | null {
  if (skipping) return skipStop(before, after);
  return speedAfter(alarmBetween(before, after), speed) !== speed ? ALARM : null;
}

/** `over`: whether there's nothing more of a station to play, so its clock stops and never starts again (the demo, #414). */
export function simCore(start: Station, over: (station: Station) => boolean = demoOver): SimCore {
  let station = start;
  let generation = 0;
  let speed = 0;
  let skipping = false;
  let held = false;
  let owed = 0;
  let measured = false;
  const ended = (s: Station): boolean => !measured && over(s);

  const stopAt = (before: Station, after: Station): string | null => clockStop(before, after, speed, skipping) ?? (ended(after) ? ALARM : null);

  return {
    station: () => station,
    generation: () => generation,
    adopt(next, gen, unplayed = false) {
      measured = unplayed;
      station = next;
      generation = gen;
      owed = 0;
    },
    setSpeed(next, skip) {
      if (next !== speed || skip !== skipping) owed = 0;
      speed = next;
      skipping = skip;
      held = false;
    },
    run(elapsedMs, budgetMs, now) {
      if (held || speed <= 0 || ended(station)) {
        owed = 0;
        return null;
      }
      const rate = TICKS_PER_SECOND_AT_1X * speed;
      owed = Math.min(owed + (elapsedMs / 1000) * rate, Math.max(1, rate * MAX_OWED_SECONDS));
      const wanted = Math.floor(owed);
      if (wanted < 1) return null;
      const result = runTicks(station, wanted, budgetMs, now, stopAt);
      station = result.station;
      owed -= result.ran;
      if (result.stopped !== null) {
        held = true;
        owed = 0;
      }
      return { station, generation, ran: result.ran, stopped: result.stopped === ALARM ? null : result.stopped, held: result.stopped !== null };
    },
  };
}
