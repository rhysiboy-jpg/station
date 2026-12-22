// Hosting (#147): a Host contract's guests. Its sponsor launches a Visiting
// payload, or Visitors in their own capsule, free at the first launch window
// after it's accepted. They wait in the dock queue for a port the player
// picks, stay their stay, and leave when the contract ends, freeing the port.
// Judging them is the contracts module's; this one moves them. Campaign only.
import { LAUNCH_TRANSIT_ORBITS, type Contract } from "./content";
import type { Arrival } from "./docking";
import { launchWindowOrbits, launchWindowsAfter } from "./launches";
import type { PlacedModule, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** A Host contract's guests on their way, waiting, or aboard. */
export interface HostRun {
  /** The tick the sponsor's launch reaches the station. */
  arrives: number;
  /** They've reached the station and joined the dock queue. */
  arrived?: true;
  /** Ticks they've been docked, of their stay. */
  stayed: number;
}

/** When a Host contract accepted now brings its guests: the first launch window after, plus the transit. */
export const hostArrival = (tick: number, windowOrbits?: number): number => (launchWindowsAfter(tick, 1, windowOrbits)[0] ?? tick) + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;

/**
 * Orbits a Host contract accepted here runs longer than its offer says (#245): the sponsor's launch waits for
 * the orbit type's rarer windows. None in low Earth orbit, on any difficulty.
 */
export const hostWaitOrbits = (station: Pick<Station, "difficulty" | "orbit">): number =>
  launchWindowOrbits(station) - launchWindowOrbits({ difficulty: station.difficulty, orbit: "LEO" });

/** A running contract's payload or visitors' capsule, docking or docked; undefined if it isn't at a port. */
export const hostedModule = (station: Station, runId: number): PlacedModule | undefined => station.modules.find((m) => m.hostFor === runId);

/** What a Host contract's guests arrive in. */
const vehicleOf = (k: Contract) => (k.host?.kind === "visitors" ? (k.host.tourism ? ("tourist-ship" as const) : ("crew-vehicle" as const)) : (k.host?.module ?? ("payload" as const)));

/** Guests whose launch has reached the station join the dock queue, with news. */
export function sponsorArrivals(station: Station): { station: Station; news: string[] } {
  const c = station.campaign;
  if (!c) return { station, news: [] };
  const due = c.contracts.filter((r) => r.contract.host && r.host && !r.host.arrived && r.host.arrives <= station.tick);
  if (due.length === 0) return { station, news: [] };
  let nextArrivalId = c.nextArrivalId;
  const arrivals: Arrival[] = [];
  const news: string[] = [];
  for (const run of due) {
    const host = run.contract.host;
    const visitors = host?.kind === "visitors" ? host.visitors : 0;
    arrivals.push({ id: nextArrivalId, module: vehicleOf(run.contract), hostFor: run.id, ...(visitors ? { visitors } : {}) });
    nextArrivalId += 1;
    news.push(
      visitors
        ? `${run.contract.sponsor}'s ${visitors === 1 ? "visitor has" : `${visitors} visitors have`} arrived for “${run.contract.title}”. Choose a docking port for their spacecraft.`
        : `${run.contract.sponsor}'s payload has arrived for “${run.contract.title}”. Choose a docking port for it.`,
    );
  }
  const ids = new Set(due.map((r) => r.id));
  return {
    station: {
      ...station,
      campaign: {
        ...c,
        arrivals: [...c.arrivals, ...arrivals],
        nextArrivalId,
        contracts: c.contracts.map((r) => (ids.has(r.id) && r.host ? { ...r, host: { ...r.host, arrived: true as const } } : r)),
      },
    },
    news,
  };
}

/**
 * Ended Host contracts' guests go home: one still waiting in the dock queue
 * leaves it, and one at a port undocks this tick, freeing it (once any crew
 * who went aboard are out).
 */
export function sendGuestsHome(station: Station, runIds: readonly number[]): Station {
  const c = station.campaign;
  if (!c || runIds.length === 0) return station;
  const ids = new Set(runIds);
  const leaving = station.modules.filter((m) => m.hostFor !== undefined && ids.has(m.hostFor)).map((m) => m.id);
  const gone = new Set(leaving);
  return {
    ...station,
    campaign: {
      ...c,
      arrivals: c.arrivals.filter((a) => a.hostFor === undefined || !ids.has(a.hostFor)),
      deliveries: [
        ...c.deliveries.filter((d) => !gone.has(d.moduleId)),
        ...leaving.map((moduleId) => ({ moduleId, cargo: { food: 0, water: 0, equipment: {} }, leavesAt: station.tick })),
      ],
    },
  };
}
