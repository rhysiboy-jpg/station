// Contracts: a board of offers drawn from the campaign's seed, refreshed every
// few orbits. An accepted contract runs like a challenge timed from acceptance:
// its holds must last its length (with the same grace), its goals must be met
// within it. Met, it pays; missed or abandoned, it costs. Campaign only.
import { moneyMoved } from "./money";
import { holdLabel, holdNow, holdReading, goalReading, type GoalProgress, type HoldProgress } from "./challenge";
import {
  STANDING,
  BOARD,
  CAMPAIGN_ECONOMY,
  CHALLENGE_LAPSE_TICKS,
  CONTRACTS,
  EQUIPMENT_TYPES,
  EXPERIMENT_PASS,
  NOMINAL_TEMPERATURE,
  RACKS_PER_CREW,
  UNLOCKS,
  type Experiment,
  type Contract,
  type ContractId,
  type ContractTerms,
  type UnlockId,
  type Complication,
  type Goal,
  type RewardChoice,
} from "./content";
import { crewTending } from "./jobs";
import type { PowerReport } from "./power";
import { capabilityOf, generateContract, needsLab, sponsorsFor, starters, storiesFor, templateOf, templatesFor } from "./generator";
import { nextRandom } from "./random";
import type { ContractTemplate } from "./templates";
import type { CampaignState } from "./campaign";
import type { ModuleId, Station } from "./station";
import { SECONDS_PER_TICK, TICKS_PER_ORBIT } from "./time";

const TICKS_PER_HOUR = 3600 / SECONDS_PER_TICK;

export interface Offer {
  offerId: number;
  /** The contract itself, carried in full (not an id into a fixed list), so contracts can be generated. */
  contract: Contract;
  /** A contract the station can't meet yet, shown greyed to say what it opens up. It can't be accepted. */
  teaser?: boolean;
}

/**
 * Whether the station could meet a contract with what it has or can order:
 * an experiment needs a lab, joined, docking, waiting to dock or on a launch.
 * Everything else can be ordered.
 */
export function canMeet(station: Station, contract: Contract): boolean {
  if (!contract.experiment) return true;
  const c = station.campaign;
  return (
    station.modules.some((m) => m.type === "lab") ||
    (c?.arrivals.some((a) => a.module === "lab") ?? false) ||
    (c?.launches.some((l) => l.manifest.module === "lab") ?? false)
  );
}

/** What a contract still needs before it can be met, in words, for a teaser. */
export const needsOf = (contract: Contract): string => (contract.experiment ? "Needs a lab" : "");

/** Where an experiment runs: a lab rack's slot. */
export interface RackRef {
  moduleId: ModuleId;
  slot: number;
}

/** A research contract's experiment, as it runs. */
export interface ExperimentRun {
  /** The rack it's assigned to, or null while unassigned or paused. */
  rack: RackRef | null;
  /** Ticks assigned to a rack: the quality's denominator. */
  runTicks: number;
  /** Ticks in which every condition held. */
  goodTicks: number;
  /** Ticks the rack was working on it (powered and tended). */
  progressTicks: number;
  /** Once passed: GB sent when it finished, so delivery counts only what comes after. */
  downlinkedAtFinish: number | null;
}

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
}

export type ComplicationState = "pending" | "taken" | "refused";

export interface ExperimentProgress {
  rack: RackRef | null;
  rackHours: number;
  hoursDone: number;
  /** Share of run time with every condition held, or null before it has run. */
  quality: number | null;
  /** Unassigned; running; waiting (assigned, but the rack isn't working); sending (passed, data on its way). */
  stage: "unassigned" | "running" | "waiting" | "sending";
  conditions: { powered: boolean; tended: boolean; temperature: { value: number; min: number; max: number; met: boolean } };
  dataSent: number;
  dataGB: number;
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
}

