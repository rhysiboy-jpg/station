// Chapters (campaign): each opens with a briefing and asks for milestones.
// Milestones are checked every tick and stay met once met; when all are met,
// the chapter is finished: public interest rises, the news says so, and the
// next chapter opens with a fresh contract board. Play carries on after the last.
import { CAMPAIGN_ECONOMY, CHAPTERS, type Chapter, type Milestone } from "./content";
import { drawBoard } from "./contracts";
import { templateOf } from "./generator";
import { crewOf, type Station } from "./station";
import { TICKS_PER_ORBIT } from "./time";

export interface MilestoneProgress {
  label: string;
  met: boolean;
}

export const chapterOf = (number: number): Chapter | undefined => CHAPTERS[number - 1];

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
  }
}

export function milestoneProgress(station: Station): MilestoneProgress[] {
  const c = station.campaign;
  const chapter = c && chapterOf(c.chapter);
  if (!c || !chapter) return [];
  return chapter.milestones.map((m, i) => ({ label: m.label, met: c.milestonesMet.includes(i) }));
}

/** One tick of chapter progress, on the station after everything else has settled. */
export function stepChapters(station: Station): Station {
  const c = station.campaign;
  const chapter = c && chapterOf(c.chapter);
  if (!c || !chapter) return station;
  const milestonesMet = chapter.milestones.flatMap((m, i) => (c.milestonesMet.includes(i) || meets(station, m) ? [i] : []));
  if (milestonesMet.length < chapter.milestones.length) {
    return milestonesMet.length === c.milestonesMet.length ? station : { ...station, campaign: { ...c, milestonesMet } };
  }

  // Finished: public interest, news, and the next chapter with a fresh board.
  const publicInterest = Math.min(CAMPAIGN_ECONOMY.publicInterest.max, c.publicInterest + chapter.publicInterest);
  const next = chapterOf(c.chapter + 1);
  const text = `Chapter ${c.chapter}, “${chapter.title}”, is complete. ${next ? `Next: “${next.title}”.` : "The station carries on."}`;
  const away = [...c.contracts.map((r) => templateOf(r.contract)), ...c.resting.map((r) => r.contract)];
  const fresh = drawBoard({ ...station, campaign: { ...c, chapter: c.chapter + 1 } }, c.random, c.nextOfferId, away, c.chapter + 1);
  return {
    ...station,
    campaign: {
      ...c,
      chapter: c.chapter + 1,
      chapterStartTick: station.tick,
      milestonesMet: [],
      publicInterest,
      news: [...c.news, { tick: station.tick, text, change: publicInterest - c.publicInterest }].slice(-CAMPAIGN_ECONOMY.newsKept),
      ...fresh,
    },
  };
}
