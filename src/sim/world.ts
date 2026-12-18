// World events (#175, rule R16): from chapter 5, on a generator of their own
// and never in the chapter's first orbits. Scrutiny falls on a bloc: while it
// lasts each of its running contracts costs public interest, and abandoning
// one costs no Standing. Disinformation follows a bloc's Standing falling to
// new: interest drains for some orbits, cut short by any research result.
// Campaign only.
import { BLOCS, CAMPAIGN_ECONOMY, DIFFICULTIES, EQUIPMENT_TYPES, WORLD, type BlocId, type EquipmentType } from "./content";
import { powerReport, type PowerReport } from "./power";
import { BLOC_IDS, blocOf, blocStanding } from "./blocs";
import type { CampaignState } from "./campaign";
import type { EndedContract } from "./contracts";
import type { Job } from "./jobs";
import { moneyMoved } from "./money";
import { nextRandom } from "./random";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface WorldState {
  /** The world's own generator. */
  rng: number;
  /** Nothing happens before this tick: the chapter's first orbits. */
  quietUntil: number;
  /** When the next Scrutiny begins, once the first is due. */
  scrutinyAt?: number;
  /** The bloc the next Scrutiny falls on, when it's already decided. */
  scrutinyBloc?: BlocId;
  /** The Scrutiny under way: its bloc, until when, and why. */
  /** `reviewed` (#201): an Independent review has cleared the station's name, so its contracts cost nothing more. */
  scrutiny?: { bloc: BlocId; until: number; why: string; reviewed?: true };
  /** Disinformation under way, per bloc: until when. */
  disinformation: Partial<Record<BlocId, number>>;
  /** Each bloc's Standing as last seen, to see it fall. */
  seen: Partial<Record<BlocId, number>>;
}

/** The world's events, from the chapter's opening at `tick`. */
export function newWorld(c: Pick<CampaignState, "seed" | "chapter" | "standing">, tick: number): WorldState {
  return {
    rng: (c.seed ^ 0x7f4a7c15) >>> 0,
    quietUntil: tick + WORLD.quietOrbits * TICKS_PER_ORBIT,
    disinformation: {},
    seen: Object.fromEntries(BLOC_IDS.map((b) => [b, blocStanding(c, b)])),
  };
}

const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;
const between = (r: { min: number; max: number }, v: number) => Math.round((r.min + (r.max - r.min) * v) * TICKS_PER_ORBIT);

/** The bloc under Scrutiny now, or null. */
export const scrutinyOn = (c: Pick<CampaignState, "world"> | null | undefined): BlocId | null => c?.world?.scrutiny?.bloc ?? null;

/** Whether this sponsor's bloc is under Scrutiny: abandoning its contracts costs no Standing. */
export const underScrutiny = (c: CampaignState | null | undefined, sponsor: string): boolean => {
  const bloc = scrutinyOn(c);
  return bloc !== null && blocOf(c, sponsor) === bloc;
};

/** Taking on a Breakthrough programme for the first time brings the first Scrutiny, on its bloc. */
export function firstScrutiny(c: CampaignState, bloc: BlocId, tick: number): CampaignState {
  const w = c.world;
  if (!w || w.scrutinyAt !== undefined || w.scrutiny || w.scrutinyBloc) return c;
  return { ...c, world: { ...w, scrutinyAt: Math.max(w.quietUntil, tick + WORLD.scrutiny.firstOrbits * TICKS_PER_ORBIT), scrutinyBloc: bloc } };
}

