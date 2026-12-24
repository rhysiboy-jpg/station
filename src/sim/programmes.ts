// Programmes (#149): 2 to 4 linked contracts of different kinds of work from
// one story sponsor. The first step is offered like a story contract; each met
// step brings the next onto the board, waiting PROGRAMME.waitOrbits and never
// withdrawn as the oldest. Letting it expire, or failing a step, ends the
// programme; the last step met pays its bonus and raises standing a further
// level. Also here: the board's offers that run out (a rush offer, a
// programme's next step). Campaign only.
import { moveInterest } from "./interest";
import { PROGRAMME, PROGRAMMES, STORY_SPONSORS, CAMPAIGN_ECONOMY, type Contract, type ProgrammeId } from "./content";
import { generateContract, type Capability, type Sponsor } from "./generator";
import { eraPaid } from "./eras";
import { moneyMoved } from "./money";
import { randomStream } from "./random";
import { shiftStanding } from "./standing";
import { CONTRACT_TEMPLATES, type ContractTemplate } from "./templates";
import type { CampaignState } from "./campaign";
import type { EndedContract } from "./contracts";
import type { Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

/** A programme under way: the step offered or running now, from 0. */
export interface ProgrammeRun {
  id: ProgrammeId;
  step: number;
}

const templateById = (id: string) => CONTRACT_TEMPLATES.find((t) => t.id === id) as ContractTemplate;

/** A programme's step `step`'s template. */
export const stepTemplate = (id: ProgrammeId, step: number): ContractTemplate => templateById(PROGRAMMES[id].steps[step] as string);

/**
 * A programme's step as a contract, from its sponsor, sized for the station.
 * Drawn from its own stream (from the campaign's seed and the serial), so
 * offering it leaves the board's draws as they were.
 */
export function programmeStep(id: ProgrammeId, step: number, cap: Capability, seed: number, serial: number): Contract {
  const p = PROGRAMMES[id];
  const template = stepTemplate(id, step);
  const leaning = STORY_SPONSORS[p.sponsor] ?? { tier: "local" as const, works: [], rewards: "reliability" as const };
  const cast: Sponsor[] = [{ kind: template.sponsor, tier: leaning.tier, first: p.sponsor, last: "", works: leaning.works, rewards: leaning.rewards }];
  // Its sponsor's tier was open for the first step; later steps aren't withdrawn if public interest falls.
  const { trade: _trade, ...plain } = template;
  const k = generateContract(plain, { ...cap, publicInterest: Infinity }, cast, randomStream(seed * 7919 + serial).draw, serial);
  return { ...k, programme: { id, step } };
}

/** The programme's name and step, in words: "Meridian Link, step 2 of 3". */
export function programmeWords(k: Contract): string | null {
  if (!k.programme) return null;
  const p = PROGRAMMES[k.programme.id];
  return `${p.name}, step ${k.programme.step + 1} of ${p.steps.length}`;
}

const news = (c: CampaignState, tick: number, text: string, change = 0, full?: number): CampaignState["news"] =>
  [...c.news, { tick, text, change, ...(full !== undefined ? { full } : {}) }].slice(-CAMPAIGN_ECONOMY.newsKept);

/** The programme ends without finishing, with news. */
function ended(c: CampaignState, id: ProgrammeId, tick: number, why: string): CampaignState {
  return {
    ...c,
    programmes: c.programmes.filter((r) => r.id !== id),
    programmesEnded: [...c.programmesEnded, id],
    news: news(c, tick, `${PROGRAMMES[id].sponsor}'s programme “${PROGRAMMES[id].name}” has ended: ${why}.`),
  };
}

/**
 * After contracts end: a met programme step brings the next onto the board,
 * or, if it was the last, pays the programme's bonus and raises standing; a
 * failed or abandoned step ends the programme.
 */
export function afterSteps(station: Station, endings: readonly EndedContract[], cap: Capability): Station {
  let c = station.campaign;
  if (!c) return station;
  const tick = station.tick;
  for (const end of endings) {
    const step = end.contract.programme;
    if (!step) continue;
    const p = PROGRAMMES[step.id];
    if (!end.met) {
      c = ended(c, step.id, tick, "a step wasn't met");
      continue;
    }
    const next = step.step + 1;
    if (next < p.steps.length) {
      const contract = eraPaid(c, programmeStep(step.id, next, cap, c.seed, c.nextOfferId));
      c = {
        ...c,
        board: [...c.board, { offerId: c.nextOfferId, contract, withdrawAt: tick + PROGRAMME.waitOrbits * TICKS_PER_ORBIT }],
        nextOfferId: c.nextOfferId + 1,
        programmes: [...c.programmes.filter((r) => r.id !== step.id), { id: step.id, step: next }],
        news: news(c, tick, `${p.sponsor} offers the next step of “${p.name}”: “${contract.title}”. It waits ${PROGRAMME.waitOrbits} orbits.`),
      };
      continue;
    }
    // The last step: the programme's bonus, and standing a further level up.
    const paid = moneyMoved(c, { source: "payout", amount: p.bonus.money, title: p.name });
    const shifted = shiftStanding(paid.standing, p.sponsor, 1);
    const { interest: publicInterest, full } = moveInterest(paid.publicInterest, p.bonus.publicInterest);
    c = {
      ...paid,
      publicInterest,
      standing: shifted.standing,
      programmes: paid.programmes.filter((r) => r.id !== step.id),
      programmesEnded: [...paid.programmesEnded, step.id],
      news: [
        ...news(paid, tick, `${p.sponsor}'s programme “${p.name}” is complete: $${p.bonus.money.toFixed(1)}M and +${p.bonus.publicInterest} interest more.`, publicInterest - paid.publicInterest, full),
        ...(shifted.news ? [{ tick, text: shifted.news, change: 0 }] : []),
      ].slice(-CAMPAIGN_ECONOMY.newsKept),
    };
  }
  return { ...station, campaign: c };
}

/**
 * Offers that have run out leave the board: a rush offer after its orbit, and
 * a programme's waiting step, which ends the programme.
 */
export function expireOffers(station: Station): Station {
  let c = station.campaign;
  if (!c || !c.board.some((o) => o.withdrawAt !== undefined && o.withdrawAt <= station.tick)) return station;
  const gone = c.board.filter((o) => o.withdrawAt !== undefined && o.withdrawAt <= station.tick);
  c = { ...c, board: c.board.filter((o) => !gone.includes(o)) };
  for (const o of gone) {
    const step = o.contract.programme;
    if (step && step.step > 0) c = ended(c, step.id, station.tick, "its next step wasn't taken in time");
  }
  return { ...station, campaign: c };
}

/** Programmes whose first step the board may offer now: not begun or ended, in its chapter, its sponsor's tier open. */
export function programmesOpen(c: CampaignState, chapter: number, tierOpen: (k: string) => boolean): ProgrammeId[] {
  return (Object.keys(PROGRAMMES) as ProgrammeId[]).filter(
    (id) =>
      PROGRAMMES[id].fromChapter <= chapter &&
      !c.programmes.some((r) => r.id === id) &&
      !c.programmesEnded.includes(id) &&
      tierOpen(PROGRAMMES[id].sponsor),
  );
}
