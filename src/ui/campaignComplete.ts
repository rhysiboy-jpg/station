// Campaign complete (#243): the run's record in words, the personal best per
// orbit type and difficulty beside the sandbox's, and the screen that closes
// into Free play. A first Campaign complete opens geostationary orbit (#245).
import { AMBITIONS, BLOCS, DIFFICULTIES, ORBITS, type BlocId, type CampaignRecord, type OrbitType, type Station } from "../sim";
import { readRecord, remember } from "./browserStore";
import { money, upper } from "./words";

const KEY = "orbitwright.campaignBests";

/** The record's rows, as the screen lists them. */
export function recordRows(r: CampaignRecord): { label: string; value: string }[] {
  const blocs = (ids: readonly BlocId[]) => (ids.length === 0 ? "none" : ids.map((b) => BLOCS[b].short).join(", "));
  return [
    { label: "Orbits", value: String(r.orbits) },
    { label: "Difficulty", value: DIFFICULTIES[r.difficulty].name },
    { label: "Orbit", value: upper(ORBITS[r.orbit ?? "LEO"].name) },
    { label: "Seed", value: String(r.seed) },
    { label: "Money at the end", value: money(r.money) },
    { label: "Peak public interest", value: r.peakInterest.toFixed(0) },
    { label: "Contracts completed", value: String(r.contracts) },
    { label: "Breakthroughs", value: blocs(r.breakthroughs) },
    { label: "Favoured", value: blocs(r.favoured) },
    // Free play (#252): the Ambitions met, each with its orbit, and the orbits since.
    ...(r.freePlayOrbits !== undefined ? [{ label: "Orbits in Free play", value: String(r.freePlayOrbits) }] : []),
    ...(r.ambitions !== undefined
      ? [{ label: "Ambitions met", value: r.ambitions.length === 0 ? "none yet" : r.ambitions.map((a) => `${AMBITIONS.find((x) => x.id === a.id)?.name ?? a.id} (orbit ${a.orbit})`).join(", ") }]
      : []),
  ];
}


/** Where a best is kept: by difficulty alone in low Earth orbit, as before geostationary; prefixed elsewhere (#245). */
const bestKey = (difficulty: CampaignRecord["difficulty"], orbit: OrbitType = "LEO") => (orbit === "LEO" ? difficulty : `${orbit}:${difficulty}`);

const bests = () => readRecord(KEY);

/** The best so far on a difficulty, in an orbit type: the fewest orbits to Campaign complete. */
export function campaignBestFor(difficulty: CampaignRecord["difficulty"], orbit: OrbitType = "LEO"): number | undefined {
  const best = bests()[bestKey(difficulty, orbit)];
  return typeof best === "number" ? best : undefined;
}

/** The kinds of campaign completed, one for each best. */
export const campaignsCompleted = (): Pick<CampaignRecord, "difficulty" | "orbit">[] =>
  (Object.keys(ORBITS) as OrbitType[]).flatMap((orbit) =>
    (Object.keys(DIFFICULTIES) as CampaignRecord["difficulty"][]).flatMap((difficulty) => (campaignBestFor(difficulty, orbit) === undefined ? [] : [{ difficulty, orbit }])),
  );

/** Whether geostationary is open for a new game (#245): any campaign has been completed. */
export const geostationaryOpen = (): boolean => Object.values(bests()).some((best) => typeof best === "number");

/** Records a finished campaign. Returns true if it beats the previous best on its orbit and difficulty (or is the first). */
export function recordCampaign(r: CampaignRecord): boolean {
  const previous = campaignBestFor(r.difficulty, r.orbit);
  if (previous !== undefined && previous <= r.orbits) return false;
  // Storage blocked: still a best for this visit.
  remember(KEY, JSON.stringify({ ...bests(), [bestKey(r.difficulty, r.orbit)]: r.orbits }));
  return true;
}

/** The line under the record: a new best, or the one to beat. */
export function bestLine(r: CampaignRecord, isBest: boolean, previous: number | undefined): string {
  const on = `${DIFFICULTIES[r.difficulty].name}${(r.orbit ?? "LEO") === "LEO" ? "" : ` in ${ORBITS[r.orbit ?? "LEO"].name}`}`;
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
      const key = `${r.orbit ?? "LEO"}:${r.difficulty}:${r.seed}:${r.orbits}`;
      if (recordedFor !== key) {
        const previous = campaignBestFor(r.difficulty, r.orbit);
        const wasOpen = geostationaryOpen();
        best.textContent = bestLine(r, recordCampaign(r), previous) + (wasOpen ? "" : " Geostationary orbit is now open for a new game.");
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
