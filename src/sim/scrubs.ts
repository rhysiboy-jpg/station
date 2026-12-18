// Scrubbed launches (#234, rule R18): from chapter 2 a launch can be held on
// the ground at its window by weather or a technical fault. It flies at the
// next window with everything it carried; nothing is lost and contract
// deadlines stand. Each launch's roll comes from the campaign's seed and its own
// number, on a generator of the scrubs' own, so nothing else seeded shifts.
import { LAUNCH_VEHICLES, LAUNCH_WINDOW_ORBITS, SCRUBS } from "./content";
import { escalating } from "./escalation";
import type { LaunchOrder } from "./launches";
import { nextRandom } from "./random";
import { grounded } from "./standDown";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

const WINDOW_TICKS = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;

/** Whether launches can be scrubbed now: from the chapter they start in, on a difficulty that has them. */
export function scrubsPossible(station: Station): boolean {
  const c = station.campaign;
  return !!c && c.chapter >= SCRUBS.fromChapter && SCRUBS.odds[station.difficulty] > 0;
}

/** This launch's roll, from the seed and its number: whether it scrubs, and the reason it would give. */
export function scrubRoll(seed: number, launchId: number): { value: number; reason: string } {
  const a = nextRandom((seed ^ 0x2f1c9e43 ^ Math.imul(launchId + 1, 0x9e3779b1)) >>> 0);
  const b = nextRandom(a.state);
  return { value: a.value, reason: SCRUBS.reasons[Math.floor(b.value * SCRUBS.reasons.length)] ?? "bad weather" };
}

/** One tick of scrubs: each launch reaching its window now may be held to the next one, with news. */
export function stepScrubs(station: Station): Station {
  const c = station.campaign;
  if (!c || !scrubsPossible(station) || grounded(station) || escalating(c)) return station;
  const due = c.launches.filter((l) => l.window === station.tick && !l.scrubbed);
  if (due.length === 0) return station;
  const odds = SCRUBS.odds[station.difficulty];
  const news: string[] = [];
  const held = new Map<number, LaunchOrder>();
  for (const l of due) {
    const { value, reason } = scrubRoll(c.seed, l.id);
    if (value >= odds) continue;
    held.set(l.id, { ...l, window: l.window + WINDOW_TICKS, scrubbed: true });
    news.push(
      `Launch scrubbed: the ${LAUNCH_VEHICLES[l.vehicle].name.toLowerCase()} stays on the ground for ${reason}. It flies at the next window, ${LAUNCH_WINDOW_ORBITS} orbits later, with everything aboard.`,
    );
  }
  if (held.size === 0) return station;
  return {
    ...station,
    campaign: {
      ...c,
      launches: c.launches.map((l) => held.get(l.id) ?? l),
      news: [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))],
    },
  };
}
