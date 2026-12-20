// Scrubbed launches (#234, rule R18): from chapter 2 a launch can be held on
// the ground at its window by weather or a technical fault. It flies at the
// next window with everything it carried; nothing is lost and contract
// deadlines stand. Each launch's roll comes from the campaign's seed and its own
// number, on a generator of the scrubs' own, so nothing else seeded shifts.
// A weather scrub names the launch site, and a storm is seen over it (#286).
import { LAUNCH_SITES, LAUNCH_VEHICLES, SCRUBS, type LaunchSite, type ScrubReason } from "./content";
import { escalating } from "./escalation";
import { launchWindowOrbits, type LaunchOrder } from "./launches";
import { nextRandom } from "./random";
import { grounded } from "./standDown";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";


/** Whether launches can be scrubbed now: from the chapter they start in, on a difficulty that has them. */
export function scrubsPossible(station: Station): boolean {
  const c = station.campaign;
  return !!c && c.chapter >= SCRUBS.fromChapter && SCRUBS.odds[station.difficulty] > 0;
}

/** This launch's roll, from the seed and its number: whether it scrubs, and the reason it would give. */
export function scrubRoll(seed: number, launchId: number): { value: number; reason: ScrubReason } {
  const a = nextRandom((seed ^ 0x2f1c9e43 ^ Math.imul(launchId + 1, 0x9e3779b1)) >>> 0);
  const b = nextRandom(a.state);
  return { value: a.value, reason: SCRUBS.reasons[Math.floor(b.value * SCRUBS.reasons.length)] ?? SCRUBS.reasons[0]! };
}

/** A scrub's reason as the news says it: weather over the launch site, named. */
const reasonText = (reason: ScrubReason, site: LaunchSite) => reason.text.replace("{site}", site.name);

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
    held.set(l.id, { ...l, window: l.window + launchWindowOrbits(station) * TICKS_PER_ORBIT, scrubbed: true });
    news.push(
      `Launch scrubbed: the ${LAUNCH_VEHICLES[l.vehicle].name.toLowerCase()} stays on the ground for ${reasonText(reason, LAUNCH_SITES[l.vehicle])}. It flies at the next window, ${launchWindowOrbits(station)} orbits later, with everything aboard.`,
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

/** A storm over a launch site (#286), for the look alone: how built up it is, 0 to 1. */
export interface LaunchStorm {
  site: LaunchSite;
  strength: number;
}

/**
 * The storms over launch sites now (#286): one over the site of each launch
 * that will be, or was, held for weather. It builds from `SCRUBS.storm.buildsOrbits`
 * before the window (the roll is known ahead, from the seed and the launch's
 * number), stays while the launch is held, and fades over `lingersOrbits` after
 * it flies. A launch held for a fault, or flying on time, has clear skies.
 * Nothing in the rules reads it.
 */
export function launchStorms(station: Station): LaunchStorm[] {
  const c = station.campaign;
  if (!c) return [];
  const build = SCRUBS.storm.buildsOrbits * TICKS_PER_ORBIT;
  const linger = SCRUBS.storm.lingersOrbits * TICKS_PER_ORBIT;
  const t = station.tick;
  const storms: LaunchStorm[] = [];
  for (const l of c.launches) {
    const { value, reason } = scrubRoll(c.seed, l.id);
    if (!reason.weather) continue;
    let strength: number;
    if (l.scrubbed) {
      // Held: the storm stays until it flies, then clears.
      strength = t <= l.window ? 1 : 1 - (t - l.window) / linger;
    } else {
      // Not yet at its window: a storm builds if the roll will hold it.
      if (t >= l.window || !scrubsPossible(station) || value >= SCRUBS.odds[station.difficulty]) continue;
      strength = 1 - (l.window - t) / build;
    }
    if (strength > 0) storms.push({ site: LAUNCH_SITES[l.vehicle], strength: Math.min(1, strength) });
  }
  return storms;
}
