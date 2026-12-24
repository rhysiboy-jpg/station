// Eras (#253, rule R29): in Free play, stretches of 50 orbits that each change
// one thing about the world, announced 10 orbits ahead, drawn in a seeded
// order from the deck with quiet gaps between. They rotate and never stack.
// An era's multipliers apply where the difficulty's and orbit's already do: a
// launch vehicle's price, contract pay (when an offer is drawn), the pace of
// paced Debris strikes, and the planner, which refuses a cargo launch in a
// supply strike. A debris season with no module offline is weathered.
import { BLOCS, ERAS, type BlocId, type Contract, type Era, type EraId } from "./content";
import { BLOC_IDS, blocOf } from "./blocs";
import { launchWindowOrbits } from "./launches";
import { nextRandom } from "./random";
import type { CampaignState } from "./campaign";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** An era drawn: which, when it begins, and its bloc for a bloc in the ascendant. */
export interface EraDraw {
  id: EraId;
  at: number;
  bloc?: BlocId;
}

/** The eras so far (#253): the one running, the next, and how many have been drawn. */
export interface EraState {
  current?: EraDraw & { until: number; spoiled?: true };
  next: EraDraw & { announced?: true };
  /** Eras drawn so far, counting the next: the next one's place in the seeded order. */
  drawn: number;
  /** Debris seasons ended with no module offline. */
  weathered?: number;
}

const ORBIT = TICKS_PER_ORBIT;
const eraOf = (id: EraId): Era => ERAS.deck.find((e) => e.id === id) as Era;

/** The deck on this difficulty. */
export const eraDeck = (difficulty: Station["difficulty"]): Era[] => ERAS.deck.filter((e) => !e.leftOut?.includes(difficulty));

/** A seeded shuffle of the deck's ids, one per pass through it. */
function pass(seed: number, n: number, ids: EraId[]): EraId[] {
  const out = [...ids];
  let state = (seed ^ 0x6a09e667 ^ Math.imul(n + 1, 0x85ebca6b)) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    const r = nextRandom(state);
    state = r.state;
    const j = Math.floor(r.value * (i + 1));
    [out[i], out[j]] = [out[j] as EraId, out[i] as EraId];
  }
  return out;
}

/** The nth era in the seeded order: each pass through the deck shuffled, never the same era twice in a row. */
export function nthEra(seed: number, difficulty: Station["difficulty"], n: number): EraId {
  const ids = eraDeck(difficulty).map((e) => e.id);
  const p = Math.floor(n / ids.length);
  const order = pass(seed, p, ids);
  if (p > 0 && order[0] === pass(seed, p - 1, ids).at(-1)) [order[0], order[1]] = [order[1] as EraId, order[0] as EraId];
  return order[n % ids.length] as EraId;
}

/** The nth era's draw: its bloc, and the quiet gap before it. */
function draws(seed: number, n: number): { gap: number; bloc: BlocId } {
  const a = nextRandom((seed ^ 0x3c6ef372 ^ Math.imul(n + 1, 0xc2b2ae35)) >>> 0);
  const b = nextRandom(a.state);
  const { min, max } = ERAS.gapOrbits;
  return { gap: min + Math.floor(a.value * (max - min + 1)), bloc: BLOC_IDS[Math.floor(b.value * BLOC_IDS.length)] as BlocId };
}

const drawAt = (station: Station, n: number, at: number): EraDraw => {
  const c = station.campaign as CampaignState;
  const id = nthEra(c.seed, station.difficulty, n);
  return { id, at, ...(eraOf(id).blocPay ? { bloc: draws(c.seed, n).bloc } : {}) };
};

/** The first era, `warningOrbits` from now, announced at once: on carrying on, or loading a station in Free play. */
export function newEras(station: Station): EraState {
  return { next: drawAt(station, 0, station.tick + ERAS.warningOrbits * ORBIT), drawn: 1 };
}

