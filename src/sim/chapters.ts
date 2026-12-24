// Chapters (campaign): each opens with a briefing and asks for milestones.
// Milestones are checked every tick and stay met once met; when all are met,
// the chapter is finished: public interest rises, the news says so, and the
// next chapter opens with a fresh contract board. Play carries on after the last.
import { startLateGame } from "./ambitions";
import { runWaitsFor } from "./selfSufficient";
import { moveInterest } from "./interest";
import { CAMPAIGN_ECONOMY, CHAPTERS, UNLOCKS, type Chapter, type Milestone } from "./content";
import { fillBoard } from "./board";
import { frontShielding } from "./attitude";
import { newDebris } from "./debris";
import { newCrossing } from "./crossing";
import { newStandDown } from "./standDown";
import { newWorld } from "./world";
import { startWear } from "./wear";
import { crewByRole, startRoles } from "./roles";
import { BLOC_IDS, blocFavoured } from "./blocs";
import { newBreakthroughs, stepBreakthroughs } from "./breakthroughs";
import { crewOf, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";
import { moneyMoved } from "./money";
import { fundingOf, type CampaignRecord, type CampaignState } from "./campaign";

export interface MilestoneProgress {
  label: string;
  met: boolean;
  /** How far along it is, when that's worth saying (#176). */
  progress?: string;
}

export const chapterOf = (number: number): Chapter | undefined => CHAPTERS[number - 1];

/** The chapter each later supply comes in with: the first to bring some, and the Harvester's for its ore. */
const SUPPLY_FROM = {
  spares: CHAPTERS.findIndex((c) => (c.opening?.spares ?? 0) > 0) + 1,
  extinguishers: CHAPTERS.findIndex((c) => (c.opening?.extinguishers ?? 0) > 0) + 1,
  ore: UNLOCKS.harvester.chapter,
};

/** Whether a supply is part of the game by this chapter. */
export const supplyOpen = (chapter: number, supply: keyof typeof SUPPLY_FROM): boolean => chapter >= SUPPLY_FROM[supply];

/** Whether a milestone is met now (before latching). */
function meets(station: Station, m: Milestone): boolean {
  const c = station.campaign;
  if (!c) return false;
  switch (m.kind) {
    case "crewSafe":
      return !station.abandoned && crewOf(station.modules) >= m.crew && station.tick - c.chapterStartTick >= m.orbits * TICKS_PER_ORBIT;
    case "launchesArrived":
      return c.record.launchesArrived >= m.atLeast;
    case "installs":
      return c.record.installs >= m.atLeast;
    case "contracts":
      return c.completed.filter((k) => k.kind === m.contractKind).length >= m.atLeast;
    case "moduleJoined":
      return station.modules.some((x) => x.type === m.module && !x.attachment);
    case "crew":
      return crewOf(station.modules) >= m.atLeast;
    case "firstLeakPatched":
      return c.debris?.firstLeak === "patched";
    case "frontShielded":
      return frontShielding(station)?.all ?? false;
    case "throughCrossing":
      return c.crossing?.through === true && !station.abandoned;
    case "serviced":
      return (c.failures?.serviced ?? 0) > 0;
    case "fireOut":
      return (c.failures?.firesOut ?? 0) > 0;
    case "throughStandDown":
      return c.standDown?.through === true && !station.abandoned;
    case "crewRoles": {
      if (!c.roles) return false;
      const aboard = crewByRole(station);
      return aboard.scientists >= m.scientists && aboard.engineers >= m.engineers;
    }
    case "interestHeld":
      return c.interestHeldSince !== undefined && station.tick - c.interestHeldSince >= m.orbits * TICKS_PER_ORBIT;
    case "breakthrough":
      return (c.breakthrough?.delivered.length ?? 0) > 0;
    case "harvested":
      return (c.harvests ?? 0) > 0;
    case "harvesterDelivered":
      return (c.harvester?.delivered ?? 0) > 0;
    case "partsMade":
      return (c.partsMade ?? 0) > 0;
    case "selfSufficient":
      return c.runSince !== undefined && station.tick - c.runSince >= m.orbits * TICKS_PER_ORBIT;
    case "blocFavoured":
      return BLOC_IDS.some((b) => blocFavoured(c, b));
    case "publicInterest":
      return c.publicInterest >= m.atLeast - 1e-9;
    case "funding":
      return fundingOf(station, c.publicInterest) >= m.atLeast - 1e-9;
  }
}

/**
 * What opening a chapter brings (#159): its spare parts; a first leak
 * scheduled a few orbits in, with paced debris strikes held off until it's
 * patched; the crossing's forecast; and Wear (#164), every piece part worn.
 * A chapter with no opening brings nothing.
 */
export function openChapter(station: Station, number: number): Station {
  const c = station.campaign;
  const opening = chapterOf(number)?.opening;
  if (!c || !opening) return station;
  const granted = opening.grant ? moneyMoved(c, { source: "grant", amount: opening.grant.amount, title: opening.grant.title }) : c;
  const opened: Station = {
    ...station,
    campaign: {
      ...granted,
      cargo: {
        ...c.cargo,
        spares: (c.cargo.spares ?? 0) + opening.spares,
        ...(opening.extinguishers ? { extinguishers: (c.cargo.extinguishers ?? 0) + opening.extinguishers } : {}),
      },
      ...(opening.firstLeakOrbits !== undefined ? { debris: { ...newDebris(c.seed), held: true, firstLeakAt: station.tick + opening.firstLeakOrbits * TICKS_PER_ORBIT } } : {}),
      ...(opening.crossing ? { crossing: newCrossing(station.tick) } : {}),
      ...(opening.standDown ? { standDown: newStandDown(c.seed, station.tick) } : {}),
    },
  };
  const worn = opening.wear ? startWear(opened, opening.firstFireOrbits) : opened;
  const roled0 = opening.roles ? startRoles(worn) : worn;
  // Fatigue counts from here (#236).
  const roled = opening.fatigue && roled0.campaign && roled0.campaign.fatigueSince === undefined ? { ...roled0, campaign: { ...roled0.campaign, fatigueSince: station.tick } } : roled0;
  const programmes = opening.breakthroughs && roled.campaign && !roled.campaign.breakthrough ? { ...roled, campaign: { ...roled.campaign, breakthrough: newBreakthroughs() } } : roled;
  return opening.world && programmes.campaign && !programmes.campaign.world ? { ...programmes, campaign: { ...programmes.campaign, world: newWorld(programmes.campaign, station.tick) } } : programmes;
}

/** A campaign saved in a chapter whose opening it never had (from before the chapter existed) gets it now. */
export function openingIfMissed(station: Station): Station {
  const c = station.campaign;
  const opening = c && chapterOf(c.chapter)?.opening;
  // A station already in Free play from before the late game (#252), or its eras (#253), starts them now.
  if (c?.complete?.freePlay && !c.late?.eras) return openingIfMissed(startLateGame(station));
  if (!c || !opening) return station;
  const missed = (opening.firstLeakOrbits !== undefined && c.debris === undefined) || (opening.wear === true && c.failures === undefined);
  if (missed) return openChapter(station, c.chapter);
  // A chapter 4 save from before the Launch stand-down (#168) gets just that.
  if (opening.standDown === true && c.standDown === undefined) return { ...station, campaign: { ...c, standDown: newStandDown(c.seed, station.tick) } };
  // A save already in chapter 5 from before crew roles (#172) gets them.
  if (opening.roles === true && c.roles === undefined) return openingIfMissed(startRoles(station));
  // ...and one from before Breakthrough programmes (#174) gets them.
  if (opening.breakthroughs === true && c.breakthrough === undefined) return openingIfMissed({ ...station, campaign: { ...c, breakthrough: newBreakthroughs() } });
  // ...and one from before world events (#175) gets them, from now.
  if (opening.world === true && c.world === undefined) return { ...station, campaign: { ...c, world: newWorld(c, station.tick) } };
  // ...and a chapter 6 save from before Fatigue (#236) starts counting now.
  if (opening.fatigue === true && c.fatigueSince === undefined) return { ...station, campaign: { ...c, fatigueSince: station.tick } };
  return station;
}

export function milestoneProgress(station: Station): MilestoneProgress[] {
  const c = station.campaign;
  const chapter = c && chapterOf(c.chapter);
  // Free play (#243): no more milestones.
  if (!c || !chapter || c.complete) return [];
  return chapter.milestones.map((m, i) => {
    const met = c.milestonesMet.includes(i);
    // The self-sufficient run (#242): its count, or what it waits for.
    if (!met && m.kind === "selfSufficient") {
      const waits = runWaitsFor(station);
      const counted = c.runSince === undefined ? 0 : Math.floor((station.tick - c.runSince) / TICKS_PER_ORBIT);
      return { label: m.label, met, progress: c.runSince === undefined ? `Starts with ${waits.join(" and ")}` : `${counted} of ${m.orbits} orbits without supplies from Earth` };
    }
    if (met || m.kind !== "interestHeld") return { label: m.label, met };
    const held = c.interestHeldSince === undefined ? 0 : (station.tick - c.interestHeldSince) / TICKS_PER_ORBIT;
    if (m.afterBreakthrough && !breakthroughDelivered(c)) return { label: m.label, met, progress: `Interest is ${Math.floor(c.publicInterest)}: it counts once a Breakthrough is delivered` };
    return { label: m.label, met, progress: c.interestHeldSince === undefined ? `Interest is ${Math.floor(c.publicInterest)}` : `${held.toFixed(1)} of ${m.orbits} orbits at ${m.atLeast} or more` };
  });
}

const breakthroughDelivered = (c: NonNullable<Station["campaign"]>) => (c.breakthrough?.delivered.length ?? 0) > 0;

/** Public interest held at the chapter's mark (#176): since when it has stayed there, or not at all. */
function holdInterest(station: Station): Station {
  const c = station.campaign;
  const m = c && chapterOf(c.chapter)?.milestones.find((x) => x.kind === "interestHeld");
  if (!c) return station;
  const counts = m && m.kind === "interestHeld" && (!m.afterBreakthrough || breakthroughDelivered(c));
  const since = counts && m.kind === "interestHeld" && c.publicInterest >= m.atLeast - 1e-9 ? (c.interestHeldSince ?? station.tick) : undefined;
  if (since === c.interestHeldSince) return station;
  const { interestHeldSince: _was, ...rest } = c;
  return { ...station, campaign: since === undefined ? rest : { ...rest, interestHeldSince: since } };
}

/** One tick of chapter progress, on the station after everything else has settled. */
/** The highest public interest so far, kept for the record (#243). */
function peakKept(station: Station): Station {
  const c = station.campaign;
  if (!c || c.publicInterest <= (c.peakInterest ?? -1)) return station;
  return { ...station, campaign: { ...c, peakInterest: c.publicInterest } };
}

/** The run's record so far (#243): what Campaign complete shows and the bests keep. */
export function campaignRecord(station: Station): CampaignRecord {
  const c = station.campaign as CampaignState;
  return {
    orbits: Math.floor(station.tick / TICKS_PER_ORBIT),
    difficulty: station.difficulty,
    orbit: station.orbit,
    seed: c.seed,
    money: c.money,
    peakInterest: Math.max(c.peakInterest ?? 0, c.publicInterest),
    contracts: c.completed.length,
    breakthroughs: [...(c.breakthrough?.delivered ?? [])],
    favoured: BLOC_IDS.filter((b) => blocFavoured(c, b)),
  };
}

/** Carry on in Free play (#243): Campaign complete closes for good. */
export function carryOn(station: Station): { ok: true; station: Station } | { ok: false; reason: "not-complete"; message: string } {
  const c = station.campaign;
  if (!c?.complete) return { ok: false, reason: "not-complete", message: "Free play opens once the campaign is complete." };
  if (c.complete.freePlay) return { ok: true, station: startLateGame(station) };
  return { ok: true, station: startLateGame({ ...station, campaign: { ...c, complete: { ...c.complete, freePlay: true } } }) };
}

export function stepChapters(before: Station): Station {
  const station = peakKept(holdInterest(before));
  const c = station.campaign;
  const chapter = c && chapterOf(c.chapter);
  // Free play (#243): the station runs on, with no chapter goals.
  if (!c || !chapter || c.complete) return station;
  const milestonesMet = chapter.milestones.flatMap((m, i) => (c.milestonesMet.includes(i) || meets(station, m) ? [i] : []));
  // A chapter with no milestones yet can't finish (#236).
  if (chapter.milestones.length === 0) return station;
  if (milestonesMet.length < chapter.milestones.length) {
    return milestonesMet.length === c.milestonesMet.length ? station : { ...station, campaign: { ...c, milestonesMet } };
  }

  // Finished: public interest, news, and the next chapter with a fresh board; or, after the last, Campaign complete.
  const { interest: publicInterest, full } = moveInterest(c.publicInterest, chapter.publicInterest);
  const next = chapterOf(c.chapter + 1);
  const text = `Chapter ${c.chapter}, “${chapter.title}”, is complete. ${next ? `Next: “${next.title}”.` : "The campaign is complete: the station is yours to carry on in Free play."}`;
  if (!next) {
    const news = [...c.news, { tick: station.tick, text, change: publicInterest - c.publicInterest, ...(full !== undefined ? { full } : {}) }].slice(-CAMPAIGN_ECONOMY.newsKept);
    const done = { ...c, milestonesMet, publicInterest, peakInterest: Math.max(c.peakInterest ?? 0, publicInterest), news };
    return { ...station, campaign: { ...done, complete: campaignRecord({ ...station, campaign: done }) } };
  }
  // The new chapter and its public interest first, so its opening and its board see them (#217): the bloc world
  // starts with blocs running, and the board offers the tiers the reward just opened.
  const advanced: Station = {
    ...station,
    campaign: {
      ...c,
      chapter: c.chapter + 1,
      chapterStartTick: station.tick,
      milestonesMet: [],
      publicInterest,
      news: [...c.news, { tick: station.tick, text, change: publicInterest - c.publicInterest, ...(full !== undefined ? { full } : {}) }].slice(-CAMPAIGN_ECONOMY.newsKept),
    },
  };
  const opened = openChapter(advanced, c.chapter + 1);
  const withBoard: Station = { ...opened, campaign: { ...(opened.campaign ?? c), ...fillBoard(opened, "fresh") } };
  // ...and its Breakthrough programmes are on the board from the first tick, not the next.
  return stepBreakthroughs(withBoard);
}
