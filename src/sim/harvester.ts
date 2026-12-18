// The Harvester (#238, rule R21): once developed, an uncrewed craft from a
// nearby body arrives every few orbits with water (as ice) and Ore. It waits
// like any spacecraft for the player to dock it at a free docking port; docked,
// its cargo goes to the hold and it leaves shortly after. Left waiting an orbit,
// it leaves with its cargo. It isn't a launch: never a supplies launch from Earth.
import { HARVESTER } from "./content";
import { freeDockingPorts } from "./docking";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

const EVERY = HARVESTER.everyOrbits * TICKS_PER_ORBIT;

/** One tick of the Harvester: its schedule starts once developed; it arrives, and gives up waiting. */
export function stepHarvester(station: Station): Station {
  const c = station.campaign;
  if (!c || !c.developed.includes("harvester")) return station;
  // From the moment it's developed.
  if (!c.harvester) return { ...station, campaign: { ...c, harvester: { nextAt: station.tick + EVERY, delivered: 0 } } };
  let next = c;
  const news: string[] = [];
  // Left waiting: it goes home with its cargo.
  const gone = next.arrivals.filter((a) => a.harvester && a.leavesAt !== undefined && a.leavesAt <= station.tick);
  if (gone.length > 0) {
    next = { ...next, arrivals: next.arrivals.filter((a) => !gone.includes(a)) };
    news.push("The Harvester gave up waiting for a free docking port and left with its water and ore. Keep a port free for its next visit.");
  }
  if (station.tick >= next.harvester!.nextAt) {
    next = {
      ...next,
      arrivals: [
        ...next.arrivals,
        { id: next.nextArrivalId, module: "cargo-ship", harvester: true, leavesAt: station.tick + HARVESTER.waitOrbits * TICKS_PER_ORBIT, cargo: { food: 0, water: HARVESTER.water, ore: HARVESTER.ore, equipment: {} } },
      ],
      nextArrivalId: next.nextArrivalId + 1,
      harvester: { ...next.harvester!, nextAt: next.harvester!.nextAt + EVERY },
    };
    news.push(
      freeDockingPorts(station) > 0
        ? `The Harvester has arrived with ${HARVESTER.water} kg of water and ${HARVESTER.ore} kg of ore. Dock it at a free docking port within an orbit.`
        : `The Harvester has arrived with ${HARVESTER.water} kg of water and ${HARVESTER.ore} kg of ore, but no docking port is free. Free one within an orbit or it leaves.`,
    );
  }
  if (next === c) return station;
  return { ...station, campaign: { ...next, news: [...next.news, ...news.map((text) => ({ tick: station.tick, text, change: 0 }))] } };
}

/** The Harvester for the Launches window (#238): when it next comes, and whether it's waiting now and how long it waits. */
export interface HarvesterReading {
  /** Orbits until its next arrival. */
  nextInOrbits: number;
  /** Waiting for a port now: orbits left before it leaves. */
  waitingOrbits?: number;
  /** Docking ports free now. */
  portsFree: number;
  delivered: number;
}

export function harvesterReading(station: Station): HarvesterReading | undefined {
  const h = station.campaign?.harvester;
  if (!h) return undefined;
  const waiting = station.campaign?.arrivals.find((a) => a.harvester);
  return {
    nextInOrbits: Math.max(0, h.nextAt - station.tick) / TICKS_PER_ORBIT,
    ...(waiting?.leavesAt !== undefined ? { waitingOrbits: Math.max(0, waiting.leavesAt - station.tick) / TICKS_PER_ORBIT } : {}),
    portsFree: freeDockingPorts(station),
    delivered: h.delivered,
  };
}