/** The era running now, if any. */
export function eraNow(c: Pick<CampaignState, "late"> | null | undefined): Era | undefined {
  const id = c?.late?.eras?.current?.id;
  return id ? eraOf(id) : undefined;
}

/** What an era does to a launch vehicle's price now (1 with none). */
export const eraLaunchPrice = (c: Pick<CampaignState, "late"> | null | undefined): number => eraNow(c)?.launchPrice ?? 1;

/** What an era does to the pace of paced Debris strikes now (1 with none). */
export const eraDebris = (c: Pick<CampaignState, "late"> | null | undefined): number => eraNow(c)?.debris ?? 1;

/**
 * An offer's pay in the era running now: every sum of money the contract can pay (#313), but not its fee, nor
 * rewards in kind or money off. Set when it's drawn, so a contract keeps the pay it was accepted at.
 */
export function eraPaid(c: CampaignState, contract: Contract): Contract {
  const era = eraNow(c);
  if (!era) return contract;
  const bloc = c.late?.eras?.current?.bloc;
  const scale =
    (era.blocPay && bloc && blocOf(c, contract.sponsor) === bloc ? era.blocPay : 1) *
    (contract.experiment ? (era.experimentPay ?? 1) : (era.otherPay ?? 1));
  if (scale === 1) return contract;
  const round = (x: number) => Math.round(x * scale * 10) / 10;
  const paid = <T extends { money: number }>(terms: T): T => ({ ...terms, money: round(terms.money) });
  const { reward, bonus, retainer, complication, rewardChoices } = contract;
  return {
    ...contract,
    reward: paid(reward),
    ...(bonus ? { bonus: paid(bonus) } : {}),
    ...(retainer ? { retainer: { perOrbit: round(retainer.perOrbit) } } : {}),
    ...(complication ? { complication: { ...complication, reward: paid(complication.reward) } } : {}),
    // Kept equipment and modules pay money instead after a stay that wasn't clean; a discount's money is off an unlock.
    ...(rewardChoices ? { rewardChoices: rewardChoices.map((r) => (r.kind === "money" || r.kind === "prototype" || r.kind === "module" ? paid(r) : r)) } : {}),
  };
}

/** The ticks a supply strike holds cargo launches, from the era running or the next one announced. */
export function strikeTicks(c: Pick<CampaignState, "late"> | null | undefined): { from: number; until: number } | null {
  const eras = c?.late?.eras;
  // An era's 21st orbit begins once 20 are done (#315).
  for (const e of [eras?.current, eras?.next.announced ? eras.next : undefined]) {
    const strike = e && eraOf(e.id).cargoStrike;
    if (e && strike) {
      const from = e.at + (strike.fromOrbit - 1) * ORBIT;
      return { from, until: from + strike.orbits * ORBIT };
    }
  }
  return null;
}

/** Whether a supply strike holds a cargo launch (no crew aboard) at this window. */
export function strikeHolds(c: Pick<CampaignState, "late"> | null | undefined, window: number): boolean {
  const s = strikeTicks(c);
  return s !== null && window >= s.from && window < s.until;
}

/** Why a cargo launch can't be booked in a strike, its first and last orbit numbered from 1 as everywhere in the game. */
export const strikeWords = (c: Pick<CampaignState, "late">): string => {
  const s = strikeTicks(c);
  return `Cargo launch crews are on strike${s ? ` from orbit ${s.from / ORBIT + 1} to orbit ${s.until / ORBIT}` : ""}: no launch without crew flies then. Pick a later window.`;
};

/** An era's words with its bloc's name. */
export const eraWords = (text: string, bloc: BlocId | undefined): string => text.replace("{bloc}", bloc ? BLOCS[bloc].short : "a bloc");

const news = (tick: number, text: string) => ({ tick, text, change: 0 });

