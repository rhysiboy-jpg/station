// Campaign complete (#243): the run's record in words, the personal best per
// difficulty beside the sandbox's, and the screen that closes into Free play.
import { BLOCS, DIFFICULTIES, type BlocId, type CampaignRecord, type Station } from "../sim";
import { money } from "./contractCards";

const KEY = "orbitwright.campaignBests";

/** The record's rows, as the screen lists them. */
export function recordRows(r: CampaignRecord): { label: string; value: string }[] {
  const blocs = (ids: readonly BlocId[]) => (ids.length === 0 ? "none" : ids.map((b) => BLOCS[b].short).join(", "));
  return [
    { label: "Orbits", value: String(r.orbits) },
    { label: "Difficulty", value: DIFFICULTIES[r.difficulty].name },
    { label: "Seed", value: String(r.seed) },
    { label: "Money at the end", value: money(r.money) },
    { label: "Peak public interest", value: r.peakInterest.toFixed(0) },
    { label: "Contracts completed", value: String(r.contracts) },
    { label: "Breakthroughs", value: blocs(r.breakthroughs) },
    { label: "Favoured", value: blocs(r.favoured) },
  ];
}

/** The best so far on a difficulty: the fewest orbits to Campaign complete. */
export function campaignBestFor(difficulty: CampaignRecord["difficulty"]): number | undefined {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    const best = parsed[difficulty];
    return typeof best === "number" ? best : undefined;
  } catch {
    return undefined;
  }
}

/** Records a finished campaign. Returns true if it beats the previous best on its difficulty (or is the first). */
export function recordCampaign(r: CampaignRecord): boolean {
  const previous = campaignBestFor(r.difficulty);
  if (previous !== undefined && previous <= r.orbits) return false;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    localStorage.setItem(KEY, JSON.stringify({ ...parsed, [r.difficulty]: r.orbits }));
  } catch {
    // Storage blocked: still a best for this visit.
  }
  return true;
}

/** The line under the record: a new best, or the one to beat. */
export function bestLine(r: CampaignRecord, isBest: boolean, previous: number | undefined): string {
  const on = DIFFICULTIES[r.difficulty].name;
  if (isBest) return previous === undefined ? `Your first campaign on ${on}: ${r.orbits} orbits is the one to beat.` : `A new best on ${on}: ${r.orbits} orbits, down from ${previous}.`;
  return `Your best on ${on} is ${previous} orbits.`;
}

export interface CampaignCompleteActions {
  /** Carry on in Free play; false if the game refused. */
  carryOn(): boolean;
  pause(): void;
  resume(): void;
}

export interface CampaignCompleteScreen {
  isOpen(): boolean;
  render(station: Station): void;
}

export function bindCampaignComplete(actions: CampaignCompleteActions): CampaignCompleteScreen {
  const screen = document.getElementById("complete-popup") as HTMLElement;
  const rows = document.getElementById("complete-record") as HTMLElement;
  const best = document.getElementById("complete-best") as HTMLElement;
  const carry = document.getElementById("complete-carry-on") as HTMLButtonElement;
  // The best is recorded once a visit, when the screen first opens.
  let recordedFor: string | undefined;
  carry.addEventListener("click", () => {
    if (actions.carryOn()) {
      screen.hidden = true;
      actions.resume();
    }
  });
  return {
    isOpen: () => !screen.hidden,
    render(station) {
      const r = station.campaign?.complete;
      if (!r || r.freePlay) {
        if (!screen.hidden) actions.resume();
        screen.hidden = true;
        return;
      }
      if (!screen.hidden) return;
      const key = `${r.difficulty}:${r.seed}:${r.orbits}`;
      if (recordedFor !== key) {
        const previous = campaignBestFor(r.difficulty);
        best.textContent = bestLine(r, recordCampaign(r), previous);
        recordedFor = key;
      }
      rows.replaceChildren(
        ...recordRows(r).flatMap(({ label, value }) => {
          const dt = document.createElement("dt");
          dt.textContent = label;
          const dd = document.createElement("dd");
          dd.textContent = value;
          return [dt, dd];
        }),
      );
      screen.hidden = false;
      actions.pause();
      carry.focus();
    },
  };
}
