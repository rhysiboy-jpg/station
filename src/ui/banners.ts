// The two full-screen announcements: the station abandoned (the only game
// over) and a challenge won or failed. Each shows once and pauses the game.
import { keepsOneSave, orbitOf, type Station, stationReadings } from "../sim";
import { recordScore, scoreBreakdown } from "./bests";
import { pointWords } from "./gameWords";
import { bindReadOut } from "./readOut";
import type { EarlierPoint } from "./savedGames";

const ABANDONED_BECAUSE: Record<NonNullable<Station["abandonedBecause"]>, string> = {
  temperature: "the modules they could reach had overheated",
  o2: "the modules they could reach were short of oxygen",
  co2: "the air in the modules they could reach had too much CO₂",
  pressure: "the modules they could reach had lost their air",
  water: "the water had run out",
  food: "the food had run out",
  room: "the modules fit to hold them had no room left",
  smoke: "the modules they could reach were full of smoke",
};

export interface Banners {
  /** Show whichever banner the station now calls for, once. */
  update(station: Station): void;
  /** A station was swapped in: anything already over in it has had its moment. */
  reset(station: Station): void;
}

const resultKey = (station: Station) => {
  const run = station.challenge;
  return run && run.outcome !== "running" ? `${run.id}@${run.startTick}` : null;
};

export interface BannerActions {
  /** Each banner pauses through the clock while it shows, and lets it resume once closed (#224). */
  pause(by: string): void;
  resume(by: string): void;
  changed(): void;
  /** The game's Earlier points (#355), and going back to one. */
  earlierPoints(): EarlierPoint[];
  goBack(point: EarlierPoint): void;
}

export function createBanners(actions: BannerActions): Banners {
  const abandoned = document.getElementById("abandoned") as HTMLElement;
  const result = document.getElementById("challenge-result") as HTMLElement;
  const abandonedClose = document.getElementById("abandoned-close") as HTMLElement;
  const resultClose = document.getElementById("challenge-result-close") as HTMLElement;
  // An abandoned station has more than one answer, so none is given for the player.
  const [abandonedOut, resultOut] = [bindReadOut(abandoned, null), bindReadOut(result, resultClose)];
  let abandonedSeen = false;
  let resultShownFor: string | null = null;

  abandonedClose.addEventListener("click", () => {
    abandonedSeen = true;
    abandoned.hidden = true;
    abandonedOut.closed();
    actions.resume("abandoned");
    actions.changed();
  });
  resultClose.addEventListener("click", () => {
    result.hidden = true;
    resultOut.closed();
    actions.resume("challenge-result");
  });

  return {
    update(station) {
      const showAbandoned = station.abandoned && !abandonedSeen;
      if (showAbandoned && abandoned.hidden) {
        actions.pause("abandoned");
        const why = station.abandonedBecause ? ABANDONED_BECAUSE[station.abandonedBecause] : "nowhere fit was left";
        const text = document.getElementById("abandoned-text");
        const orbit = orbitOf(station).orbit;
        if (text) {
          text.textContent = station.campaign
            ? keepsOneSave(station)
              ? `On orbit ${orbit} the crew left in their escape vehicles: ${why}. This campaign is over: a Hard campaign keeps one save, so there's no going back. Start a new campaign.`
              : `On orbit ${orbit} the crew left in their escape vehicles: ${why}. This campaign is over. Go back to a recent save, or start again.`
            : `On orbit ${orbit} the crew returned to Earth: ${why}. You can keep looking at what went wrong, or start again.`;
        }
        // In a campaign, offer the starts of its chapters and its last few orbits.
        const backups = document.getElementById("abandoned-backups");
        if (backups) {
          backups.replaceChildren();
          // A single-save campaign (#248) has nothing to go back to.
          if (station.campaign && !keepsOneSave(station)) {
            const points = actions.earlierPoints();
            const chapters = points.filter((p) => p.kind === "chapter");
            const orbits = points.filter((p) => p.kind === "orbit" && p.number < orbit).reverse();
            for (const point of [...chapters, ...orbits]) {
              const button = document.createElement("button");
              button.type = "button";
              button.textContent = pointWords(point);
              button.addEventListener("click", () => actions.goBack(point));
              backups.append(button);
            }
          }
          backups.hidden = backups.childElementCount === 0;
        }
        abandoned.hidden = false;
        abandonedOut.opened();
      }
      abandoned.hidden = !showAbandoned;

      const key = resultKey(station);
      if (key && key !== resultShownFor && !station.abandoned) {
        resultShownFor = key;
        const progress = stationReadings(station).challenge;
        const won = station.challenge?.outcome === "won";
        result.classList.toggle("won", won);
        const title = document.getElementById("challenge-result-title");
        const text = document.getElementById("challenge-result-text");
        if (title) title.textContent = won ? "Challenge complete" : "Challenge failed";
        if (text) {
          if (won && progress?.score && station.challenge) {
            const best = recordScore(station.challenge.id, progress.score);
            const timed = progress.challenge.goals.length > 0;
            text.textContent = `${progress.challenge.name}: done, on orbit ${orbitOf(station).orbit}. Score ${scoreBreakdown(progress.score, timed)}.${best ? " A new personal best!" : ""} Fewer parts score higher: try it leaner.`;
          } else {
            text.textContent = `${progress?.challenge.name}: ${progress?.failedBecause ?? ""} Fix the station and try again from the Challenge panel.`;
          }
        }
        result.hidden = false;
        resultOut.opened();
        actions.pause("challenge-result");
      }
    },
    reset(station) {
      // Another station (#225): an old banner doesn't stay up over it.
      abandoned.hidden = true;
      result.hidden = true;
      abandonedSeen = false;
      resultShownFor = resultKey(station);
    },
  };
}
