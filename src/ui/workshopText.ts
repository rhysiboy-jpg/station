// A Workshop in words (#239), for the inspector.
import type { WorkshopReading } from "../sim";

/** What it's making and its ore, or why it has stopped. */
export function workshopLines(r: WorkshopReading): { state: string; ore: string } {
  const orbits = Math.floor(r.oreOrbits * 10) / 10;
  const ore = r.ore > 0 ? `${Math.floor(r.ore)} kg in the hold, about ${orbits} orbit${orbits === 1 ? "" : "s"} of work` : "None in the hold";
  return { state: r.making ? `Making spare parts: ${r.sparesPerOrbit} kg an orbit` : `Stopped: ${r.why}`, ore };
}
