// Breakthrough programmes (#174, rule R15): from chapter 5 each Bloc's
// Flagship sponsor offers a programme of three experiments with rising
// demands. Only one runs at a time, and taking it on is working for its bloc.
// Each step met brings the next onto the board; the third, the Long run, can't
// be paused or moved. Delivering it is a Breakthrough. A failed programme's
// sponsor offers it again after a rest. Campaign only.
import { BLOCS, BREAKTHROUGH, BREAKTHROUGHS, CAMPAIGN_ECONOMY, NOMINAL_TEMPERATURE, STORY_SPONSORS, type BlocId, type Contract } from "./content";
import { BLOC_IDS, blocSplit, rivalry } from "./blocs";
import { sponsorName, sponsorsFor } from "./generator";
import { eraPaid } from "./eras";
import { moneyMoved } from "./money";
import { firstScrutiny } from "./world";
import { escalationAfter } from "./escalation";
import type { CampaignState } from "./campaign";
import type { EndedContract } from "./contracts";
import type { Station } from "./station";
import { SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";

/** The Breakthrough programmes, from chapter 5. */
export interface BreakthroughState {
  /** The programme under way: its bloc, and the step offered or running now. */
  running?: { bloc: BlocId; step: number };
  /** A failed programme's bloc offers it again from this tick. */
  rest: Partial<Record<BlocId, number>>;
  /** The blocs whose Breakthrough has been delivered. */
  delivered: BlocId[];
}

export const newBreakthroughs = (): BreakthroughState => ({ rest: {}, delivered: [] });

const HOURS_PER_ORBIT = (TICKS_PER_ORBIT * SECONDS_PER_TICK) / 3600;
const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** A bloc's Flagship sponsor, by the seed: the first by name of its Flagships. */
export function blocFlagship(seed: number, bloc: BlocId): string {
  const split = blocSplit(seed);
  const names = [
    ...sponsorsFor(seed)
      .filter((s) => s.tier === "flagship" && split.get(`${s.kind}:${s.first}`) === bloc)
      .map((s) => sponsorName(s)),
    ...Object.keys(STORY_SPONSORS).filter((n) => STORY_SPONSORS[n]?.tier === "flagship" && split.get(n) === bloc),
  ].sort();
  return names[0] ?? BLOCS[bloc].short;
}

/** The demands of a step, in words: "4 orbits at 18–24 °C". */
function demands(step: number): string {
  const s = BREAKTHROUGH.steps[step];
  if (!s) return "";
  const band = `${NOMINAL_TEMPERATURE - s.band}–${NOMINAL_TEMPERATURE + s.band} °C`;
  const extra = step === BREAKTHROUGH.steps.length - 1 ? ", never shed through eclipse, never paused or moved" : s.disturbanceAllowed ? "" : ", undisturbed";
  const hot = s.heatKw > 0 ? `, its rack running ${s.heatKw} kW hot` : "";
  return `${s.rackOrbits} orbits of rack time at ${band}${extra}${hot}`;
}

/** A Breakthrough programme's step as a contract. */
export function breakthroughContract(seed: number, bloc: BlocId, step: number): Contract {
  const s = BREAKTHROUGH.steps[step] ?? BREAKTHROUGH.steps[0];
  const p = BREAKTHROUGHS[bloc];
  const words = p.steps[step] ?? p.steps[0];
  const all = BREAKTHROUGH.steps.map((_, i) => `${i + 1}. ${demands(i)}`).join("; ");
  const last = step === BREAKTHROUGH.steps.length - 1;
  return {
    id: `breakthrough-${bloc}-${step}`,
    kind: "research",
    work: "experiment",
    sponsor: blocFlagship(seed, bloc),
    tier: "flagship",
    title: words?.title ?? p.name,
    brief:
      `${words?.brief ?? ""} Step ${step + 1} of ${BREAKTHROUGH.steps.length} of ${BLOCS[bloc].name}'s Breakthrough programme, “${p.name}”: ${p.purpose}. ` +
      `Its experiments: ${all}. Each passes at ${Math.round(BREAKTHROUGH.pass * 100)}%.`,
    orbits: s.orbits,
    holds: [],
    goals: [],
    experiment: {
      rackHours: s.rackOrbits * HOURS_PER_ORBIT,
      minC: NOMINAL_TEMPERATURE - s.band,
      maxC: NOMINAL_TEMPERATURE + s.band,
      dataGB: s.dataGB,
      pass: BREAKTHROUGH.pass,
      ...(s.disturbanceAllowed ? { disturbanceAllowed: true as const } : {}),
      ...(last ? { longRun: true as const } : {}),
      ...(s.heatKw > 0 ? { heatKw: s.heatKw } : {}),
    },
    reward: { ...s.reward },
    penalty: { ...s.penalty },
    breakthrough: { bloc, step },
  };
}

const news = (c: CampaignState, tick: number, text: string, change = 0): CampaignState["news"] =>
  [...c.news, { tick, text, change }].slice(-CAMPAIGN_ECONOMY.newsKept);

/**
 * Keeps each bloc's programme on the board (#174): the step under way for the
 * running one, the first step for the other, unless it's resting, running as
 * a contract, or delivered. Never withdrawn as the oldest offer.
 */
export function stepBreakthroughs(station: Station): Station {
  const c = station.campaign;
  const b = c?.breakthrough;
  if (!c || !b) return station;
  let board = c.board.filter((o) => {
    const k = o.contract.breakthrough;
    // A step that's no longer the one on offer leaves the board.
    return !k || (b.running?.bloc === k.bloc ? k.step === b.running.step : k.step === 0 && !b.delivered.includes(k.bloc));
  });
  let nextOfferId = c.nextOfferId;
  for (const bloc of BLOC_IDS) {
    if (b.delivered.includes(bloc) || (b.rest[bloc] ?? 0) > station.tick) continue;
    if (c.contracts.some((r) => r.contract.breakthrough?.bloc === bloc)) continue;
    if (board.some((o) => o.contract.breakthrough?.bloc === bloc)) continue;
    const step = b.running?.bloc === bloc ? b.running.step : 0;
    board = [...board, { offerId: nextOfferId, contract: eraPaid(c, breakthroughContract(c.seed, bloc, step)) }];
    nextOfferId += 1;
  }
  if (board.length === c.board.length && board.every((o, i) => o === c.board[i])) return station;
  return { ...station, campaign: { ...c, board, nextOfferId } };
}

/** Why a Breakthrough programme's step can't be taken now, or null. */
export function breakthroughBusy(c: CampaignState, k: Contract): string | null {
  const step = k.breakthrough;
  const running = c.breakthrough?.running;
  if (!step || !running || running.bloc === step.bloc) return null;
  return busyWords(running.bloc);
}

/** Why the other bloc's programme can't be taken while this one's is under way. */
export const busyWords = (bloc: BlocId): string =>
  `Only one Breakthrough programme can run at a time: “${BREAKTHROUGHS[bloc].name}” for ${BLOCS[bloc].name} is under way.`;

/** Taking on a programme's first step (#174): it's under way, and the rival bloc notices. */
export function acceptBreakthrough(c: CampaignState, k: Contract, tick: number): CampaignState {
  const step = k.breakthrough;
  if (!step || !c.breakthrough) return c;
  // Taking on the Long run brings the Escalation (#176).
  if (step.step === BREAKTHROUGH.steps.length - 1) return escalationAfter(c, step.bloc, tick);
  if (step.step !== 0) return c;
  const rival = rivalry(c, k.sponsor);
  const p = BREAKTHROUGHS[step.bloc];
  return {
    ...firstScrutiny(c, step.bloc, tick),
    breakthrough: { ...c.breakthrough, running: { bloc: step.bloc, step: 0 } },
    standing: rival.standing,
    ...(rival.strained.length > 0 || c.strained ? { strained: rival.strained } : {}),
    news: [
      ...news(c, tick, `The station has taken on ${BLOCS[step.bloc].name}'s Breakthrough programme, “${p.name}”. ${capital(BLOCS[BLOCS[step.bloc].rival].name)} is watching.`),
      ...rival.news.map((text) => ({ tick, text, change: 0 })),
    ].slice(-CAMPAIGN_ECONOMY.newsKept),
  };
}

/**
 * After contracts end (#174): a met step brings the next onto the board; the
 * Long run met is a Breakthrough; a step not met ends the programme, which
 * its sponsor offers again after a rest.
 */
export function afterBreakthroughs(station: Station, endings: readonly EndedContract[]): Station {
  let c = station.campaign;
  if (!c?.breakthrough) return station;
  const tick = station.tick;
  for (const end of endings) {
    const step = end.contract.breakthrough;
    const b: BreakthroughState | undefined = c.breakthrough;
    if (!step || !b) continue;
    const p = BREAKTHROUGHS[step.bloc];
    if (!end.met) {
      const { running: _ended, ...rest } = b;
      c = {
        ...c,
        breakthrough: { ...rest, rest: { ...b.rest, [step.bloc]: tick + BREAKTHROUGH.restOrbits * TICKS_PER_ORBIT } },
        news: news(c, tick, `“${p.name}” has failed. ${end.contract.sponsor} will offer it again in ${BREAKTHROUGH.restOrbits} orbits.`),
      };
      continue;
    }
    if (step.step + 1 < BREAKTHROUGH.steps.length) {
      const next = BREAKTHROUGHS[step.bloc].steps[step.step + 1];
      c = { ...c, breakthrough: { ...b, running: { bloc: step.bloc, step: step.step + 1 } }, news: news(c, tick, `${end.contract.sponsor} offers the next step of “${p.name}”: “${next?.title ?? ""}”.`) };
      continue;
    }
    // The Long run delivered: a Breakthrough.
    const paid = moneyMoved(c, { source: "payout", amount: BREAKTHROUGH.money, title: p.name });
    const publicInterest = Math.min(CAMPAIGN_ECONOMY.publicInterest.max, paid.publicInterest + BREAKTHROUGH.publicInterest);
    const { running: _done, ...rest } = b;
    c = {
      ...paid,
      publicInterest,
      breakthrough: { ...rest, delivered: [...b.delivered, step.bloc] },
      news: news(paid, tick, `Breakthrough! “${p.name}” for ${BLOCS[step.bloc].name}: ${p.purpose}, proven aboard the station. ${p.earth}`, publicInterest - paid.publicInterest),
    };
  }
  return { ...station, campaign: c };
}