/** Whether a rack is powered and tended now, and its lab's temperature against a band. */
function rackConditions(station: Station, power: PowerReport, rack: RackRef | null, e: Experiment) {
  const module = rack && station.modules.find((m) => m.id === rack.moduleId);
  const value = module ? (station.temperature[module.id] ?? NOMINAL_TEMPERATURE) : NOMINAL_TEMPERATURE;
  const temperature = { value, min: e.minC, max: e.maxC, met: value >= e.minC && value <= e.maxC };
  if (!module || !rack || module.slots[rack.slot] !== "lab-rack") return { powered: false, tended: false, temperature };
  const running = power.modules[module.id]?.running.slots ?? [];
  const powered = running[rack.slot] === true;
  // Crew tend a module's working racks in slot order (as data does).
  const before = module.slots.filter((s, i) => i < rack.slot && s === "lab-rack" && running[i]).length;
  const tended = powered && before < crewTending(station, module) * RACKS_PER_CREW;
  return { powered, tended, temperature };
}

function experimentProgress(station: Station, power: PowerReport, run: ExperimentRun, e: Experiment): ExperimentProgress {
  const conditions = rackConditions(station, power, run.rack, e);
  const sending = run.downlinkedAtFinish !== null;
  return {
    rack: run.rack,
    rackHours: e.rackHours,
    hoursDone: run.progressTicks / TICKS_PER_HOUR,
    quality: run.runTicks > 0 ? run.goodTicks / run.runTicks : null,
    stage: sending ? "sending" : !run.rack ? "unassigned" : conditions.powered && conditions.tended ? "running" : "waiting",
    conditions,
    dataSent: sending ? Math.max(0, station.downlinked - (run.downlinkedAtFinish ?? 0)) : 0,
    dataGB: e.dataGB,
  };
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

export function contractProgress(station: Station, run: ContractRun, power: PowerReport): ContractProgress {
  const contract = run.contract;
  return {
    id: run.id,
    contract,
    ...(run.rewardChoice === undefined ? {} : { rewardChoice: run.rewardChoice }),
    ...(run.complication === undefined ? {} : { complication: run.complication }),
    orbitsLeft: Math.max(0, (run.acceptedTick + contract.orbits * TICKS_PER_ORBIT - station.tick) / TICKS_PER_ORBIT),
    elapsed: Math.min(1, Math.max(0, (station.tick - run.acceptedTick) / (contract.orbits * TICKS_PER_ORBIT))),
    holds: contract.holds.map((hold, i) => {
      const reading = holdReading(station, hold, power);
      return {
        kind: hold.kind,
        label: holdLabel(hold),
        ...reading,
        ...holdNow(station, hold, reading.value),
        ticksToFail: reading.met ? null : CHALLENGE_LAPSE_TICKS - (run.lapses[i] ?? 0),
        brokenTicks: reading.met ? 0 : (run.lapses[i] ?? 0),
      };
    }),
    goals: contract.goals.map((goal) => goalReading(station, run, goal)),
    experiment: run.experiment && contract.experiment ? experimentProgress(station, power, run.experiment, contract.experiment) : null,
  };
}

/**
 * How a board is filled: the campaign's first (with the starters), a fresh
 * board for a new chapter, or an orbit's one new offer, keeping what's there.
 */
export type BoardFill = "first" | "fresh" | "orbit";

/**
 * Fills the contract board for the station as it is, by one set of rules: no
 * two offers of one kind of work or one title; nothing running or resting;
 * about one offer in four a story contract; the rest generated from templates
 * the station could meet. A fresh board fills to 3 to 4 and adds a teaser it
 * can't meet yet. An orbit keeps the board, makes a teaser it can now meet a
 * full offer, adds one new offer, drops the oldest untaken one past a full
 * board of 4, and adds a teaser if none is showing (#123). `chapter` is the
 * campaign's, unless a new chapter is starting.
 */
export function fillBoard(station: Station, how: BoardFill, chapter?: number): Pick<CampaignState, "board" | "random" | "nextOfferId"> {
  const c = station.campaign as CampaignState;
  const ch = chapter ?? c.chapter;
  let state = c.random;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const cap = capabilityOf(station);
  const cast = sponsorsFor(c.seed);
  // Running or resting: left off the board.
  const away = new Set([...c.contracts.map((r) => templateOf(r.contract)), ...c.resting.map((r) => r.contract)]);
  let serial = c.nextOfferId;
  const board: Offer[] =
    how === "orbit"
      ? c.board.map((o) => {
          if (!o.teaser || !canMeet(station, o.contract)) return o;
          const { teaser: _no, ...offer } = o;
          return offer;
        })
      : [];
  const offer = (contract: Contract, teaser = false) => {
    board.push({ offerId: serial, contract, ...(teaser ? { teaser: true } : {}) });
    serial += 1;
  };
  if (how === "first") for (const k of starters()) if (!away.has(k.id)) offer(k);

  const offers = () => board.filter((o) => !o.teaser).length;
  const upTo = how === "orbit" ? offers() + 1 : BOARD.min + Math.floor(draw() * (BOARD.max - BOARD.min + 1));
  const open = templatesFor(ch).filter((t) => !away.has(t.id));
  const templates = open.filter((t) => !needsLab(t) || cap.lab);
  const stories = storiesFor(ch).filter((k) => !away.has(k.id) && canMeet(station, k));
  takeOut(board, templates, stories);
  while (offers() < upTo && (templates.length > 0 || stories.length > 0)) {
    // About one offer in four is a hand-written story contract.
    if (stories.length > 0 && (draw() < BOARD.storyShare || templates.length === 0)) {
      const [k] = stories.splice(Math.floor(draw() * stories.length), 1);
      if (k) offer(k);
    } else {
      const [t] = templates.splice(Math.floor(draw() * templates.length), 1);
      if (t) offer(retitled(generateContract(t, cap, cast, draw, serial), t, board));
    }
    takeOut(board, templates, stories);
  }
  // Past a full board, the oldest offer not taken drops off; teasers aren't counted.
  while (offers() > BOARD.max) {
    const oldest = board.reduce<Offer | undefined>((a, o) => (o.teaser || (a && a.offerId < o.offerId) ? a : o), undefined);
    board.splice(board.indexOf(oldest as Offer), 1);
  }
  // The board shows one it can't meet yet, as a teaser of what's to come.
  if (!board.some((o) => o.teaser)) {
    const out = open.filter((t) => needsLab(t) && !cap.lab && !board.some((o) => templateOf(o.contract) === t.id));
    for (let n = 0; n < BOARD.teasers && out.length > 0; n++) {
      const [t] = out.splice(Math.floor(draw() * out.length), 1);
      if (t) offer(retitled(generateContract(t, { ...cap, lab: true }, cast, draw, serial), t, board), true);
    }
  }
  return { board, random: state, nextOfferId: serial };
}

/**
 * A generated contract whose title is already on the board (a story contract
 * can share one with a template) takes another of its template's titles.
 */
function retitled(contract: Contract, template: ContractTemplate, board: Offer[]): Contract {
  const taken = new Set(board.map((o) => o.contract.title));
  if (!taken.has(contract.title)) return contract;
  const title = template.titles.find((t) => !taken.has(t));
  return title ? { ...contract, title } : contract;
}

/**
 * Leaves out of the pools what the board already has: a story contract and a
 * template can be the same kind of work, sharing a key; nor a story contract
 * whose title is already there.
 */
function takeOut(board: Offer[], templates: { id: string }[], stories: Contract[]): void {
  const keys = new Set(board.map((o) => templateOf(o.contract)));
  const titles = new Set(board.map((o) => o.contract.title));
  for (const list of [templates, stories] as { id: string }[][]) {
    for (let i = list.length - 1; i >= 0; i--) if (keys.has((list[i] as { id: string }).id)) list.splice(i, 1);
  }
  for (let i = stories.length - 1; i >= 0; i--) if (titles.has((stories[i] as Contract).title)) stories.splice(i, 1);
}

export type ContractRejection = "sandbox" | "at-limit" | "not-yet" | "no-such-reward" | "no-complication" | "no-such-offer" | "no-such-contract" | "no-experiment" | "not-a-rack" | "not-in-lab" | "rack-busy";
type Result = { ok: true; station: Station } | { ok: false; reason: ContractRejection; message: string };
const refuse = (reason: ContractRejection, message: string): Result => ({ ok: false, reason, message });

/** Most contracts that can run at once: more with Mission control developed (#123). */
export function runningLimit(c: Pick<CampaignState, "developed">): number {
  return c.developed.includes("mission-control") ? BOARD.runningWithMissionControl : BOARD.running;
}

export function acceptContract(station: Station, offerId: number, reward?: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const offer = c.board.find((o) => o.offerId === offerId);
  if (!offer) return refuse("no-such-offer", "That offer isn't on the board any more.");
  if (offer.teaser && !canMeet(station, offer.contract)) {
    return refuse("not-yet", `${offer.contract.title} needs a lab: develop and dock one first.`);
  }
  const limit = runningLimit(c);
  if (c.contracts.length >= limit) {
    const more = limit < BOARD.runningWithMissionControl ? ` Mission control raises the limit to ${BOARD.runningWithMissionControl}.` : "";
    return refuse("at-limit", `${c.contracts.length} contracts are running, the most at once.${more}`);
  }
  const choices = offer.contract.rewardChoices;
  if (choices && reward !== undefined && (!Number.isInteger(reward) || reward < 0 || reward >= choices.length)) {
    return refuse("no-such-reward", "That isn't one of the rewards on offer.");
  }
  const run: ContractRun = {
    id: c.nextContractId,
    contract: offer.contract,
    // A choice of reward defaults to its money.
    ...(choices ? { rewardChoice: reward ?? 0 } : {}),
    acceptedTick: station.tick,
    downlinkedAtStart: station.downlinked,
    lapses: offer.contract.holds.map(() => 0),
    ...(offer.contract.experiment
      ? { experiment: { rack: null, runTicks: 0, goodTicks: 0, progressTicks: 0, downlinkedAtFinish: null } }
      : {}),
  };
  return {
    ok: true,
    station: {
      ...station,
      campaign: { ...c, board: c.board.filter((o) => o !== offer), contracts: [...c.contracts, run], nextContractId: c.nextContractId + 1 },
    },
  };
}

/** Puts a research contract's experiment in a lab rack, moves it, or pauses it (null), keeping its progress. */
export function assignExperiment(station: Station, contractId: number, rack: RackRef | null): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Experiments are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  if (!run.experiment || run.experiment.downlinkedAtFinish !== null) return refuse("no-experiment", "That contract has no experiment left to run.");
  if (rack) {
    const module = station.modules.find((m) => m.id === rack.moduleId);
    if (!module || module.slots[rack.slot] !== "lab-rack") return refuse("not-a-rack", `An experiment runs in a ${EQUIPMENT_TYPES["lab-rack"].name.toLowerCase()}.`);
    if (module.type !== "lab") return refuse("not-in-lab", "Experiments run in lab racks fitted in a lab.");
    const busy = c.contracts.some((r) => r !== run && r.experiment?.rack?.moduleId === rack.moduleId && r.experiment.rack.slot === rack.slot);
    if (busy) return refuse("rack-busy", "That rack is already running another experiment.");
  }
  const experiment = { ...run.experiment, rack };
  return { ok: true, station: { ...station, campaign: { ...c, contracts: c.contracts.map((r) => (r === run ? { ...r, experiment } : r)) } } };
}