/** One tick of the world: Scrutiny and Disinformation begin, cost interest and end. */
export function stepWorld(station: Station, power?: PowerReport): Station {
  const c = station.campaign;
  let w = c?.world;
  // Easy has no world events (#244).
  if (!c || !w || !DIFFICULTIES[station.difficulty].worldEvents) return station;
  const tick = station.tick;
  const news: string[] = [];
  let cancelled: Job | undefined;
  let rng = w.rng;
  const draw = () => {
    const r = nextRandom(rng);
    rng = r.state;
    return r.value;
  };
  // Scrutiny ends, and the next is due some orbits on; or begins.
  if (w.scrutiny && tick >= w.scrutiny.until) {
    const { scrutiny: done, ...rest } = w;
    news.push(`The scrutiny of ${BLOCS[done.bloc].name} has passed. Its contracts no longer cost interest.`);
    w = { ...rest, scrutinyAt: done.until + between(WORLD.scrutiny.gapOrbits, draw()) };
    // A review still under way is called off, and its money given back (#201).
    const review = c.jobs.find((j) => j.kind === "review");
    if (review) {
      cancelled = review;
      news.push("The independent review is called off with the scrutiny over: its fee is refunded.");
    }
  } else if (!w.scrutiny && w.scrutinyAt !== undefined && tick >= w.scrutinyAt) {
    const bloc = w.scrutinyBloc ?? (BLOC_IDS[Math.floor(draw() * BLOC_IDS.length)] as BlocId);
    const reasons = WORLD.scrutiny.why[bloc];
    const why = reasons[Math.floor(draw() * reasons.length)] ?? reasons[0] ?? "";
    const until = tick + between(WORLD.scrutiny.lengthOrbits, draw());
    const { scrutinyAt: _at, scrutinyBloc: _bloc, ...rest } = w;
    w = { ...rest, scrutiny: { bloc, until, why } };
    news.push(
      `${capital(BLOCS[bloc].name)} is under scrutiny for ${why}. While it lasts, each of its contracts you run costs about ${WORLD.scrutiny.interestPerContract} interest an orbit, and abandoning one costs no Standing. An independent review ($${WORLD.scrutiny.reviewMoney}M and some crew time) would clear the station's name.`,
    );
  }
  // Disinformation: a bloc whose Standing has fallen to new runs a campaign against the station.
  let disinformation = { ...w.disinformation };
  let seen = w.seen;
  for (const bloc of BLOC_IDS) {
    const until = disinformation[bloc];
    if (until !== undefined && tick >= until) {
      delete disinformation[bloc];
      news.push(`${capital(BLOCS[bloc].name)}'s campaign against the station has run its course.`);
    }
  }
  if (tick >= w.quietUntil) {
    const now = Object.fromEntries(BLOC_IDS.map((b) => [b, blocStanding(c, b)])) as Record<BlocId, number>;
    for (const bloc of BLOC_IDS) {
      if ((seen[bloc] ?? 0) > 0 && now[bloc] === 0 && disinformation[bloc] === undefined) {
        disinformation = { ...disinformation, [bloc]: tick + WORLD.disinformation.orbits * TICKS_PER_ORBIT };
        news.push(
          `Disinformation! ${capital(BLOCS[bloc].name)}, its trust in the station gone, is spreading lies about it: about ${WORLD.disinformation.interestPerOrbit} interest an orbit lost for ${WORLD.disinformation.orbits} orbits, unless a research result speaks for itself. A working open-data antenna would answer it.`,
        );
      }
    }
    if (BLOC_IDS.some((b) => seen[b] !== now[b])) seen = now;
  }
  // What it costs, each tick.
  const scrutinised = w.scrutiny && !w.scrutiny.reviewed ? c.contracts.filter((r) => blocOf(c, r.contract.sponsor) === w?.scrutiny?.bloc).length : 0;
  // A working Open-data antenna (#202) answers Disinformation.
  const campaigns = Object.keys(disinformation).length;
  const lies = campaigns === 0 ? 0 : campaigns * WORLD.disinformation.interestPerOrbit * (1 - disinformationAnswered(station, power ?? powerReport(station, false)));
  const drain = (scrutinised * WORLD.scrutiny.interestPerContract + lies) / TICKS_PER_ORBIT;
  const publicInterest = Math.max(0, c.publicInterest - drain);
  const next: WorldState = { ...w, rng, disinformation, seen };
  const refunded = cancelled ? moneyMoved({ ...c, jobs: c.jobs.filter((j) => j !== cancelled) }, { source: "reviews", amount: cancelled.money ?? 0 }) : c;
  return {
    ...station,
    campaign: {
      ...refunded,
      publicInterest,
      world: next,
      ...(news.length > 0 ? { news: [...c.news, ...news.map((text) => ({ tick, text, change: 0 }))].slice(-CAMPAIGN_ECONOMY.newsKept) } : {}),
    },
  };
}

/**
 * The share of Disinformation's drain the station's working Open-data
 * antennas stop (#202), 0 to 1: the best of them, fitted, powered and on a
 * module that's online.
 */
export function disinformationAnswered(station: Station, power: PowerReport): number {
  let best = 0;
  for (const m of station.modules) {
    const p = power.modules[m.id];
    if (!p || p.offline || m.attachment) continue;
    m.hardpoints.forEach((e, i) => {
      const share = e ? ((EQUIPMENT_TYPES[e] as EquipmentType).answersDisinformation ?? 0) : 0;
      if (share > 0 && p.running.hardpoints[i]) best = Math.max(best, share);
    });
  }
  return Math.min(1, best);
}

/** A research result cuts every Disinformation campaign short (#175). */
export function afterWorld(station: Station, endings: readonly EndedContract[]): Station {
  const c = station.campaign;
  const w = c?.world;
  if (!c || !w || Object.keys(w.disinformation).length === 0) return station;
  if (!endings.some((e) => e.met && e.contract.kind === "research")) return station;
  return {
    ...station,
    campaign: {
      ...c,
      world: { ...w, disinformation: {} },
      news: [...c.news, { tick: station.tick, text: "The station's results speak for themselves: the campaign of lies against it falls flat.", change: 0 }].slice(-CAMPAIGN_ECONOMY.newsKept),
    },
  };
}

/** What the HUD and cards show (#175): the Scrutiny and Disinformation under way, with orbits left. */
export interface WorldReport {
  /** `review` (#201): an Independent review under way, or done. */
  scrutiny: { bloc: BlocId; name: string; why: string; orbitsLeft: number; review?: "under way" | "done" } | null;
  disinformation: { bloc: BlocId; name: string; orbitsLeft: number }[];
}

export function worldReport(c: CampaignState, tick: number): WorldReport {
  const w = c.world;
  const s = w?.scrutiny;
  return {
    scrutiny: s
      ? {
          bloc: s.bloc,
          name: BLOCS[s.bloc].name,
          why: s.why,
          orbitsLeft: Math.max(0, (s.until - tick) / TICKS_PER_ORBIT),
          ...(s.reviewed ? { review: "done" as const } : c.jobs.some((j) => j.kind === "review") ? { review: "under way" as const } : {}),
        }
      : null,
    disinformation: BLOC_IDS.flatMap((bloc) => {
      const until = w?.disinformation[bloc];
      return until === undefined ? [] : [{ bloc, name: BLOCS[bloc].name, orbitsLeft: Math.max(0, (until - tick) / TICKS_PER_ORBIT) }];
    }),
  };
}
