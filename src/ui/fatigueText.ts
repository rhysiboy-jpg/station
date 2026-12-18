// Fatigue in words (#236): a crew member's line in the inspector and in the
// crew rotation pop-up.
import type { CrewFatigue } from "../sim";

/** "Engineer · 42 orbits aboard · fatigued": role once roles run, orbits that count towards Fatigue. */
export function crewLine(p: CrewFatigue): string {
  const who = p.role ? p.role.charAt(0).toUpperCase() + p.role.slice(1) : "Crew member";
  const orbits = Math.floor(p.orbits);
  return `${who} · ${orbits} orbit${orbits === 1 ? "" : "s"} aboard${p.fatigued ? " · fatigued" : ""}`;
}