/** Abandoning costs the same as missing it. */
/**
 * Answers a contract's complication: take the new terms (longer, tighter, or
 * more to send, for more pay), or carry on with the old.
 */
export function decideComplication(station: Station, contractId: number, take: boolean): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  const comp = run.contract.complication;
  if (!comp || run.complication !== "pending") return refuse("no-complication", "That contract has no change waiting for an answer.");
  const next: ContractRun = take
    ? { ...run, complication: "taken", contract: withComplication(station, run, comp) }
    : { ...run, complication: "refused" };
  const k = run.contract;
  return {
    ok: true,
    station: {
      ...station,
      campaign: {
        ...c,
        contracts: c.contracts.map((r) => (r === run ? next : r)),
        news: [...c.news, { tick: station.tick, text: `${k.sponsor}: “${k.title}” ${take ? "takes on the new terms" : "carries on as agreed"}.`, change: 0 }].slice(
          -CAMPAIGN_ECONOMY.newsKept,
        ),
      },
    },
  };
}

/** A contract with its complication's new terms, and more pay. */
function withComplication(station: Station, run: ContractRun, comp: Complication): Contract {
  const k = run.contract;
  const goals: Goal[] = [...k.goals];
  if (comp.downlinkGB !== undefined) {
    const i = goals.findIndex((g) => g.kind === "downlinked");
    const sent = station.downlinked - run.downlinkedAtStart;
    const goal = goals[i];
    if (goal) goals[i] = { ...goal, atLeast: goal.atLeast + comp.downlinkGB };
    else goals.push({ kind: "downlinked", atLeast: Math.round((sent + comp.downlinkGB) * 10) / 10 });
  }
  const extra = comp.reward;
  return {
    ...k,
    orbits: k.orbits + comp.orbits,
    holds: comp.hold ? k.holds.map((h) => (h.kind === comp.hold?.kind ? comp.hold : h)) : k.holds,
    goals,
    ...(k.experiment && comp.rackHours ? { experiment: { ...k.experiment, rackHours: k.experiment.rackHours + comp.rackHours } } : {}),
    reward: { money: k.reward.money + extra.money, publicInterest: k.reward.publicInterest + extra.publicInterest },
    // A choice of reward grows with it: more money, more interest, or more off the unlock.
    ...(k.rewardChoices
      ? {
          rewardChoices: k.rewardChoices.map((r): RewardChoice => {
            if (r.kind === "money") return { ...r, money: r.money + extra.money };
            if (r.kind === "interest") return { ...r, publicInterest: r.publicInterest + Math.max(1, Math.round(extra.money / 2)) };
            return { ...r, money: Math.min(UNLOCKS[r.unlock].price, r.money + extra.money) };
          }),
        }
      : {}),
  };
}

