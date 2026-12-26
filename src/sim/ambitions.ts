// Ambitions (#252, rule R28): Free play's long-term goals. Each is judged on a
// reading the station already has; met once the reading reaches its target
// (and, for a held Ambition, stays there long enough), with news and public
// interest but no money. A met Ambition stays met. The late game starts when
// the player carries on in Free play, or when a station already in Free play
// loads: nothing is met in hindsight.
import { AMBITIONS, type Ambition, type AmbitionId, type AmbitionReading } from "./content";
import { BLOC_IDS, blocStanding, blocsRun } from "./blocs";
import { moveInterest } from "./interest";
import { eraDeck, newEras, type EraState } from "./eras";
import { isFatigued } from "./fatigue";
import { crewTending } from "./jobs";
import { addNews, newsItem } from "./news";
import type { PowerReport } from "./power";
import { crewOf, visitorsOf, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";
import { makesData } from "./equipmentRoles";

/** Free play's late game (#252): when it started, the Ambitions met, and since when each held one has held. */
export interface LateGameState {
  since: number;
  met: { id: AmbitionId; tick: number }[];
  heldSince?: Partial<Record<AmbitionId, number>>;
  /** The eras (#253): absent only in a save from before them, which gets them on loading. */
  eras?: EraState;
  /** GB sent to Earth so far, at each of the last 10 orbits' starts, oldest first (#256): Firehose's window. */
  sent?: number[];
}

export interface AmbitionProgress {
  id: AmbitionId;
  name: string;
  goal: string;
  /** The orbit it was met in, or null while it's still to do. */
  metOrbit: number | null;
  /** How close it is, in words, while it's still to do. */
  progress: string | null;
  /** How close it is, 0 to 1: towards its target, or towards the orbits it has to be held for. */
  share: number;
}

/** The late game from now: on carrying on in Free play, or on loading a station already in it. */
export function startLateGame(station: Station): Station {
  const c = station.campaign;
  if (!c?.complete?.freePlay) return station;
  // A late game from before the eras (#253) gets them now.
  if (c.late) return c.late.eras ? station : { ...station, campaign: { ...c, late: { ...c.late, eras: newEras(station) } } };
  return { ...station, campaign: { ...c, late: { since: station.tick, met: [], eras: newEras(station), sent: [station.downlinked] }, complete: { ...c.complete, ambitions: c.complete.ambitions ?? [], freePlayOrbits: c.complete.freePlayOrbits ?? 0 } } };
}

/** Lab modules with at least one rack working now: powered and tended. */
function labsWorking(station: Station, power: PowerReport): number {
  return station.modules.filter((m) => {
    const running = power.modules[m.id]?.running.slots ?? [];
    return m.slots.some((s, i) => makesData(s) && running[i] === true) && crewTending(station, m) > 0;
  }).length;
}

/** Each reading, as a number judged against an Ambition's target. */
function reading(station: Station, power: PowerReport, r: AmbitionReading): number {
  const c = station.campaign;
  if (!c?.late) return 0;
  switch (r) {
    case "crewAboard":
      return crewOf(station.modules);
    case "labsWorking":
      return labsWorking(station, power);
    case "orbitsWithoutSupplies":
      // The self-sufficient run's count (#242), from Free play's start at the earliest.
      return c.runSince === undefined ? 0 : Math.floor((station.tick - Math.max(c.runSince, c.late.since)) / TICKS_PER_ORBIT);
    case "blocsTrusted":
      return blocsRun(c) ? BLOC_IDS.filter((b) => blocStanding(c, b) >= 1).length : 0;
    case "debrisSeasonsWeathered":
      return c.late.eras?.weathered ?? 0;
    case "crewRested":
      return crewOf(station.modules) > 0 && !c.members.some((p) => isFatigued(station, p)) ? 1 : 0;
    case "visitorsAboard":
      // Visitors docked, not still docking (#257).
      return visitorsOf(station.modules.filter((m) => !m.attachment));
    case "sentIn10Orbits":
      // Sent since the oldest of the last 10 orbits' starts (#256): none counted before Free play.
      return c.late.sent?.[0] === undefined ? 0 : Math.max(0, station.downlinked - c.late.sent[0]);
  }
}

const heldOrbits = (station: Station, a: Ambition): number => {
  const since = station.campaign?.late?.heldSince?.[a.id];
  return since === undefined ? 0 : Math.floor((station.tick - since) / TICKS_PER_ORBIT);
};

function progressWords(station: Station, power: PowerReport, a: Ambition): string {
  const value = reading(station, power, a.reading);
  switch (a.reading) {
    case "crewAboard":
      return `${value} of ${a.target} crew aboard`;
    case "labsWorking":
      return `${value} of ${a.target} labs working`;
    case "orbitsWithoutSupplies":
      return `${value} of ${a.target} orbits without supplies from Earth`;
    case "blocsTrusted":
      return value < a.target ? `${value} of ${a.target} blocs at trusted or better` : `${heldOrbits(station, a)} of ${a.heldOrbits ?? 0} orbits held`;
    case "crewRested": {
      const tired = station.campaign?.members.filter((p) => isFatigued(station, p)).length ?? 0;
      if (tired > 0) return `${tired} crew fatigued`;
      return value < a.target ? "no crew aboard" : `${heldOrbits(station, a)} of ${a.heldOrbits ?? 0} orbits with no one fatigued`;
    }
    case "visitorsAboard":
      return `${value} of ${a.target} visitors aboard`;
    case "sentIn10Orbits":
      return `${Math.floor(value)} of ${a.target} GB sent in the last 10 orbits`;
    case "debrisSeasonsWeathered": {
      if (!eraDeck(station.difficulty).some((e) => e.id === "debris-season")) return `no debris seasons on ${station.difficulty === "easy" ? "Easy" : "this difficulty"}`;
      const cur = station.campaign?.late?.eras?.current;
      if (cur?.id !== "debris-season") return "waits for a debris season";
      return cur.spoiled ? "a module went offline this season" : "a debris season is on: no module offline so far";
    }
  }
}

function shareOf(station: Station, power: PowerReport, a: Ambition): number {
  const value = reading(station, power, a.reading);
  if (a.heldOrbits) return value < a.target ? 0 : Math.min(1, heldOrbits(station, a) / a.heldOrbits);
  return Math.min(1, value / a.target);
}

/** Every Ambition and how it stands, in Mission's order; empty before Free play. */
export function ambitionProgress(station: Station, power: PowerReport): AmbitionProgress[] {
  const late = station.campaign?.late;
  if (!late) return [];
  return AMBITIONS.map((a) => {
    const met = late.met.find((m) => m.id === a.id);
    return {
      id: a.id,
      name: a.name,
      goal: a.goal,
      metOrbit: met ? Math.floor(met.tick / TICKS_PER_ORBIT) : null,
      progress: met ? null : progressWords(station, power, a),
      share: met ? 1 : shareOf(station, power, a),
    };
  });
}

/** One tick of the late game: held counts start and reset, Ambitions are met, and the record keeps up. */
export function stepAmbitions(station: Station, power: PowerReport): Station {
  const c = station.campaign;
  const late = c?.late;
  if (!c || !late || !c.complete) return station;
  const heldSince: Partial<Record<AmbitionId, number>> = { ...late.heldSince };
  const metNow: Ambition[] = [];
  for (const a of AMBITIONS) {
    if (late.met.some((m) => m.id === a.id)) continue;
    const at = reading(station, power, a.reading) >= a.target;
    if (a.heldOrbits === undefined) {
      if (at) metNow.push(a);
      continue;
    }
    if (!at) delete heldSince[a.id];
    else heldSince[a.id] ??= station.tick;
    const since = heldSince[a.id];
    if (since !== undefined && station.tick - since >= a.heldOrbits * TICKS_PER_ORBIT) {
      metNow.push(a);
      delete heldSince[a.id];
    }
  }
  const freePlayOrbits = Math.floor((station.tick - late.since) / TICKS_PER_ORBIT);
  const heldSame = JSON.stringify(heldSince) === JSON.stringify(late.heldSince ?? {});
  // Firehose's window (#256): at each orbit's start, what has been sent so far, kept for the last 10 orbits.
  const newOrbit = station.tick % TICKS_PER_ORBIT === 0;
  const sent = newOrbit ? [...(late.sent ?? []), station.downlinked].slice(-10) : late.sent;
  if (metNow.length === 0 && heldSame && !newOrbit && freePlayOrbits === c.complete.freePlayOrbits) return station;

  let interest = c.publicInterest;
  const news = metNow.map((a) => {
    const moved = moveInterest(interest, a.publicInterest);
    const change = moved.interest - interest;
    interest = moved.interest;
    return newsItem(station.tick, a.news, change, moved.full);
  });
  const met = [...late.met, ...metNow.map((a) => ({ id: a.id, tick: station.tick }))];
  const orbit = Math.floor(station.tick / TICKS_PER_ORBIT);
  const { heldSince: _was, ...rest } = late;
  return {
    ...station,
    campaign: {
      ...c,
      publicInterest: interest,
      peakInterest: Math.max(c.peakInterest ?? 0, interest),
      news: addNews(c.news, ...news),
      late: { ...rest, met, ...(Object.keys(heldSince).length > 0 ? { heldSince } : {}), ...(sent ? { sent } : {}) },
      complete: { ...c.complete, ambitions: [...(c.complete.ambitions ?? []), ...metNow.map((a) => ({ id: a.id, orbit }))], freePlayOrbits },
    },
  };
}
