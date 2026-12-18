// The Harvester in words (#238), for the Launches window.
import type { HarvesterReading } from "../sim";

const orbits = (n: number) => {
  const r = Math.max(0.1, Math.round(n * 10) / 10);
  return `${r} orbit${r === 1 ? "" : "s"}`;
};

/** Its countdown, and a warning when a visit would find no free docking port. */
export function harvesterLine(r: HarvesterReading): { text: string; warn?: string } {
  if (r.waitingOrbits !== undefined) {
    return {
      text: `Waiting to dock: it leaves in ${orbits(r.waitingOrbits)} if it isn't docked`,
      ...(r.portsFree === 0 ? { warn: "No docking port is free: free one, or it leaves with its water and ore." } : {}),
    };
  }
  return {
    text: `Next visit in ${orbits(r.nextInOrbits)} · ${r.delivered} deliver${r.delivered === 1 ? "y" : "ies"} so far`,
    ...(r.portsFree === 0 ? { warn: "No docking port is free now: keep one free for its visit." } : {}),
  };
}
