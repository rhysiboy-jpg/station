// The campaign's chapter: its milestones in the build panel, mission
// control's briefing (shown once when a chapter opens, and reopenable), and
// the chapter's guided first steps, which reuse the tour's card and follow the
// Hints setting. Which briefings and steps have been seen is a
// per-browser convenience, keyed by campaign seed and chapter.
import { CHAPTERS, guideProgress, type AmbitionProgress, type EraReport, type GuideStep, type Station, stationReadings } from "../sim";
import { readRecord, remember } from "./browserStore";
import { recordRows } from "./campaignComplete";
import { showMission } from "./missionPatch";
import { createFold } from "./folding";
import { foldedGroup } from "./foldedGroup";
import { esc } from "./html";
import { patch } from "./patch";
import { renderHtml } from "./renderHtml";
import { bindReadOut } from "./readOut";
import { HINTS, isOn } from "./settings";

const SEEN_KEY = "orbitwright.briefings";
const GUIDE_KEY = "orbitwright.guide";

const read = (key: string) => readRecord(key) as Record<string, number | string>;
const write = (key: string, value: Record<string, number | string>) => remember(key, JSON.stringify(value));

const guideKey = (s: Station) => `${s.campaign?.seed}:${s.campaign?.chapter}`;

/** The chapter's current guided step and its place, or -1 once they're all done; `waiting` while its event hasn't come. */
function guideAt(station: Station): { steps: readonly GuideStep[]; step: number; waiting: boolean } {
  const steps = CHAPTERS[(station.campaign?.chapter ?? 0) - 1]?.guide ?? [];
  return { steps, ...guideProgress(station) };
}

/** What the Mission page says in Free play (#243). */
export const freePlayText = (orbits: number) =>
  `The campaign is complete, in ${orbits} orbits. The station carries on: contracts, wear, damage and Fatigue still run, with no more milestones.`;

/** Where an Ambition stands, beside its name in Mission (#252): when it was met, or how close it is. */
export const ambitionStands = (a: AmbitionProgress): string => (a.metOrbit !== null ? `met in orbit ${a.metOrbit}` : (a.progress ?? ""));

/** An Ambition in Mission (#373): its name and goal, where it stands, and a bar for how close it is. */
function ambitionHtml(a: AmbitionProgress): string {
  const met = a.metOrbit !== null;
  return (
    `<li class="list-row${met ? " met" : ""}" data-ambition="${a.id}"><strong>${met ? "✓ " : ""}${esc(a.name)}</strong><small>${esc(a.goal)}</small>` +
    `<span class="job-bar" aria-hidden="true"><span style="width:${Math.round(a.share * 100)}%"></span></span><small class="${met ? "good" : "stands"}">${esc(ambitionStands(a))}</small></li>`
  );
}

/** The campaign record is folded away until it's asked for (#373). */
const record = createFold();

/** The eras in Mission (#253): the one running, with what it changes and the orbits left, and the next once announced. */
export function eraLines(r: EraReport): string[] {
  const plural = (n: number) => `${n} orbit${n === 1 ? "" : "s"}`;
  return [
    r.current ? `Era: ${r.current.name}. ${r.current.says} ${plural(r.current.orbitsLeft)} left.` : "No era: a quiet stretch.",
    ...(r.next ? [`Next: ${r.next.name}, in ${plural(r.next.inOrbits)}. ${r.next.says}`] : []),
  ];
}

/** Free play on the Mission page: the era, the Ambitions, then the campaign's record. */
function freePlayHtml(station: Station, ambitions: AmbitionProgress[], eras: EraReport | null): string {
  const complete = station.campaign?.complete;
  if (!complete) return "";
  const met = ambitions.filter((a) => a.metOrbit !== null).length;
  const rows = recordRows(complete)
    .map(({ label, value }) => `<dt>${label}</dt><dd>${value}</dd>`)
    .join("");
  return (
    `<p class="chapter-title" data-free-play>Free play</p><p class="muted">${freePlayText(complete.orbits)}</p>` +
    (eras ? `<ul class="milestones" data-eras>${eraLines(eras).map((l) => `<li>${l}</li>`).join("")}</ul>` : "") +
    (ambitions.length > 0
      ? `<p class="list-name" data-ambitions-count>Ambitions: ${met} of ${ambitions.length} met</p><ul class="list-rows" data-ambitions>` +
        ambitions.map(ambitionHtml).join("") +
        `</ul>`
      : "") +
    foldedGroup({ key: "record", title: "Campaign record", figure: `${complete.orbits} orbits` }, record.open === "record", () => `<dl class="small complete-record" data-record>${rows}</dl>`)
  );
}

