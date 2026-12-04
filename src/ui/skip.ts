// Skip to next (#205): run the clock at top speed until something needs the
// player, then drop back to the speed they were at. It stops when a spacecraft
// arrives or finishes docking, an Offer arrives the station can take on, a
// Milestone is met, a Warning turns red, a Decision is waiting, a Contract
// ends, an Experiment finishes its lab work, or a challenge ends. Fires, leaks
// and damage stop it too, then change the speed as they always do (alarms.ts).
// Pure: no DOM, so it's tested directly.
import { MODULE_TYPES, runningLimit, waitingDecisions, type Station } from "../sim";
import { alarmBetween } from "./alarms";

/** Skipping asks for 100× (about 1.2 s an orbit); the frame's time budget slows it on a big station. */
export const SKIP_SPEED = 100;

const ids = <T>(list: readonly T[] | undefined, id: (x: T) => number | string) => new Set((list ?? []).map(id));
const added = <T>(before: readonly T[] | undefined, after: readonly T[] | undefined, id: (x: T) => number | string): T[] => {
  const had = ids(before, id);
  return (after ?? []).filter((x) => !had.has(id(x)));
};

/**
 * Why skipping stops between these two moments, a tick apart, in words for a
 * notice: the first thing that now needs the player. Null to carry on.
 */
export function skipStop(before: Station, after: Station): string | null {
  if (after.abandoned && !before.abandoned) return "The station was abandoned";
  const red = Object.keys(after.redTicks).find((id) => !(id in before.redTicks));
  if (red !== undefined) {
    const module = after.modules.find((m) => String(m.id) === red);
    return `A Warning turned red${module ? ` on the ${MODULE_TYPES[module.type].name}` : ""}`;
  }
  const alarm = alarmBetween(before, after);
  if (alarm) return alarm === "pause" ? "A fire broke out" : "Something was damaged or began to leak";
  if (before.challenge?.outcome === "running" && after.challenge?.outcome !== "running") return "The challenge ended";

  const b = before.campaign;
  const a = after.campaign;
  if (!b || !a) return null;
  if (a.chapter !== b.chapter || a.milestonesMet.length > b.milestonesMet.length) return "A Milestone was met";
  if (added(b.arrivals, a.arrivals, (x) => x.id).length > 0) return "A spacecraft arrived";
  if (added(waitingDecisions(before), waitingDecisions(after), (d) => `${d.kind}:${d.id}`).length > 0) return "A Decision is waiting";
  const docking = (s: Station) => s.modules.filter((m) => m.attachment?.stage === "docking");
  if (docking(before).some((m) => !docking(after).some((n) => n.id === m.id))) return "A spacecraft finished docking";
  if (added(a.contracts, b.contracts, (x) => x.id).length > 0) return "A Contract ended";
  const finished = (s: Station) => new Set((s.campaign?.contracts ?? []).filter((r) => r.experiment && r.experiment.downlinkedAtFinish !== null).map((r) => r.id));
  const wasFinished = finished(before);
  if ([...finished(after)].some((id) => !wasFinished.has(id))) return "An Experiment finished its lab work";
  if (a.board !== b.board && a.contracts.length < runningLimit(after) && added(b.board, a.board, (o) => o.offerId).some((o) => !o.teaser)) {
    return "A new Offer you can take on";
  }
  return null;
}

/** Why skipping can't start now: something already needs the player. Null if it can. */
export function cantSkip(station: Station, decisionsFacing: number): string | null {
  if (station.abandoned) return "The station is abandoned.";
  if (Object.keys(station.redTicks).length > 0) return "A module is red: deal with it first.";
  if (decisionsFacing > 0) return "A Decision is waiting.";
  return null;
}

export interface Skipping {
  /** Whether a skip is under way. */
  active(): boolean;
  /** Starts a skip from this speed: the speed to switch to. */
  start(from: number): number;
  /** Ends a skip: the speed it started from, to go back to, or null if none was under way. */
  stop(): number | null;
  /** The player or a pop-up chose a speed: the skip is over, and that speed stands. */
  cancel(): void;
}

export function skipping(): Skipping {
  let from: number | null = null;
  return {
    active: () => from !== null,
    start(speed) {
      from ??= speed;
      return SKIP_SPEED;
    },
    stop() {
      const was = from;
      from = null;
      return was;
    },
    cancel() {
      from = null;
    },
  };
}