/** Whether a run's complication comes this tick: it has one, it hasn't come, and the contract is far enough through. */
function complicationDue(run: ContractRun, tick: number): boolean {
  const comp = run.contract.complication;
  return comp !== undefined && run.complication === undefined && tick - run.acceptedTick >= comp.at * run.contract.orbits * TICKS_PER_ORBIT;
}

/**
 * Standing with a sponsor moved a level up or down, within new to favoured,
 * and news when it changes.
 */
export function shiftStanding(standing: Record<string, number>, sponsor: string, by: 1 | -1): { standing: Record<string, number>; news: string | null } {
  const was = standing[sponsor] ?? 0;
  const now = Math.min(STANDING.levels.length - 1, Math.max(0, was + by));
  if (now === was) return { standing, news: null };
  return {
    standing: { ...standing, [sponsor]: now },
    news: now > was ? `${sponsor} now counts the station as ${STANDING.levels[now]}: bigger offers, better paid.` : `${sponsor} trusts the station less after that.`,
  };
}

export function abandonContract(station: Station, contractId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  const left = { ...c, contracts: c.contracts.filter((r) => r !== run) };
  return { ok: true, station: { ...station, campaign: endContract(left, { ...missed(run.contract, "abandoned"), contract: run.contract, met: false }, station.tick) } };
}

