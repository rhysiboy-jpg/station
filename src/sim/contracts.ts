// Contracts: a board of offers drawn from the campaign's seed, refreshed every
// few orbits. An accepted contract runs like a challenge timed from acceptance:
// its holds must last its length (with the same grace), its goals must be met
// within it. Met, it pays; missed or abandoned, it costs. Campaign only.
import { holdLabel, holdReading, goalReading, type GoalProgress, type HoldProgress } from "./challenge";
import {
  BOARD,
  CAMPAIGN_ECONOMY,
  CHALLENGE_LAPSE_TICKS,
  CONTRACTS,
  type Contract,
  type ContractId,
  type ContractTerms,
} from "./content";
import type { PowerReport } from "./power";
import { nextRandom } from "./random";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface Offer {
  offerId: number;
  contract: ContractId;
}

/** An accepted contract in progress. */
export interface ContractRun {
  id: number;
  contract: ContractId;
  acceptedTick: number;
  /** GB already sent when it was accepted, so goals count only what comes after. */
  downlinkedAtStart: number;
  /** Ticks each hold has currently been unmet in a row. */
  lapses: number[];
}

export interface ContractProgress {
  id: number;
  contract: Contract;
  /** Orbits until it ends: holds are met, or goals are missed. */
  orbitsLeft: number;
  holds: HoldProgress[];
  goals: GoalProgress[];
}

export function contractById(id: ContractId): Contract {
  return CONTRACTS.find((c) => c.id === id) as Contract;
}

/** A news line and the campaign changes from a contract ending. */
export interface ContractEnding {
  text: string;
  money: number;
  publicInterest: number;
}

export function contractProgress(station: Station, run: ContractRun, power: PowerReport): ContractProgress {
  const contract = contractById(run.contract);
  return {
    id: run.id,
    contract,
    orbitsLeft: Math.max(0, (run.acceptedTick + contract.orbits * TICKS_PER_ORBIT - station.tick) / TICKS_PER_ORBIT),
    holds: contract.holds.map((hold, i) => {
      const reading = holdReading(station, hold, power);
      return {
        kind: hold.kind,
        label: holdLabel(hold),
        ...reading,
        ticksToFail: reading.met ? null : CHALLENGE_LAPSE_TICKS - (run.lapses[i] ?? 0),
      };
    }),
    goals: contract.goals.map((goal) => goalReading(station, run, goal)),
  };
}

/** Draws a fresh board from the generator, leaving out contracts already running. */
export function drawBoard(
  random: number,
  nextOfferId: number,
  running: ContractId[],
  first = false,
): { board: Offer[]; random: number; nextOfferId: number } {
  let state = random;
  const draw = () => {
    const r = nextRandom(state);
    state = r.state;
    return r.value;
  };
  const pool: ContractId[] = CONTRACTS.map((c) => c.id).filter((id) => !running.includes(id));
  const picked: ContractId[] = [];
  if (first) {
    for (const c of CONTRACTS) if ("starter" in c && c.starter && pool.includes(c.id)) picked.push(c.id);
  }
  const count = BOARD.min + Math.floor(draw() * (BOARD.max - BOARD.min + 1));
  const rest = pool.filter((id) => !picked.includes(id));
  while (picked.length < count && rest.length > 0) {
    const [id] = rest.splice(Math.floor(draw() * rest.length), 1);
    picked.push(id as ContractId);
  }
  const board = picked.map((contract, i) => ({ offerId: nextOfferId + i, contract }));
  return { board, random: state, nextOfferId: nextOfferId + picked.length };
}

export type ContractRejection = "sandbox" | "no-such-offer" | "no-such-contract";
type Result = { ok: true; station: Station } | { ok: false; reason: ContractRejection; message: string };
const refuse = (reason: ContractRejection, message: string): Result => ({ ok: false, reason, message });

export function acceptContract(station: Station, offerId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const offer = c.board.find((o) => o.offerId === offerId);
  if (!offer) return refuse("no-such-offer", "That offer isn't on the board any more.");
  const run: ContractRun = {
    id: c.nextContractId,
    contract: offer.contract,
    acceptedTick: station.tick,
    downlinkedAtStart: station.downlinked,
    lapses: contractById(offer.contract).holds.map(() => 0),
  };
  return {
    ok: true,
    station: {
      ...station,
      campaign: { ...c, board: c.board.filter((o) => o !== offer), contracts: [...c.contracts, run], nextContractId: c.nextContractId + 1 },
    },
  };
}

/** Abandoning costs the same as missing it. */
export function abandonContract(station: Station, contractId: number): Result {
  const c = station.campaign;
  if (!c) return refuse("sandbox", "Contracts are part of the campaign.");
  const run = c.contracts.find((r) => r.id === contractId);
  if (!run) return refuse("no-such-contract", "There's no such contract running.");
  const ending = missed(contractById(run.contract), "abandoned");
  const clamp = (p: number) => Math.min(CAMPAIGN_ECONOMY.publicInterest.max, Math.max(0, p));
  const publicInterest = clamp(c.publicInterest + ending.publicInterest);
  return {
    ok: true,
    station: {
      ...station,
      campaign: {
        ...c,
        money: c.money + ending.money,
        publicInterest,
        contracts: c.contracts.filter((r) => r !== run),
        news: [...c.news, { tick: station.tick, text: ending.text, change: publicInterest - c.publicInterest }].slice(-CAMPAIGN_ECONOMY.newsKept),
      },
    },
  };
}

const terms = (t: ContractTerms, sign: 1 | -1) => ({ money: sign * t.money, publicInterest: sign * t.publicInterest });

function met(contract: Contract): ContractEnding {
  return {
    text: `${contract.sponsor}: “${contract.title}” is complete. $${contract.reward.money.toFixed(1)}M paid.`,
    ...terms(contract.reward, 1),
  };
}

function missed(contract: Contract, how: "missed" | "abandoned"): ContractEnding {
  return {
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
): { running: ContractRun[]; ended: (ContractEnding & { contract: ContractId; met: boolean })[] } {
  const runs = before.campaign?.contracts ?? [];
  const running: ContractRun[] = [];
  const ended: (ContractEnding & { contract: ContractId; met: boolean })[] = [];
  const tick = before.tick + 1;
  for (const run of runs) {
    const contract = contractById(run.contract);
    const finish = (ok: boolean) => ended.push({ ...(ok ? met(contract) : missed(contract, "missed")), contract: run.contract, met: ok });
    if (before.abandoned) {
      finish(false);
      continue;
    }
    const lapses = contract.holds.map((hold, i) => (holdReading(before, hold, power).met ? 0 : (run.lapses[i] ?? 0) + 1));
    if (lapses.some((lapse) => lapse > CHALLENGE_LAPSE_TICKS)) {
      finish(false);
      continue;
    }
    const goalsMet = contract.goals.every((goal) => goalReading(before, run, goal).met);
    const timeUp = tick - run.acceptedTick >= contract.orbits * TICKS_PER_ORBIT;
    if (contract.goals.length > 0 && goalsMet) finish(true);
    else if (timeUp) finish(goalsMet);
    else running.push({ ...run, lapses });
  }
  return { running, ended };
}
