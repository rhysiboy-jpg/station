// The chapter guide's progress (#229): which guided step the player is on, read from the station, and whether
// it waits for an event before it shows. The steps' words are in content (CHAPTERS); showing them is the UI's.
import { CHAPTERS } from "./content";
import type { Station } from "./station";

/** When each guided step counts as done, by chapter and step. */
const GUIDE_DONE: ((s: Station) => boolean)[][] = [
  [
    (s) => (s.campaign?.contracts.length ?? 0) > 0 || (s.campaign?.completed.length ?? 0) > 0,
    (s) => (s.campaign?.launches.length ?? 0) > 0 || (s.campaign?.record.launchesArrived ?? 0) > 0,
    (s) => (s.campaign?.record.installs ?? 0) > 0 || (s.campaign?.jobs.some((j) => j.kind === "install") ?? false),
  ],
  [
    (s) =>
      (s.campaign?.launches.some((l) => l.manifest.module === "lab") ?? false) ||
      (s.campaign?.arrivals.some((a) => a.module === "lab") ?? false) ||
      s.modules.some((m) => m.type === "lab"),
    (s) => s.modules.some((m) => m.type === "lab"),
    // An experiment counts once it's in a rack, and stays counted once it's delivered and out of it (#227).
    (s) => (s.campaign?.contracts.some((k) => k.experiment?.rack) ?? false) || (s.campaign?.completed.some((c) => c.kind === "research") ?? false),
  ],
  // Chapter 3 (#159): choose the front, then the first leak: seal it off, find it, patch it.
  [
    (s) => s.campaign?.attitude !== undefined,
    (s) => s.closedHatches.length > 0 || s.leaks.some((l) => l.found) || s.campaign?.debris?.firstLeak === "patched",
    (s) => s.leaks.some((l) => l.found) || s.campaign?.debris?.firstLeak === "patched",
    (s) => s.campaign?.debris?.firstLeak === "patched",
  ],
  // Chapter 4 (#167): the first fire, put out; then a first service.
  [
    (s) => s.campaign?.failures?.firstFire === "out" || (s.campaign?.failures?.firesOut ?? 0) > 0,
    (s) => (s.campaign?.failures?.serviced ?? 0) > 0,
  ],
  // Chapter 5 (#172): assign the crew's roles.
  // ...then choose a Breakthrough programme and start its first experiment (#174).
  [
    (s) => s.campaign?.roles?.chosen === true,
    (s) => s.campaign?.breakthrough?.running !== undefined || (s.campaign?.breakthrough?.delivered.length ?? 0) > 0,
    (s) =>
      (s.campaign?.contracts.some((k) => k.contract.breakthrough && (k.experiment?.runTicks ?? 0) > 0) ?? false) ||
      (s.campaign?.breakthrough?.running?.step ?? 0) > 0 ||
      (s.campaign?.breakthrough?.delivered.length ?? 0) > 0,
  ],
  // Chapter 6 (#236–#239): a Greenhouse joined, a first Harvester delivery, a staffed Workshop, the first Fatigue, and a rotation ordered.
  [
    (s) => s.modules.some((m) => m.type === "greenhouse" && !m.attachment),
    (s) => (s.campaign?.harvester?.delivered ?? 0) > 0,
    (s) => s.modules.some((m) => m.type === "workshop" && !m.attachment && m.crew > 0),
    (s) => s.campaign?.fatigueNoticed === true,
    (s) =>
      (s.campaign?.launches.some((l) => l.manifest.rotation) ?? false) ||
      (s.campaign?.decisions.some((d) => d.rotation) ?? false) ||
      (s.campaign?.deliveries.some((d) => d.rotation) ?? false),
  ],
];

/**
 * Steps that wait for an event before they show (#217), by chapter and step: chapter 3's leak steps for the first
 * leak, and chapter 4's fire step for the first fire. Until then the card shows what's left of the chapter.
 */
const GUIDE_WAITS: Partial<Record<number, Partial<Record<number, (s: Station) => boolean>>>> = {
  3: { 1: (s) => s.campaign?.debris?.firstLeak !== undefined },
  4: { 0: (s) => s.campaign?.failures?.firstFire !== undefined || (s.campaign?.failures?.firesOut ?? 0) > 0 },
};

/** The chapter's current guided step, or -1 once they're all done; `waiting` while its event hasn't come. */
export function guideProgress(station: Station): { step: number; waiting: boolean } {
  const chapter = station.campaign?.chapter ?? 0;
  const steps = CHAPTERS[chapter - 1]?.guide ?? [];
  const done = GUIDE_DONE[chapter - 1] ?? [];
  const step = steps.findIndex((_, i) => !done[i]?.(station));
  const ready = GUIDE_WAITS[chapter]?.[step];
  return { step, waiting: ready !== undefined && !ready(station) };
}

/** How many of a chapter's guided steps have a check for being done: every one should (#238). */
export const guideChecks = (chapter: number): number => GUIDE_DONE[chapter - 1]?.length ?? 0;
