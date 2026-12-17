// The campaign's chapter: its milestones in the build panel, mission
// control's briefing (shown once when a chapter opens, and reopenable), and
// the chapter's guided first steps, which reuse the tour's card and follow the
// Show hints setting. Which briefings and steps have been seen is a
// per-browser convenience, keyed by campaign seed and chapter.
import { CHAPTERS, type GuideStep, type Station, stationReadings } from "../sim";
import { hintsEnabled } from "./hints";
import { patch } from "./patch";

const SEEN_KEY = "orbitwright.briefings";
const GUIDE_KEY = "orbitwright.guide";

function read(key: string): Record<string, number | string> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, number | string>;
  } catch {
    return {};
  }
}
function write(key: string, value: Record<string, number | string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the briefing may show again, and the guide restart.
  }
}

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
];

/**
 * Steps that wait for an event before they show (#217), by chapter and step: chapter 3's leak steps for the first
 * leak, and chapter 4's fire step for the first fire. Until then the card shows what's left of the chapter.
 */
const GUIDE_WAITS: Partial<Record<number, Partial<Record<number, (s: Station) => boolean>>>> = {
  3: { 1: (s) => s.campaign?.debris?.firstLeak !== undefined },
  4: { 0: (s) => s.campaign?.failures?.firstFire !== undefined || (s.campaign?.failures?.firesOut ?? 0) > 0 },
};

const guideKey = (s: Station) => `${s.campaign?.seed}:${s.campaign?.chapter}`;

/** The chapter's current guided step and its place, or -1 once they're all done; `waiting` while its event hasn't come. */
function guideAt(station: Station): { steps: readonly GuideStep[]; step: number; waiting: boolean } {
  const chapter = station.campaign?.chapter ?? 0;
  const steps = CHAPTERS[chapter - 1]?.guide ?? [];
  const done = GUIDE_DONE[chapter - 1] ?? [];
  const step = steps.findIndex((_, i) => !done[i]?.(station));
  const ready = GUIDE_WAITS[chapter]?.[step];
  return { steps, step, waiting: ready !== undefined && !ready(station) };
}

/** The guided step showing now (#191): none with hints off, the guide skipped, its steps done, or waiting for its event. */
export function currentGuideStep(station: Station): GuideStep | null {
  if (!station.campaign || !hintsEnabled() || read(GUIDE_KEY)[guideKey(station)] === "done") return null;
  const { steps, step, waiting } = guideAt(station);
  return waiting ? null : (steps[step] ?? null);
}

export interface ChapterPanel {
  render(station: Station): void;
}