/** The guided step showing now (#191): none with hints off, the guide skipped, its steps done, or waiting for its event. */
export function currentGuideStep(station: Station): GuideStep | null {
  if (!station.campaign || !isOn(HINTS) || read(GUIDE_KEY)[guideKey(station)] === "done") return null;
  const { steps, step, waiting } = guideAt(station);
  return waiting ? null : (steps[step] ?? null);
}

export interface ChapterPanel {
  render(station: Station): void;
  /** The card with the chapter's guided first steps. */
  guide: HTMLElement;
}

export function bindChapterPanel(actions: { pause(): void; resume(): void; turn(): void; openContracts(): void }): ChapterPanel {
  const panel = document.getElementById("chapter") as HTMLElement;
  const dialog = document.getElementById("briefing") as HTMLElement;
  const begin = document.getElementById("briefing-close") as HTMLElement;
  const readOut = bindReadOut(dialog, begin);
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
    showMission(document.getElementById("briefing-mission") as HTMLElement, s.mission);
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
    readOut.opened();
    actions.pause();
  };
  begin.addEventListener("click", () => {
    dialog.hidden = true;
    readOut.closed();
    if (current) write(SEEN_KEY, { ...read(SEEN_KEY), [key(current)]: 1 });
    actions.resume();
  });
  panel.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-briefing]") && current) showBriefing(current);
    if ((e.target as Element).closest("[data-turn]")) actions.turn();
    const fold = (e.target as Element).closest<HTMLElement>("[data-fold]")?.dataset.fold;
    if (fold !== undefined && current) {
      record.toggle(fold);
      draw(current);
    }
  });
  card.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-guide-offers]")) actions.openContracts();
    if (!(e.target as Element).closest("[data-skip]") || !current) return;
    write(GUIDE_KEY, { ...read(GUIDE_KEY), [key(current)]: "done" });
    card.hidden = true;
  });

  const draw = (station: Station): void => {
    current = station;
    const c = stationReadings(station).campaign;
    if (!c) {
      card.hidden = true;
      dialog.hidden = true;
      return;
    }
    // The chapter and its milestones; in Free play (#243), the campaign's end.
    const complete = station.campaign?.complete;
    const html = (complete
      ? freePlayHtml(station, c.ambitions, c.eras)
      : c.chapterTitle
      ? `<p class="chapter-title">Chapter ${c.chapter}: ${c.chapterTitle}</p><ul class="milestones">` +
        c.milestones.map((m) => `<li class="${m.met ? "good" : ""}">${m.met ? "✓" : "○"} ${m.label}${m.progress ? ` <small class="progress">(${m.progress})</small>` : ""}</li>`).join("") +
        `</ul><button type="button" data-briefing>Briefing</button>`
      : `<p class="muted">Every chapter in this build is complete. The station carries on: keep it running, and take contracts.</p>`) +
      // Attitude (#157), once chosen: which side faces forward, and turning the station.
      (station.campaign?.attitude
        ? `<p class="small">Attitude: the ${station.campaign.attitude} side faces forward${(station.campaign.manoeuvreUntil ?? -1) > station.tick ? " (turning)" : ""}.</p><button type="button" data-turn>Turn the station…</button>`
        : "");
    renderHtml(panel, html);

    // A new chapter's briefing, once.
    if (c.chapterTitle && dialog.hidden && !read(SEEN_KEY)[key(station)]) showBriefing(station);

    // Guided first steps, while hints are on.
    const { steps, step, waiting } = guideAt(station);
    const skipped = read(GUIDE_KEY)[key(station)] === "done";
    // Once the first steps are done, the card carries on with what's left of the chapter.
    const left = c.milestones.filter((m) => !m.met);
    const met = c.milestones.length - left.length;
    const show =
      !complete && isOn(HINTS) && !skipped && (step !== -1 || (c.chapterTitle !== null && left.length > 0)) && dialog.hidden;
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
  };
  return { guide: card, render: draw };
}