/** One tick of the eras: announce, begin, run and end, and hold cargo launches through a supply strike. */
export function stepEras(station: Station): Station {
  const c = station.campaign;
  const eras = c?.late?.eras;
  if (!c?.late || !eras) return station;
  const tick = station.tick;
  const said: { tick: number; text: string; change: number }[] = [];
  let next = eras.next;
  let current = eras.current;
  let drawn = eras.drawn;
  let weathered = eras.weathered;

  // An era ends: a debris season with no module offline is weathered.
  if (current && tick >= current.until) {
    const era = eraOf(current.id);
    const kept = current.id === "debris-season" && !current.spoiled;
    if (kept) weathered = (weathered ?? 0) + 1;
    said.push(news(tick, `The ${era.name.toLowerCase()} is over.${kept ? " Not one module went offline through it." : ""}`));
    current = undefined;
  }
  // The next is announced, `warningOrbits` ahead.
  if (!next.announced && tick >= next.at - ERAS.warningOrbits * ORBIT) {
    said.push(news(tick, `Mission control: in ${Math.max(0, Math.round((next.at - tick) / ORBIT))} orbits, a ${eraOf(next.id).name.toLowerCase()}. ${eraWords(eraOf(next.id).says, next.bloc)}`));
    next = { ...next, announced: true };
  }
  // ...and begins, with the one after it drawn.
  if (!current && tick >= next.at) {
    const { announced: _a, ...draw } = next;
    current = { ...draw, until: next.at + ERAS.orbits * ORBIT };
    said.push(news(tick, eraWords(eraOf(next.id).news, next.bloc)));
    next = drawAt(station, drawn, current.until + draws(c.seed, drawn).gap * ORBIT);
    drawn += 1;
  }
  // A debris season is spoiled by any module offline.
  if (current?.id === "debris-season" && !current.spoiled && station.offline.length > 0) current = { ...current, spoiled: true };

  // A cargo launch reaching its window in a supply strike waits for the first window after it.
  const late = { ...c.late, eras: { ...(current ? { current } : {}), next, drawn, ...(weathered !== undefined ? { weathered } : {}) } };
  const held = c.launches.filter((l) => l.window === tick && !l.manifest.crew && strikeHolds({ late }, l.window));
  let launches = c.launches;
  if (held.length > 0) {
    const s = strikeTicks({ late }) as { from: number; until: number };
    const gap = launchWindowOrbits(station) * ORBIT;
    const after = Math.ceil(s.until / gap) * gap;
    launches = c.launches.map((l) => (held.includes(l) ? { ...l, window: after } : l));
    said.push(news(tick, `The supply strike holds ${held.length === 1 ? "a cargo launch" : `${held.length} cargo launches`} on the ground until orbit ${after / ORBIT + 1}.`));
  }
  const same = said.length === 0 && current === eras.current && next === eras.next && launches === c.launches;
  if (same) return station;
  return { ...station, campaign: { ...c, launches, late, news: said.length > 0 ? [...c.news, ...said] : c.news } };
}

export interface EraReport {
  /** The era running now: its name, what it changes and the orbits left. */
  current: { name: string; says: string; orbitsLeft: number } | null;
  /** The next era, once announced, and the orbits until it begins. */
  next: { name: string; says: string; inOrbits: number } | null;
}

/** The eras as Mission shows them; null before Free play. */
export function eraReport(station: Station): EraReport | null {
  const eras = station.campaign?.late?.eras;
  if (!eras) return null;
  const left = (t: number) => Math.max(0, Math.ceil((t - station.tick) / ORBIT));
  const cur = eras.current;
  const nxt = eras.next.announced ? eras.next : undefined;
  return {
    current: cur ? { name: eraOf(cur.id).name, says: eraWords(eraOf(cur.id).says, cur.bloc), orbitsLeft: left(cur.until) } : null,
    next: nxt ? { name: eraOf(nxt.id).name, says: eraWords(eraOf(nxt.id).says, nxt.bloc), inOrbits: left(nxt.at) } : null,
  };
}
