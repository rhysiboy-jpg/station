// Hosting (#147): a Host contract's visitors or payload. Its sponsor launches a Visiting
// payload, or Visitors in their own spacecraft, free at the first launch window
// after it's accepted. They wait in the dock queue for a port the player
// picks, stay their stay, and leave when the contract ends, freeing the port.
// Judging them is the contracts module's; this one moves them. Campaign only.
import { LAUNCH_TRANSIT_ORBITS, type Contract } from "./content";
import type { ContractRun } from "./contracts";
import type { Arrival } from "./docking";
import { strikeHolds } from "./eras";
import { launchWindowOrbits, launchWindowsAfter } from "./launches";
import { grounded, standDownEnd } from "./standDown";
import type { PlacedModule, Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** A Host contract's visitors or payload on their way, waiting, or aboard. */
export interface HostRun {
  /** The tick the sponsor's launch reaches the station. */
  arrives: number;
  /** They've reached the station and joined the dock queue. */
  arrived?: true;
  /** Ticks they've been docked, of their stay. */
  stayed: number;
  /** What last held the sponsor's launch back to a later window (#314). */
  heldBy?: LaunchHold;
}

/** What keeps a sponsor's launch on the ground, as it does the player's own (#314). */
export const LAUNCH_HOLDS = ["stand-down", "manoeuvre", "supply-strike"] as const;
export type LaunchHold = (typeof LAUNCH_HOLDS)[number];

/** Why a launch of this kind can't fly in this window, as far as is known now; null if it can. */
function holdOn(station: Station, kind: "payload" | "visitors", window: number): LaunchHold | null {
  const c = station.campaign;
  if (!c) return null;
  if (c.standDown && grounded(station) && window < standDownEnd(c.standDown)) return "stand-down";
  if (window < (c.manoeuvreUntil ?? -1)) return "manoeuvre";
  // A strike holds launches with nobody aboard: visitors still fly.
  return kind === "payload" && strikeHolds(c, window) ? "supply-strike" : null;
}

/** The first window from this one a sponsor's launch can use, and what last held it back, if anything did. */
function freeWindow(station: Station, kind: "payload" | "visitors", from: number): { at: number; heldBy?: LaunchHold } {
  let at = from;
  let heldBy: LaunchHold | undefined;
  for (let hold = holdOn(station, kind, at); hold; hold = holdOn(station, kind, at)) {
    heldBy = hold;
    at += launchWindowOrbits(station) * TICKS_PER_ORBIT;
  }
  return heldBy ? { at, heldBy } : { at };
}

/**
 * A Host contract whose sponsor's launch hasn't flown, put back to the first window it can use (#314). The
 * contract runs longer by the same wait, so its deadline moves too. The same run if nothing holds the launch.
 */
export function waitForLaunch(station: Station, run: ContractRun): ContractRun {
  const { host } = run;
  const terms = run.contract.host;
  if (!host || !terms || host.arrived) return run;
  const booked = host.arrives - LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;
  // Already lifted off: it still arrives.
  if (booked <= station.tick) return run;
  const { at, heldBy } = freeWindow(station, terms.kind, booked);
  if (!heldBy) return run;
  const wait = at - booked;
  return {
    ...run,
    contract: { ...run.contract, orbits: run.contract.orbits + wait / TICKS_PER_ORBIT },
    host: { ...host, arrives: host.arrives + wait, heldBy },
  };
}

/** If launches are held now, why, and how many orbits until an offer's visitors or payload would arrive (#314); null if they'd fly at the next window. */
export function offerHeld(station: Station, contract: Contract): { by: LaunchHold; arrivesInOrbits: number } | null {
  if (!contract.host) return null;
  const booked = hostArrival(station.tick, launchWindowOrbits(station));
  const window = freeWindow(station, contract.host.kind, booked - LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
  if (!window.heldBy) return null;
  return { by: window.heldBy, arrivesInOrbits: (window.at + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT - station.tick) / TICKS_PER_ORBIT };
}

/** Sponsors' launches caught on the ground move to a window they can use, with news (#314). */
export function holdSponsorLaunches(station: Station): { station: Station; news: string[] } {
  const c = station.campaign;
  if (!c) return { station, news: [] };
  const contracts = c.contracts.map((run) => waitForLaunch(station, run));
  const moved = contracts.filter((run, i) => run !== c.contracts[i]);
  if (moved.length === 0) return { station, news: [] };
  const news = moved.map((run) => `${run.contract.sponsor}'s launch for “${run.contract.title}” waits for a later window. The contract runs longer by the same wait.`);
  return { station: { ...station, campaign: { ...c, contracts } }, news };
}

/** When a Host contract accepted now brings its visitors or payload: the first launch window after, plus the transit. */
export const hostArrival = (tick: number, windowOrbits?: number): number => (launchWindowsAfter(tick, 1, windowOrbits)[0] ?? tick) + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT;

/**
 * Orbits a Host contract accepted here runs longer than its offer says (#245): the sponsor's launch waits for
 * the orbit type's rarer windows. None in low Earth orbit, on any difficulty.
 */
export const hostWaitOrbits = (station: Pick<Station, "difficulty" | "orbit">): number =>
  launchWindowOrbits(station) - launchWindowOrbits({ difficulty: station.difficulty, orbit: "LEO" });

/** A running contract's payload or visitors' spacecraft, docking or docked; undefined if it isn't at a port. */
export const hostedModule = (station: Station, runId: number): PlacedModule | undefined => station.modules.find((m) => m.hostFor === runId);

/** What a Host contract's visitors or payload arrive in. */
const vehicleOf = (k: Contract) => (k.host?.kind === "visitors" ? (k.host.tourism ? ("tourist-ship" as const) : ("crew-vehicle" as const)) : (k.host?.module ?? ("payload" as const)));

/** Visitors or a payload whose launch has reached the station join the dock queue, with news. */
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
 * Ended Host contracts' visitors and payloads go home: one still waiting in the dock queue
 * leaves it, and one at a port undocks this tick, freeing it (once any crew
 * who went aboard are out).
 */
export function sendHostedHome(station: Station, runIds: readonly number[]): Station {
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
