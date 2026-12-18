// Fatigue (#236, rule R19), from chapter 6: each crew member counts the orbits
// they have been aboard, from chapter 6's opening or from when they arrived,
// whichever is later. Past a threshold (by difficulty) they are fatigued, and
// a job they work on takes longer. A crew rotation sends them home; the crew
// who replace them start fresh. Never in the sandbox or before chapter 6.
import { FATIGUE, ORBITS } from "./content";
import type { CrewMember } from "./crewRecords";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** Whether Fatigue counts: from chapter 6's opening. */
export const fatigueRuns = (station: Station): boolean => station.campaign?.fatigueSince !== undefined;

/** Orbits that count towards a crew member's Fatigue: none before it runs. */
export function fatigueOrbits(station: Station, p: CrewMember): number {
  const since = station.campaign?.fatigueSince;
  if (since === undefined) return 0;
  return Math.max(0, station.tick - Math.max(p.arrived, since)) / TICKS_PER_ORBIT;
}

/** The orbits aboard at which crew are fatigued, on this station's difficulty and orbit type (#245). */
export const fatigueThreshold = (station: Station): number => Math.round(FATIGUE.orbits[station.difficulty] / ORBITS[station.orbit].fatigue);

export const isFatigued = (station: Station, p: CrewMember): boolean => fatigueRuns(station) && fatigueOrbits(station, p) >= fatigueThreshold(station);

/** One tick of Fatigue: the first time anyone is fatigued, the news explains it, once. */
export function stepFatigue(station: Station): Station {
  const c = station.campaign;
  if (!c || c.fatigueSince === undefined || c.fatigueNoticed) return station;
  const tired = c.members.filter((p) => isFatigued(station, p));
  if (tired.length === 0) return station;
  const who = tired.length === 1 ? "One of your crew is" : `${tired.length} of your crew are`;
  const text = `${who} fatigued after ${fatigueThreshold(station)} orbits aboard: their jobs take ${FATIGUE.jobSlowdown} times as long. Send them home in a crew rotation; their replacements start fresh.`;
  return { ...station, campaign: { ...c, fatigueNoticed: true, news: [...c.news, { tick: station.tick, text, change: 0 }] } };
}

/** A crew member as the inspector and the rotation pop-up show them (#236). */
export interface CrewFatigue {
  id: number;
  role?: CrewMember["role"];
  moduleId: number;
  /** Orbits that count towards their Fatigue. */
  orbits: number;
  fatigued: boolean;
}

const fatigueOf = (station: Station, p: CrewMember): CrewFatigue => ({
  id: p.id,
  ...(p.role ? { role: p.role } : {}),
  moduleId: p.moduleId,
  orbits: fatigueOrbits(station, p),
  fatigued: isFatigued(station, p),
});

/** The crew in a module, longest aboard first: none unless Fatigue runs. */
export function crewFatigueIn(station: Station, moduleId: number): CrewFatigue[] {
  if (!fatigueRuns(station)) return [];
  return (station.campaign?.members ?? [])
    .filter((p) => p.moduleId === moduleId)
    .map((p) => fatigueOf(station, p))
    .sort((a, b) => b.orbits - a.orbits || a.id - b.id);
}

/**
 * The old crew a rotation could send home, most fatigued first (#236): everyone
 * aboard but the new crew in its capsule. None unless Fatigue runs.
 */
export function goingHomeChoices(station: Station, decisionId: number): CrewFatigue[] {
  const decision = station.campaign?.decisions.find((d) => d.id === decisionId);
  if (!fatigueRuns(station) || !decision?.rotation) return [];
  return (station.campaign?.members ?? [])
    .filter((p) => p.moduleId !== decision.capsuleId)
    .map((p) => fatigueOf(station, p))
    .sort((a, b) => b.orbits - a.orbits || a.id - b.id);
}