export function bindChapterPanel(actions: { pause(): void; resume(): void; turn(): void; openContracts(): void }): ChapterPanel {
  const panel = document.getElementById("chapter") as HTMLElement;
  const dialog = document.getElementById("briefing") as HTMLElement;
  const card = document.createElement("section");
  card.className = "panel tour";
  card.setAttribute("aria-label", "Chapter guide");
  card.hidden = true;
  document.body.append(card);
  let current: Station | undefined;

  const key = guideKey;
  const showBriefing = (s: Station) => {
    const c = stationReadings(s).campaign;
    if (!c?.chapterTitle) return;
    (document.getElementById("briefing-title") as HTMLElement).textContent = `Chapter ${c.chapter}: ${c.chapterTitle}`;
    const body = document.getElementById("briefing-body") as HTMLElement;
    body.replaceChildren(
      ...c.briefing.map((text) => Object.assign(document.createElement("p"), { textContent: text })),
      Object.assign(document.createElement("ul"), {
        className: "milestones",
        innerHTML: c.milestones.map((m) => `<li>${m.met ? "✓" : "○"} ${m.label}${m.progress ? ` <small>(${m.progress})</small>` : ""}</li>`).join(""),
      }),
    );
    dialog.hidden = false;
    actions.pause();
  };
  document.getElementById("briefing-close")?.addEventListener("click", () => {
    dialog.hidden = true;
    if (current) write(SEEN_KEY, { ...read(SEEN_KEY), [key(current)]: 1 });
    actions.resume();
  });
  panel.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-briefing]") && current) showBriefing(current);
    if ((e.target as Element).closest("[data-turn]")) actions.turn();
  });
  card.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-guide-offers]")) actions.openContracts();
    if (!(e.target as Element).closest("[data-skip]") || !current) return;
    write(GUIDE_KEY, { ...read(GUIDE_KEY), [key(current)]: "done" });
    card.hidden = true;
  });

  return {
    render(station) {
      current = station;
      const c = stationReadings(station).campaign;
      if (!c) {
        card.hidden = true;
        dialog.hidden = true;
        return;
      }
      // The chapter and its milestones.
      const html = (c.chapterTitle
        ? `<p class="chapter-title">Chapter ${c.chapter}: ${c.chapterTitle}</p><ul class="milestones">` +
          c.milestones.map((m) => `<li class="${m.met ? "good" : ""}">${m.met ? "✓" : "○"} ${m.label}${m.progress ? ` <small class="progress">(${m.progress})</small>` : ""}</li>`).join("") +
          `</ul><button type="button" data-briefing>Briefing</button>`
        : `<p class="muted">Every chapter in this build is complete. The station carries on: keep it running, and take contracts.</p>`) +
        // Attitude (#157), once chosen: which side faces forward, and turning the station.
        (station.campaign?.attitude
          ? `<p class="small">Attitude: the ${station.campaign.attitude} side faces forward${(station.campaign.manoeuvreUntil ?? -1) > station.tick ? " (turning)" : ""}.</p><button type="button" data-turn>Turn the station…</button>`
          : "");
      const next = document.createElement("div");
      next.innerHTML = html;
      if (!patch(panel, next)) panel.replaceChildren(...next.childNodes);

      // A new chapter's briefing, once.
      if (c.chapterTitle && dialog.hidden && !read(SEEN_KEY)[key(station)]) showBriefing(station);

      // Guided first steps, while hints are on.
      const { steps, step, waiting } = guideAt(station);
      const skipped = read(GUIDE_KEY)[key(station)] === "done";
      // Once the first steps are done, the card carries on with what's left of the chapter.
      const left = c.milestones.filter((m) => !m.met);
      const met = c.milestones.length - left.length;
      const show =
        hintsEnabled() && !skipped && (step !== -1 || (c.chapterTitle !== null && left.length > 0)) && dialog.hidden && !document.body.classList.contains("starting");
      card.hidden = !show;
      if (show) {
        // A step waiting for its event (#217) leaves the card showing what's left of the chapter.
        const s = waiting ? undefined : steps[step];
        const progress = `${met} of ${c.milestones.length} milestones done`;
        const inner = s
          ? `<p class="tour-count">Chapter ${c.chapter} · first step ${step + 1} of ${steps.length} · ${progress}</p>` +
            `<h2 class="tour-title">${s.title}</h2><p class="tour-text">${s.text}</p>` +
            `<div class="tour-actions">${s.offers ? `<button type="button" data-guide-offers>Open Contracts</button>` : `<span class="muted">Do this to carry on</span>`}<button type="button" data-skip>Skip guide</button></div>`
          : `<p class="tour-count">Chapter ${c.chapter} · ${progress}</p>` +
            `<h2 class="tour-title">Still to do</h2><ul class="tour-text milestones">${left.map((m) => `<li>○ ${m.label}${m.progress ? ` <small>(${m.progress})</small>` : ""}</li>`).join("")}</ul>` +
            `<div class="tour-actions"><span class="muted">Mission has the details</span><button type="button" data-skip>Hide</button></div>`;
        const next = document.createElement("div");
        next.innerHTML = inner;
        if (!patch(card, next)) card.replaceChildren(...next.childNodes);
      }
    },
  };
}