/** A contract that has ended, and what it pays or costs. */
export type EndedContract = ContractEnding & { contract: Contract; met: boolean };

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
  const publicInterest = Math.min(CAMPAIGN_ECONOMY.publicInterest.max, Math.max(0, c.publicInterest + end.publicInterest));
  const moved = publicInterest - c.publicInterest;
  const shifted = shiftStanding(c.standing, k.sponsor, end.met ? 1 : -1);
  return {
    ...money,
    publicInterest,
    discounts: off && !offAlready ? [...c.discounts, off] : c.discounts,
    standing: shifted.standing,
    news: [
      ...c.news,
      { tick, text: end.text, change: moved },
      ...(shifted.news ? [{ tick, text: shifted.news, change: 0 }] : []),
    ].slice(-CAMPAIGN_ECONOMY.newsKept),
    outcomes: [
      ...c.outcomes,
      { id: c.nextOutcomeId, tick, title: k.title, sponsor: k.sponsor, met: end.met, reason: end.met ? null : (end.reason ?? null), money: end.money, publicInterest: moved },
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

function met(contract: Contract, choice?: number): ContractEnding {
  const chosen = choice === undefined ? undefined : contract.rewardChoices?.[choice];
  const done = `${contract.sponsor}: “${contract.title}” is complete.`;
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

/** A passed experiment's reward scales with its quality. */
function delivered(contract: Contract, quality: number): ContractEnding {
  const money = contract.reward.money * quality;
  return {
    text: `${contract.sponsor}: “${contract.title}” is delivered at ${Math.round(quality * 100)}% quality. $${money.toFixed(1)}M paid.`,
    money,
    publicInterest: contract.reward.publicInterest * quality,
  };
}

function failedQuality(contract: Contract, quality: number): ContractEnding {
  return {
    text: `${contract.sponsor}: “${contract.title}” failed at ${Math.round(quality * 100)}% quality, below the ${Math.round(EXPERIMENT_PASS * 100)}% it needed.`,
    reason: `its quality was ${Math.round(quality * 100)}%, below the ${Math.round(EXPERIMENT_PASS * 100)}% it needed`,
    ...terms(contract.penalty, -1),
  };
}

function missed(contract: Contract, how: "missed" | "abandoned", reason?: string): ContractEnding {
  return {
    reason: reason ?? how,
    text: `${contract.sponsor}: “${contract.title}” was ${how}. A $${contract.penalty.money.toFixed(1)}M fee is due.`,
    ...terms(contract.penalty, -1),
  };
}

/**
 * One tick of judging every running contract, from the tick's starting state.
 * Returns the contracts still running, and how each finished one ended.
 */
export function judgeContracts(
  before: Station,
  power: PowerReport,
): { running: ContractRun[]; ended: EndedContract[]; complicated: ContractRun[] } {
  const runs = before.campaign?.contracts ?? [];
  const running: ContractRun[] = [];
  const ended: EndedContract[] = [];
  const tick = before.tick + 1;
  for (const run of runs) {
    const contract = run.contract;
    const finish = (ok: boolean, reason?: string) =>
      ended.push({ ...(ok ? met(contract, run.rewardChoice) : missed(contract, "missed", reason)), contract, met: ok });
    if (before.abandoned) {
      finish(false, "the station was abandoned");
      continue;
    }
    const timeUp = tick - run.acceptedTick >= contract.orbits * TICKS_PER_ORBIT;
    if (contract.experiment && run.experiment) {
      const e = run.experiment;
      const quality = e.runTicks > 0 ? e.goodTicks / e.runTicks : 0;
      if (e.downlinkedAtFinish !== null) {
        if (before.downlinked - e.downlinkedAtFinish >= contract.experiment.dataGB) {
          ended.push({ ...delivered(contract, quality), contract, met: true });
        } else if (timeUp) finish(false, "its results didn't reach Earth in time");
        else running.push(run);
        continue;
      }
      let next = e;
      if (e.rack) {
        const at = rackConditions(before, power, e.rack, contract.experiment);
        const working = at.powered && at.tended;
        next = {
          ...e,
          runTicks: e.runTicks + 1,
          progressTicks: e.progressTicks + (working ? 1 : 0),
          goodTicks: e.goodTicks + (working && at.temperature.met ? 1 : 0),
        };
      }
      if (next.progressTicks >= contract.experiment.rackHours * TICKS_PER_HOUR) {
        const q = next.goodTicks / next.runTicks;
        if (q < EXPERIMENT_PASS) {
          ended.push({ ...failedQuality(contract, q), contract, met: false });
          continue;
        }
        next = { ...next, rack: null, downlinkedAtFinish: before.downlinked };
      } else if (timeUp) {
        finish(false, "the experiment didn't finish in time");
        continue;
      }
      running.push({ ...run, experiment: next });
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
    if (contract.goals.length > 0 && goalsMet) finish(true);
    else if (timeUp) finish(goalsMet, short ? `"${short.label}" reached only ${short.value.toFixed(1)} of ${short.target} in time` : undefined);
    else running.push({ ...run, lapses });
  }
  // A complication comes partway through, and waits for the player; the old terms hold until then.
  const complicated: ContractRun[] = [];
  const now = running.map((run) => {
    if (!complicationDue(run, tick)) return run;
    const next: ContractRun = { ...run, complication: "pending" };
    complicated.push(next);
    return next;
  });
  return { running: now, ended, complicated };
}
