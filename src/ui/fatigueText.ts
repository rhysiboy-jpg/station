// Fatigue in words (#236): a crew member's line in the inspector and in the
// crew rotation pop-up.
import { EXERCISE, type CrewFatigue } from "../sim";

/** "Engineer · 42 orbits aboard · fatigued": role once roles run, orbits that count towards Fatigue. */
export function crewLine(p: CrewFatigue): string {
  const who = p.role ? p.role.charAt(0).toUpperCase() + p.role.slice(1) : "Crew member";
  const orbits = Math.floor(p.orbits);
  return `${who} · ${orbits} orbit${orbits === 1 ? "" : "s"} aboard${p.fatigued ? " · fatigued" : ""}`;
}

/** The Exercise kits in the inspector (#254): whether there are enough for everyone, and so the rate Fatigue comes at. Null with none. */
export function exerciseLine(e: { kits: number; keepsFit: number; crew: number }): string | null {
  if (e.kits === 0) return null;
  const kits = `${e.kits} exercise kit${e.kits === 1 ? "" : "s"}`;
  if (e.keepsFit >= e.crew) return `Fatigue comes at ${EXERCISE.fatigueRate}×: ${kits} keep${e.kits === 1 ? "s" : ""} all ${e.crew} crew fit.`;
  return `${kits} keep${e.kits === 1 ? "s" : ""} ${e.keepsFit} of ${e.crew} crew fit: Fatigue comes at the full rate until there are enough for everyone.`;
}
