// Progress on the Contracts and Launches buttons (#121): each fills like a
// progress bar for whatever finishes soonest (the running contract closest to
// its end, the next launch to arrive), and hovering it lists them all. The
// Contracts button alerts while any running contract is failing, so a failure
// elsewhere isn't hidden behind the one that's filling. Pure: no DOM, tested directly.
import { LAUNCH_VEHICLES, TICKS_PER_ORBIT, type CampaignReport } from "../sim";

export interface ProgressItem {
  title: string;
  /** How far along, 0 to 1. */
  share: number;
  detail: string;
  /** A contract's hold lights, in order. */
  lights?: ("good" | "bad")[];
}

export interface ButtonProgress {
  /** The soonest one's progress, 0 to 1; null with nothing running or on its way. */
  fill: number | null;
  alert: boolean;
  /** Soonest first. */
  list: ProgressItem[];
}

const EMPTY: ButtonProgress = { fill: null, alert: false, list: [] };

export function contractsProgress(contracts: CampaignReport["contracts"]): ButtonProgress {
  if (contracts.length === 0) return EMPTY;
  // A Retainer past its minimum term (#149) runs on with no end: it goes last, and fills nothing (#225).
  const free = (k: (typeof contracts)[number]) => k.retainer?.free === true;
  const soonest = [...contracts].sort((a, b) => Number(free(a)) - Number(free(b)) || a.orbitsLeft - b.orbitsLeft);
  const list = soonest.map(
    (k): ProgressItem => ({
      title: k.contract.title,
      share: k.elapsed,
      detail: free(k) ? "free to end" : `${k.orbitsLeft.toFixed(1)} orbits left`,
      lights: k.holds.map((h) => (h.met ? "good" : "bad")),
    }),
  );
  const filling = soonest.find((k) => !free(k));
  return { fill: filling?.elapsed ?? null, alert: contracts.some((k) => k.holds.some((h) => !h.met)), list };
}

export function launchesProgress(launches: CampaignReport["launches"]): ButtonProgress {
  if (launches.length === 0) return EMPTY;
  const soonest = [...launches].sort((a, b) => a.arrives - b.arrives);
  const list = soonest.map(
    (l): ProgressItem => ({
      title: LAUNCH_VEHICLES[l.vehicle].name,
      share: l.progress,
      detail: `arrives orbit ${Math.floor(l.arrives / TICKS_PER_ORBIT) + 1}`,
    }),
  );
  return { fill: soonest[0]?.progress ?? null, alert: false, list };
}
