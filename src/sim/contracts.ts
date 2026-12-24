// Running contracts: an accepted contract runs like a challenge timed from
// acceptance: its holds must last its length (with the same grace), its goals
// must be met within it, and a research contract's experiment must pass. Met,
// it pays; missed or abandoned, it costs. The board, experiments,
// complications and standing each have their own module. Campaign only.
import { moveInterest } from "./interest";
import { launchWindowOrbits } from "./launches";
import { moneyMoved } from "./money";
import { contractHoldReading, holdLabel, holdNow, holdReading, isPayloadHold, goalReading, type GoalProgress, type HoldProgress } from "./challenge";
import {
  BOARD,
  CAMPAIGN_ECONOMY,
  CHALLENGE_LAPSE_TICKS,
  CONTRACTS,
  EQUIPMENT_TYPES,
  HOSTING,
  RETAINER,
  MODULE_TYPES,
  LEANING,
  UNLOCKS,
  type Contract,
  type ContractId,
  type ContractTerms,
  type EquipmentTypeId,
  type ModuleTypeId,
  type UnlockId,
} from "./content";
import { canMeet } from "./board";
import { complicationDue, type ComplicationState } from "./complications";
import { refuse, type ContractResult } from "./contractResult";
import { resultsSending } from "./data";
import { delivered, experimentProgress, failedQuality, stepExperiment, type ExperimentProgress, type ExperimentRun } from "./experiments";
import { capabilityOf, sponsorByName, sponsorsFor, templateOf } from "./generator";
import { hostArrival, hostedModule, hostWaitOrbits, sendHostedHome, waitForLaunch, type HostRun, type LaunchHold } from "./hosting";
import { afterSteps } from "./programmes";
import { CONTRACTOR_VOICE, SPONSOR_VOICES } from "./templates";
import type { PowerReport } from "./power";
import { shiftStanding } from "./standing";
import { rivalry } from "./blocs";
import { acceptBreakthrough, afterBreakthroughs, breakthroughBusy } from "./breakthroughs";
import { underScrutiny } from "./world";
import type { CampaignState } from "./campaign";
import { crewOf, type ModuleId, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** An accepted contract in progress. */
export interface ContractRun {
  id: number;
  /** Which of its reward choices was picked, if it offered any. */
  rewardChoice?: number;
  /** The contract itself, carried in full. */
  contract: Contract;
  acceptedTick: number;
  /** GB already sent when it was accepted, so goals count only what comes after. */
  downlinkedAtStart: number;
  /** Ticks each hold has currently been unmet in a row. */
  lapses: number[];
  /** Research contracts only. */
  experiment?: ExperimentRun;
  /** Its complication: come and waiting for the player, taken, or refused. Absent until it comes. */
  complication?: ComplicationState;
  /** A hold has lapsed at least once, which loses a reliability bonus (#145). */
  lapsed?: true;
  /** A Host contract's visitors or payload: on their way, waiting for a port, or staying (#147). */
  host?: HostRun;
  /** A Retainer's lapses so far: holds broken past their grace (#149). */
  retainer?: { lapses: number };
}

/** Where a Host contract's visitors or payload are, and how their stay is going (#147). */
export interface HostProgress {
  kind: "payload" | "visitors";
  /** Coming on the sponsor's launch; waiting in the dock queue; docking; docked and staying; or leaving. */
  state: "coming" | "waiting" | "docking" | "staying";
  /** Orbits until they arrive, while they're coming. */
  orbitsToArrival: number;
  /** What made their launch late, if anything did (#314). */
  heldBy: LaunchHold | null;
  /** Orbits of their stay done, and its length. */
  stayed: number;
  stay: number;
  visitors: number;
  /** A visitors' wish and whether it's met now: met at the end of their stay, it pays a bonus. */
  wish: { label: string; met: boolean } | null;
  /** Their module, once it's at a port. */
  moduleId?: ModuleId;
}

export interface ContractProgress {
  id: number;
  contract: Contract;
  /** Which of its reward choices was picked, if it offered any. */
  rewardChoice?: number;
  /** Its complication's state, once it has come. */
  complication?: ComplicationState;
  /** Orbits until it ends: holds are met, or goals are missed. */
  orbitsLeft: number;
  /** Share of its length used so far, 0 to 1. */
  elapsed: number;
  /** Each hold, with how many ticks it has been broken in a row (0 while met). */
  /** Each hold, with its reading now in words and the module it is about, if any (#120). */
  holds: (HoldProgress & { brokenTicks: number; now: string; moduleId?: ModuleId })[];
  goals: GoalProgress[];
  experiment: ExperimentProgress | null;
  host: HostProgress | null;
  /** A Retainer's terms and lapses (#149): free to end from this tick. */
  retainer: { perOrbit: number; freeFrom: number; free: boolean; lapses: number } | null;
}

/** A hand-written contract, by its id. */
export function contractById(id: ContractId): Contract {
  return CONTRACTS.find((c) => c.id === id) as Contract;
}

/** A news line and the campaign changes from a contract ending. */
export interface ContractEnding {
  text: string;
  money: number;
  publicInterest: number;
  /** Why it failed, in words, for its outcome notice. */
  reason?: string;
  /** Money off developing an unlock, when that was the reward chosen. */
  discount?: { unlock: UnlockId; money: number };
  /** A reward in kind, when that was chosen (#148): supplies, launch credit, crew, a Prototype or a whole module. */
  inKind?: { food?: number; water?: number; launchCredit?: number; crew?: number; equipment?: EquipmentTypeId; module?: ModuleTypeId };
}

/** How a contract ended, kept for its outcome notice. */
export interface ContractOutcome {
  id: number;
  tick: number;
  title: string;
  sponsor: string;
  met: boolean;
  /** Why it failed; null when met. */
  reason: string | null;
  /** $M paid (positive) or charged (negative). */
  money: number;
  /** Points of public interest gained or lost. */
  publicInterest: number;
}

/** Whether a Host contract's visitors or payload are docked and joined, so their holds are judged and their stay counts. */
const hostedAboard = (station: Station, run: ContractRun) => {
  const m = hostedModule(station, run.id);
  return m !== undefined && !m.attachment;
};

function hostProgress(station: Station, run: ContractRun, power: PowerReport): HostProgress | null {
  const host = run.contract.host;
  if (!host || !run.host) return null;
  const m = hostedModule(station, run.id);
  const state = m ? (m.attachment ? "docking" : "staying") : run.host.arrived ? "waiting" : "coming";
  return {
    kind: host.kind,
    state,
    orbitsToArrival: Math.max(0, (run.host.arrives - station.tick) / TICKS_PER_ORBIT),
    heldBy: run.host.heldBy ?? null,
    stayed: run.host.stayed / TICKS_PER_ORBIT,
    stay: host.stay,
    visitors: host.kind === "visitors" ? host.visitors : 0,
    wish: host.kind === "visitors" && host.wish ? { label: holdLabel(host.wish), met: holdReading(station, host.wish, power).met } : null,
    ...(m ? { moduleId: m.id } : {}),
  };
}

export function contractProgress(station: Station, run: ContractRun, power: PowerReport): ContractProgress {
  const contract = run.contract;
  // A Host contract's holds wait for its visitors or payload: nothing is judged until they've docked.
  const waiting = contract.host !== undefined && !hostedAboard(station, run);
  const host = hostedModule(station, run.id)?.id;
  return {
    id: run.id,
    contract,
    ...(run.rewardChoice === undefined ? {} : { rewardChoice: run.rewardChoice }),
    ...(run.complication === undefined ? {} : { complication: run.complication }),
    orbitsLeft: Math.max(0, (run.acceptedTick + contract.orbits * TICKS_PER_ORBIT - station.tick) / TICKS_PER_ORBIT),
    elapsed: Math.min(1, Math.max(0, (station.tick - run.acceptedTick) / (contract.orbits * TICKS_PER_ORBIT))),
    retainer: contract.retainer
      ? {
          perOrbit: contract.retainer.perOrbit,
          freeFrom: run.acceptedTick + contract.orbits * TICKS_PER_ORBIT,
          free: retainerFree(run, station.tick),
          lapses: run.retainer?.lapses ?? 0,
        }
      : null,
    holds: contract.holds.map((hold, i) => {
      const reading = contractHoldReading(station, run.id, hold, power);
      // A Build contract's holds are targets, never broken; a Host contract's wait for its visitors or payload.
      const unjudged = reading.met || contract.work === "build" || waiting;
      return {
        kind: hold.kind,
        label: holdLabel(hold),
        ...reading,
        ...holdNow(station, hold, reading.value, isPayloadHold(hold) ? host : undefined),
        ticksToFail: unjudged ? null : CHALLENGE_LAPSE_TICKS - (run.lapses[i] ?? 0),
        brokenTicks: unjudged ? 0 : (run.lapses[i] ?? 0),
      };
    }),
    goals: contract.goals.map((goal) => goalReading(station, run, goal)),
    experiment: run.experiment && contract.experiment ? experimentProgress(station, power, run.experiment, contract.experiment) : null,
    host: hostProgress(station, run, power),
  };
}

/**
 * The contract limit: the most contracts that can run at once. Two, plus one
 * for every 2 crew aboard, plus 2 with Mission control developed (#143).
 */
export function runningLimit(station: Station): number {
  const missionControl = station.campaign?.developed.includes("mission-control") ?? false;
  return BOARD.limitBase + Math.floor(crewOf(station.modules) / BOARD.crewPerContract) + (missionControl ? BOARD.missionControlContracts : 0);
}

/** Why no more contracts can be accepted: how many are running, and what would raise the limit. */
export function atLimitWords(running: number, developed: readonly UnlockId[]): string {
  const more = developed.includes("mission-control") ? "" : ` Mission control adds ${BOARD.missionControlContracts}.`;
  return `${running} contracts are running, the most at once. Every ${BOARD.crewPerContract} crew aboard raise the limit by one.${more}`;
}

export function acceptContract(station: Station, offerId: number, reward?: number): ContractResult {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const offer = c.board.find((o) => o.offerId === offerId);
  if (!offer) return refuse("no-such-offer", "That offer isn't on the board any more.");
  if (offer.teaser && !canMeet(station, offer.contract)) {
    return refuse("not-yet", `${offer.contract.title} needs a lab: develop and dock one first.`);
  }
  if (c.contracts.length >= runningLimit(station)) return refuse("at-limit", atLimitWords(c.contracts.length, c.developed));
  const busy = breakthroughBusy(c, offer.contract);
  if (busy) return refuse("breakthrough-busy", busy);
  const choices = offer.contract.rewardChoices;
  if (choices && reward !== undefined && (!Number.isInteger(reward) || reward < 0 || reward >= choices.length)) {
    return refuse("no-such-reward", "That isn't one of the rewards on offer.");
  }
  const accepted: ContractRun = {
    id: c.nextContractId,
    // A Host contract waits longer for its sponsor's launch where windows are rarer (#245).
    contract: offer.contract.host && hostWaitOrbits(station) > 0 ? { ...offer.contract, orbits: offer.contract.orbits + hostWaitOrbits(station) } : offer.contract,
    // A choice of reward defaults to its money.
    ...(choices ? { rewardChoice: reward ?? 0 } : {}),
    acceptedTick: station.tick,
    downlinkedAtStart: station.downlinked,
    lapses: offer.contract.holds.map(() => 0),
    ...(offer.contract.retainer ? { retainer: { lapses: 0 } } : {}),
    ...(offer.contract.experiment
      ? { experiment: { rack: null, runTicks: 0, goodTicks: 0, progressTicks: 0, sending: null } }
      : {}),
    // Its sponsor launches its visitors or payload, free, at the next window (#147).
    ...(offer.contract.host ? { host: { arrives: hostArrival(station.tick, launchWindowOrbits(station)), stayed: 0 } } : {}),
  };
  // Its sponsor's launch waits if launches are held now (#314).
  const run = waitForLaunch(station, accepted);
  const taken: CampaignState = {
    ...c,
    board: c.board.filter((o) => o !== offer),
    contracts: [...c.contracts, run],
    nextContractId: c.nextContractId + 1,
    // Its sponsor is met (#145): the Sponsors tab lists it from now on, at its standing.
    standing: offer.contract.sponsor in c.standing ? c.standing : { ...c.standing, [offer.contract.sponsor]: 0 },
  };
  const programme = acceptBreakthrough(taken, offer.contract, station.tick);
  return { ok: true, station: { ...station, campaign: offer.contract.controversial ? controversy(programme, offer.contract, station.tick) : programme } };
}

/**
 * Accepting a Controversial contract (#150): its public interest goes, with
 * news, and every Flagship sponsor met thinks less of the station, by a level.
 */
function controversy(c: CampaignState, k: Contract, tick: number): CampaignState {
  const cost = k.controversial?.publicInterest ?? 0;
  const publicInterest = Math.max(0, c.publicInterest - cost);
  const cast = sponsorsFor(c.seed);
  const flagships = Object.keys(c.standing).filter((name) => sponsorByName(cast, name)?.tier === "flagship");
  let standing = c.standing;
  for (const name of flagships) standing = shiftStanding(standing, name, -1).standing;
  const word = flagships.length > 0 ? ` ${flagships.join(", ")} ${flagships.length === 1 ? "has" : "have"} cooled on the station.` : "";
  return {
    ...c,
    publicInterest,
    standing,
    cooled: [...new Set([...c.cooled, ...flagships])],
    news: [
      ...c.news,
      { tick, text: `The station has taken on “${k.title}” for ${k.sponsor}. The news has not been kind.${word}`, change: publicInterest - c.publicInterest },
    ].slice(-CAMPAIGN_ECONOMY.newsKept),
  };
}

/** Whether a Retainer is past its minimum term, so ending it is free (#149). */
export const retainerFree = (run: Pick<ContractRun, "acceptedTick" | "contract">, tick: number) => tick - run.acceptedTick >= run.contract.orbits * TICKS_PER_ORBIT;

/** Abandoning costs the same as missing it; a Retainer past its minimum term ends freely (#149). */
export function abandonContract(station: Station, contractId: number): ContractResult {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  const left = { ...c, contracts: c.contracts.filter((r) => r !== run) };
  // A retainer past its minimum term ends freely, as met (#149).
  const free = run.contract.retainer && retainerFree(run, station.tick);
  const ending: EndedContract = free
    ? { text: `${run.contract.sponsor}: the retainer “${run.contract.title}” has ended, as agreed.`, money: 0, publicInterest: 0, contract: run.contract, met: true, runId: run.id }
    : { ...missed(run.contract, "abandoned"), contract: run.contract, met: false, runId: run.id, ...(underScrutiny(c, run.contract.sponsor) ? { keepStanding: true } : {}) };
  // Its visitors or payload, if it's hosting any, go home; a programme's step ends the programme.
  const ended = sendHostedHome({ ...station, campaign: endContract(left, ending, station.tick) }, [run.id]);
  const stepped = run.contract.programme ? afterSteps(ended, [ending], capabilityOf(ended)) : ended;
  return { ok: true, station: run.contract.breakthrough ? afterBreakthroughs(stepped, [ending]) : stepped };
}

/** A contract that has ended, and what it pays or costs; `runId` is the running contract's, when it was running. */
export type EndedContract = ContractEnding & { contract: Contract; met: boolean; runId?: number; keepStanding?: boolean };

/** Outcomes kept for notices: enough for several orbits of endings. */
const OUTCOMES_KEPT = 10;

/**
 * Everything that follows when a contract ends, whether it was met, missed,
 * failed its experiment or was abandoned: it pays or charges money (money off
 * an unlock it chose is kept for that unlock, or paid as money if it's already
 * developing or developed) and public interest; the sponsor's standing moves;
 * news and an outcome notice tell the player; and a met contract counts as
 * completed and rests its kind of work off the board for a while. The contract
 * itself must already be off the running list.
 */
export function endContract(c: CampaignState, end: EndedContract, tick: number): CampaignState {
  const k = end.contract;
  const off = end.discount;
  const offAlready = off !== undefined && (c.developed.includes(off.unlock) || c.developing.some((d) => d.id === off.unlock));
  // Paid now: its money, and money off an unlock already under way or done, paid as money (#122).
  const paid = end.money + (off && offAlready ? off.money : 0);
  const money = moneyMoved(c, { source: paid >= 0 ? "payout" : "fee", amount: paid, title: k.title });
  // Its notice and news say what was paid, not money off (#222).
  const text = off && offAlready ? `${k.sponsor}: “${k.title}” is complete. $${paid.toFixed(1)}M paid, as the ${UNLOCKS[off.unlock].name.toLowerCase()} is already ${c.developed.includes(off.unlock) ? "developed" : "under way"}.` : end.text;
  const { interest: publicInterest, moved, full } = moveInterest(c.publicInterest, end.publicInterest);
  // Abandoning a contract for a bloc under Scrutiny costs no Standing (#175).
  const own = end.keepStanding ? { standing: c.standing, news: undefined } : shiftStanding(c.standing, k.sponsor, end.met ? 1 : -1);
  // Rivalry (#173): work for one bloc strains the other's sponsors.
  const rival = end.met ? rivalry({ ...c, standing: own.standing }, k.sponsor) : null;
  const shifted = { standing: rival?.standing ?? own.standing, news: own.news };
  const kind = end.inKind;
  const equipment = kind?.equipment;
  return {
    ...money,
    // Rewards in kind (#148): to the hold, off the next launch, onto the next crew launch, or a module to re-berth.
    ...(kind
      ? {
          // Spread first: the hold's spare parts and extinguishers stay as they were (#211).
          cargo: {
            ...c.cargo,
            food: c.cargo.food + (kind.food ?? 0),
            water: c.cargo.water + (kind.water ?? 0),
            equipment: equipment ? { ...c.cargo.equipment, [equipment]: (c.cargo.equipment[equipment] ?? 0) + 1 } : c.cargo.equipment,
          },
          launchCredit: c.launchCredit + (kind.launchCredit ?? 0),
          // Supplies from Earth set the self-sufficient run back to zero (#242).
          ...((kind.food || kind.water) && c.runSince !== undefined ? { runSince: tick } : {}),
          crewJoining: c.crewJoining + (kind.crew ?? 0),
          ...(kind.module ? { arrivals: [...c.arrivals, { id: c.nextArrivalId, module: kind.module, reberth: true as const }], nextArrivalId: c.nextArrivalId + 1 } : {}),
        }
      : {}),
    publicInterest,
    discounts: off && !offAlready ? [...c.discounts, off] : c.discounts,
    standing: shifted.standing,
    ...(rival && (rival.strained.length > 0 || c.strained) ? { strained: rival.strained } : {}),
    news: [
      ...c.news,
      { tick, text, change: moved, ...(full !== undefined ? { full } : {}) },
      ...(shifted.news ? [{ tick, text: shifted.news, change: 0 }] : []),
      ...(rival?.news ?? []).map((text) => ({ tick, text, change: 0 })),
    ].slice(-CAMPAIGN_ECONOMY.newsKept),
    outcomes: [
      ...c.outcomes,
      { id: c.nextOutcomeId, tick, title: k.title, sponsor: k.sponsor, met: end.met, reason: end.met ? null : (end.reason ?? null), money: paid, publicInterest: moved },
    ].slice(-OUTCOMES_KEPT),
    nextOutcomeId: c.nextOutcomeId + 1,
    ...(end.met
      ? {
          completed: [...c.completed, { id: k.id, kind: k.kind }],
          // A met contract's kind of work rests, so it doesn't come straight back.
          resting: [...c.resting, { contract: templateOf(k), until: tick + BOARD.restOrbits * TICKS_PER_ORBIT }],
        }
      : {}),
  };
}

const terms = (t: ContractTerms, sign: 1 | -1) => ({ money: sign * t.money, publicInterest: sign * t.publicInterest });

/**
 * A met contract's reward, as chosen. A kept payload (a Prototype or a whole
 * module) needs a clean stay, with no hold ever lapsing; otherwise its money
 * is paid instead (#148).
 */
function met(contract: Contract, choice?: number, clean = true): ContractEnding {
  const chosen = choice === undefined ? undefined : contract.rewardChoices?.[choice];
  const done = `${contract.sponsor}: “${contract.title}” is complete.`;
  if (chosen?.kind === "supplies") {
    return { text: `${done} ${chosen.food} kg of food and ${chosen.water} kg of water are in the hold, as chosen.`, money: 0, publicInterest: 0, inKind: { food: chosen.food, water: chosen.water } };
  }
  if (chosen?.kind === "launch") {
    return { text: `${done} $${chosen.credit.toFixed(1)}M off your next launch, as chosen.`, money: 0, publicInterest: 0, inKind: { launchCredit: chosen.credit } };
  }
  if (chosen?.kind === "crew") return { text: `${done} A new crew member will join your next crew launch, as chosen.`, money: 0, publicInterest: 0, inKind: { crew: 1 } };
  if (chosen?.kind === "prototype" || chosen?.kind === "module") {
    const name = chosen.kind === "prototype" ? EQUIPMENT_TYPES[chosen.equipment].name.toLowerCase() : MODULE_TYPES[chosen.module].name.toLowerCase();
    if (!clean) return { text: `${done} The stay wasn't clean, so they keep the ${name}: $${chosen.money.toFixed(1)}M paid instead.`, money: chosen.money, publicInterest: 0 };
    return chosen.kind === "prototype"
      ? { text: `${done} The ${name} is yours to keep: it's in the cargo hold.`, money: 0, publicInterest: 0, inKind: { equipment: chosen.equipment } }
      : {
          text: `${done} The ${name} is yours to keep: re-berth it at a module port with the robotic arm.`,
          money: 0,
          publicInterest: 0,
          inKind: { module: chosen.module },
        };
  }
  if (chosen?.kind === "interest") return { text: `${done} +${chosen.publicInterest} public interest, as chosen.`, money: 0, publicInterest: chosen.publicInterest };
  if (chosen?.kind === "discount") {
    return {
      text: `${done} $${chosen.money.toFixed(1)}M off developing the ${UNLOCKS[chosen.unlock].name.toLowerCase()}, as chosen.`,
      money: 0,
      publicInterest: 0,
      discount: { unlock: chosen.unlock, money: chosen.money },
    };
  }
  const money = chosen?.kind === "money" ? chosen.money : contract.reward.money;
  return { text: `${done} $${money.toFixed(1)}M paid.`, money, publicInterest: contract.reward.publicInterest };
}

function missed(contract: Contract, how: "missed" | "abandoned", reason?: string): ContractEnding {
  return {
    reason: reason ?? how,
    text: `${contract.sponsor}: “${contract.title}” was ${how}. A $${contract.penalty.money.toFixed(1)}M fee is due.`,
    ...terms(contract.penalty, -1),
  };
}

/** What a leaning's bonus is for, in words. */
export const BONUS_WORDS = { speed: "finishing early", quality: "80% quality or better", reliability: "no lapses" } as const;

/**
 * A met contract's ending, with its sponsor's word of thanks (#145), and its
 * leaning bonus if it earned it: met with a quarter of its time left (speed),
 * an experiment at 80% or better (quality), or no hold ever lapsing
 * (reliability).
 */
function metWithBonus(ending: ContractEnding, contract: Contract, run: ContractRun, tick: number, quality?: number): ContractEnding {
  // Controversial work is thanked plainly (#150).
  const thanks = contract.controversial ? CONTRACTOR_VOICE.thanks : contract.tier ? SPONSOR_VOICES[contract.tier].thanks : [];
  const word = thanks.length > 0 ? ` ${thanks[run.id % thanks.length]}` : "";
  const b = contract.bonus;
  const length = contract.orbits * TICKS_PER_ORBIT;
  const earned =
    b &&
    (b.for === "speed"
      ? run.acceptedTick + length - tick >= LEANING.early * length
      : b.for === "quality"
        ? (quality ?? 0) >= LEANING.quality
        : !run.lapsed);
  if (!b || !earned) return { ...ending, text: `${ending.text}${word}` };
  const paid = [b.money > 0 ? `$${b.money.toFixed(1)}M` : "", b.publicInterest > 0 ? `+${b.publicInterest} interest` : ""].filter((w) => w).join(" and ");
  return {
    ...ending,
    text: `${ending.text} ${paid} more for ${BONUS_WORDS[b.for]}.${word}`,
    money: ending.money + b.money,
    publicInterest: ending.publicInterest + b.publicInterest,
  };
}

/** What meeting visitors' wish pays on top of their reward (#147): a quarter of it, to the nearest $0.5M, at least $0.5M. */
export const wishBonus = (contract: Contract): number => Math.max(0.5, Math.round(contract.reward.money * HOSTING.wishBonus * 2) / 2);

/** A visitors' wish met at the end of their stay pays `wishBonus` more (#147). */
function withWish(ending: ContractEnding, contract: Contract, station: Station, power: PowerReport): ContractEnding {
  const host = contract.host;
  if (host?.kind !== "visitors" || !host.wish || !holdReading(station, host.wish, power).met) return ending;
  const bonus = wishBonus(contract);
  return { ...ending, text: `${ending.text} $${bonus.toFixed(1)}M more for “${holdLabel(host.wish)}”, as they wished.`, money: ending.money + bonus };
}

/**
 * One tick of judging every running contract, from the tick's starting state.
 * Returns the contracts still running, and how each finished one ended.
 */
export function judgeContracts(
  before: Station,
  power: PowerReport,
): { running: ContractRun[]; ended: EndedContract[]; complicated: ContractRun[]; paid: { title: string; money: number }[] } {
  const runs = before.campaign?.contracts ?? [];
  const running: ContractRun[] = [];
  const ended: EndedContract[] = [];
  const paid: { title: string; money: number }[] = [];
  const tick = before.tick + 1;
  const results = resultsSending(before, power).byRun;
  for (const run of runs) {
    const contract = run.contract;
    const finish = (ok: boolean, reason?: string) =>
      ended.push({
        ...(ok ? metWithBonus(withWish(met(contract, run.rewardChoice, !run.lapsed), contract, before, power), contract, run, tick) : missed(contract, "missed", reason)),
        contract,
        met: ok,
        runId: run.id,
      });
    if (before.abandoned) {
      finish(false, "the station was abandoned");
      continue;
    }
    const timeUp = tick - run.acceptedTick >= contract.orbits * TICKS_PER_ORBIT;
    if (contract.experiment && run.experiment) {
      const step = stepExperiment(before, power, run.experiment, contract.experiment, timeUp, results.get(run.id) ?? 0);
      if (step.kind === "running") running.push({ ...run, experiment: step.experiment });
      else if (step.kind === "delivered") ended.push({ ...metWithBonus(delivered(contract, step.quality), contract, run, tick, step.quality), contract, met: true, runId: run.id });
      else if (step.kind === "failed") ended.push({ ...failedQuality(contract, step.quality), contract, met: false, runId: run.id });
      else finish(false, step.reason);
      continue;
    }
    if (contract.host && run.host) {
      // A Host contract (#147): judged only while its visitors or payload are docked, until their stay is done.
      const who = contract.host.kind === "visitors" ? "the visitors" : "the payload";
      if (!hostedAboard(before, run)) {
        if (timeUp) finish(false, `${who} never docked for their stay`);
        else running.push(run);
        continue;
      }
      const lapses = contract.holds.map((hold, i) => (contractHoldReading(before, run.id, hold, power).met ? 0 : (run.lapses[i] ?? 0) + 1));
      const broken = contract.holds.findIndex((_, i) => (lapses[i] ?? 0) > CHALLENGE_LAPSE_TICKS);
      const hold = contract.holds[broken];
      if (hold) {
        finish(false, `"${holdLabel(hold)}" broke for too long`);
        continue;
      }
      const stayed = run.host.stayed + 1;
      if (stayed >= contract.host.stay * TICKS_PER_ORBIT) finish(true);
      else if (timeUp) finish(false, `${who}${contract.host.kind === "visitors" ? "'" : "'s"} stay wasn't over in time`);
      else running.push({ ...run, lapses, host: { ...run.host, stayed }, ...(run.lapsed || lapses.some((l) => l > 0) ? { lapsed: true as const } : {}) });
      continue;
    }
    if (contract.retainer && run.retainer) {
      // A Retainer (#149): no end date. Paid each orbit its holds are met; a hold broken past its grace is a lapse.
      const reading = contract.holds.map((hold) => holdReading(before, hold, power).met);
      const counted = contract.holds.map((_, i) => (reading[i] ? 0 : (run.lapses[i] ?? 0) + 1));
      const lapsedNow = counted.some((l) => l > CHALLENGE_LAPSE_TICKS);
      const lapses = run.retainer.lapses + (lapsedNow ? 1 : 0);
      if (lapses >= RETAINER.lapsesToEnd) {
        const inTerm = !retainerFree(run, tick);
        ended.push({
          reason: "it lapsed twice",
          text: `${contract.sponsor} has ended the retainer “${contract.title}”: it lapsed twice.${inTerm ? ` A $${contract.penalty.money.toFixed(1)}M fee is due.` : ""}`,
          ...(inTerm ? terms(contract.penalty, -1) : { money: 0, publicInterest: 0 }),
          contract,
          met: false,
          runId: run.id,
        });
        continue;
      }
      if ((tick - run.acceptedTick) % TICKS_PER_ORBIT === 0 && reading.every((m) => m)) paid.push({ title: contract.title, money: contract.retainer.perOrbit });
      // A lapse counted starts its hold's grace again.
      running.push({ ...run, lapses: lapsedNow ? counted.map(() => 0) : counted, retainer: { lapses }, ...(run.lapsed || counted.some((l) => l > 0) ? { lapsed: true as const } : {}) });
      continue;
    }
    if (contract.work === "build") {
      // A Build contract's holds are targets: met the moment they all hold at once.
      const short = contract.holds.find((hold) => !holdReading(before, hold, power).met);
      if (!short) finish(true);
      else if (timeUp) finish(false, `"${holdLabel(short)}" wasn't done in time`);
      else running.push(run);
      continue;
    }
    const lapses = contract.holds.map((hold, i) => (holdReading(before, hold, power).met ? 0 : (run.lapses[i] ?? 0) + 1));
    const broken = contract.holds.findIndex((_, i) => (lapses[i] ?? 0) > CHALLENGE_LAPSE_TICKS);
    if (broken !== -1) {
      const hold = contract.holds[broken];
      finish(false, hold ? `"${holdLabel(hold)}" broke for too long` : "a hold broke for too long");
      continue;
    }
    const goals = contract.goals.map((goal) => goalReading(before, run, goal));
    const goalsMet = goals.every((g) => g.met);
    const short = goals.find((g) => !g.met);
    // Goals alone end a contract once met; with holds too, it runs its time (#220): the holds are for its length.
    if (contract.goals.length > 0 && goalsMet && contract.holds.length === 0) finish(true);
    else if (timeUp) finish(goalsMet, short ? `"${short.label}" reached only ${short.value.toFixed(1)} of ${short.target} in time` : undefined);
    else running.push({ ...run, lapses, ...(run.lapsed || lapses.some((l) => l > 0) ? { lapsed: true as const } : {}) });
  }
  // A complication comes partway through, and waits for the player; the old terms hold until then.
  const complicated: ContractRun[] = [];
  const now = running.map((run) => {
    if (!complicationDue(run, tick)) return run;
    const next: ContractRun = { ...run, complication: "pending" };
    complicated.push(next);
    return next;
  });
  return { running: now, ended, complicated, paid };
}
