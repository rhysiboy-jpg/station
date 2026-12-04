// The Launch stand-down (#168, rule R11): without warning, a launch fails at a
// seeded point into chapter 4 and every launch is grounded while it's
// investigated. A booked cargo launch of the player's is the one that fails:
// its cargo is lost and insurance pays back half its price. Other launches
// booked inside the stand-down are cancelled and refunded; launches already in
// flight still arrive; nothing can be ordered until launches return.
import { CAMPAIGN_ECONOMY, LAUNCH_VEHICLES, STAND_DOWN } from "./content";
import { moneyMoved } from "./money";
import { nextRandom } from "./random";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface StandDownState {
  /** The tick the launch fails and launches are grounded. */
  at: number;
  /** How long launches are grounded, in ticks. */
  length: number;
  /** Set once launches are grounded. */
  began?: boolean;
  /** Set once launches have returned. */
  through?: boolean;
}

/** A stand-down, seeded from the campaign's seed, some orbits after `tick`. */
export function newStandDown(seed: number, tick: number): StandDownState {
  const a = nextRandom((seed ^ 0x3c6ef372) >>> 0);
  const b = nextRandom(a.state);
  const { startOrbits: start, lengthOrbits: span } = STAND_DOWN;
  return {
    at: tick + Math.round((start.min + (start.max - start.min) * a.value) * TICKS_PER_ORBIT),
    length: Math.round((span.min + (span.max - span.min) * b.value) * TICKS_PER_ORBIT),
  };
}

export const standDownEnd = (s: StandDownState): number => s.at + s.length;

/** Whether launches are grounded now. */
export function grounded(station: Station): boolean {
  const s = station.campaign?.standDown;
  return s !== undefined && s.began === true && !s.through;
}

/** Launches grounded: the ticks until they return, for the countdown. Null when they aren't. */
export function standDownTicksLeft(station: Station): number | null {
  const s = station.campaign?.standDown;
  return s && grounded(station) ? Math.max(0, standDownEnd(s) - station.tick) : null;
}

/** One tick of the stand-down: the failure and grounding when due, and the return to flight. */
export function stepStandDown(station: Station): Station {
  let c = station.campaign;
  const s = c?.standDown;
  if (!c || !s || s.through) return station;
  const news: string[] = [];
  if (!s.began) {
    if (station.tick < s.at) return station;
    const until = standDownEnd(s);
    // The player's booked cargo launch, if any, is the one that fails: the soonest still on the ground.
    const booked = c.launches.filter((l) => station.tick < l.window);
    const failed = booked.filter((l) => !l.manifest.crew && !l.manifest.module).sort((x, y) => x.window - y.window || x.id - y.id)[0];
    const cancelled = booked.filter((l) => l !== failed && l.window < until);
    if (failed) {
      const back = failed.paid * STAND_DOWN.insurance;
      c = moneyMoved(c, { source: "launches", amount: back, title: `${LAUNCH_VEHICLES[failed.vehicle].name}, insurance` });
      news.push(`Launch failure! Your ${LAUNCH_VEHICLES[failed.vehicle].name} broke up on its way to orbit, and its cargo is lost. Insurance pays back half its price: $${back.toFixed(1)}M.`);
    } else {
      news.push("Launch failure! A launcher broke up on its way to orbit. No cargo of yours was aboard.");
    }
    for (const l of cancelled) {
      c = moneyMoved(c, { source: "launches", amount: l.paid, title: `${LAUNCH_VEHICLES[l.vehicle].name}, stood down` });
      c = { ...c, launchCredit: c.launchCredit + (l.credit ?? 0) };
    }
    if (cancelled.length > 0) news.push(`${cancelled.length === 1 ? "A launch" : `${cancelled.length} launches`} you'd booked inside the stand-down ${cancelled.length === 1 ? "is" : "are"} cancelled and refunded.`);
    news.push(`Mission control: every launch is grounded while the failure is investigated, for about ${STAND_DOWN.estimateOrbits} orbits. Launches already in flight will still arrive. Live on what's aboard.`);
    const gone = new Set([failed, ...cancelled].filter((l) => l !== undefined).map((l) => l.id));
    c = { ...c, launches: c.launches.filter((l) => !gone.has(l.id)), standDown: { ...s, began: true } };
  } else {
    if (station.tick < standDownEnd(s)) return station;
    news.push("Mission control: the investigation is done, and launches are cleared to fly again. Order what the station needs.");
    c = { ...c, standDown: { ...s, through: true } };
  }
  return { ...station, campaign: { ...c, news: [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept) } };
}
