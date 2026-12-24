// Complications: a change partway through a contract (an extension, a tighter
// demand, an urgent add-on), offered as a choice. Campaign only.
import { CAMPAIGN_ECONOMY, UNLOCKS, type Complication, type Contract, type Goal, type RewardChoice } from "./content";
import { refuse, type ContractResult } from "./contractResult";
import type { ContractRun } from "./contracts";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export type ComplicationState = "pending" | "taken" | "refused";

/**
 * Answers a contract's complication: take the new terms (longer, tighter, or
 * more to send, for more pay), or carry on with the old.
 */
export function decideComplication(station: Station, contractId: number, take: boolean): ContractResult {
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
    // A longer stay for a Host contract's visitors or payload (#147).
    ...(k.host && comp.orbits > 0 ? { host: { ...k.host, stay: k.host.stay + comp.orbits } } : {}),
    reward: { money: k.reward.money + extra.money, publicInterest: k.reward.publicInterest + extra.publicInterest },
    // A choice of reward grows with it: more money, more interest, or more off the unlock.
    ...(k.rewardChoices
      ? {
          rewardChoices: k.rewardChoices.map((r): RewardChoice => {
            if (r.kind === "money") return { ...r, money: r.money + extra.money };
            if (r.kind === "interest") return { ...r, publicInterest: r.publicInterest + Math.max(1, Math.round(extra.money / 2)) };
            if (r.kind === "discount") return { ...r, money: Math.min(UNLOCKS[r.unlock].price, r.money + extra.money) };
            // A kept payload's money, paid if the stay isn't clean, grows too; things in kind stay as they are.
            if (r.kind === "prototype" || r.kind === "module") return { ...r, money: r.money + extra.money };
            return r;
          }),
        }
      : {}),
  };
}

/**
 * Whether a run's complication comes this tick: it has one, it hasn't come, and the contract is far enough
 * through. Never once its experiment has passed and is sending its results (#220): there's no lab work left
 * to change.
 */
export function complicationDue(run: ContractRun, tick: number): boolean {
  const comp = run.contract.complication;
  if (run.experiment && run.experiment.sending !== null) return false;
  return comp !== undefined && run.complication === undefined && tick - run.acceptedTick >= comp.at * run.contract.orbits * TICKS_PER_ORBIT;
}
