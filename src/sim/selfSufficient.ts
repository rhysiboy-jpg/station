// The self-sufficient run (#242, rule R25): chapter 6's last milestone. Once
// a Greenhouse has harvested, the Harvester has delivered and a Workshop is
// joined, it counts the orbits since; a launch carrying supplies sets it back
// to zero when it lifts off. Crew, modules and equipment alone leave it alone.
import { chapterOf } from "./chapters";
import type { Manifest } from "./launches";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";
import { isWorkshop } from "./workshop";

/** Whether a launch carries supplies: any food, water, spare parts or extinguishers. */
export const carriesSupplies = (m: Manifest): boolean => m.food > 0 || m.water > 0 || (m.spares ?? 0) > 0 || (m.extinguishers ?? 0) > 0;

/** The run this chapter asks for, if it asks for one. */
export function runMilestone(station: Station): { orbits: number } | undefined {
  const c = station.campaign;
  const m = c && chapterOf(c.chapter)?.milestones.find((x) => x.kind === "selfSufficient");
  return m && m.kind === "selfSufficient" ? { orbits: m.orbits } : undefined;
}

/** What the run waits for before it counts, in words; empty once it counts. */
export function runWaitsFor(station: Station): string[] {
  const c = station.campaign;
  if (!c) return [];
  return [
    ...((c.harvests ?? 0) > 0 ? [] : ["a first harvest"]),
    ...((c.harvester?.delivered ?? 0) > 0 ? [] : ["a first Harvester delivery"]),
    ...(station.modules.some((m) => isWorkshop(m) && !m.attachment) ? [] : ["a Workshop"]),
  ];
}

/** Orbits counted so far, or undefined before it starts. */
export function runOrbits(station: Station): number | undefined {
  const since = station.campaign?.runSince;
  return since === undefined ? undefined : (station.tick - since) / TICKS_PER_ORBIT;
}

/** Whether booking this launch would set a counting run back to zero (#242): the planner warns first. */
export function resetsRun(station: Station, manifest: Manifest): boolean {
  return runMilestone(station) !== undefined && carriesSupplies(manifest);
}

/** One tick of the run: it starts once everything is in place, and a supplies launch lifting off resets it. */
export function stepRun(station: Station): Station {
  const c = station.campaign;
  const m = runMilestone(station);
  if (!c || !m) return station;
  const news: string[] = [];
  let since = c.runSince;
  const lifting = c.launches.filter((l) => l.window === station.tick && carriesSupplies(l.manifest));
  if (since !== undefined && lifting.length > 0 && since < station.tick) {
    since = station.tick;
    news.push(`A launch with supplies lifted off: the self-sufficient run starts again from zero. ${m.orbits} orbits without supplies from Earth to go.`);
  }
  if (since === undefined && runWaitsFor(station).length === 0) {
    since = station.tick;
    news.push(`The self-sufficient run has begun: food from the Greenhouse, water and ore from the Harvester, parts from the Workshop. ${m.orbits} orbits without supplies from Earth to go; a launch with any food, water, spare parts or extinguishers starts it again.`);
  }
  if (since === c.runSince) return station;
  return {
    ...station,
    campaign: {
      ...c,
      ...(since === undefined ? {} : { runSince: since }),
      news: news.length > 0 ? [...c.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))] : c.news,
    },
  };
}
