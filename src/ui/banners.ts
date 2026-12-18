// The two full-screen announcements: the station abandoned (the only game
// over) and a challenge won or failed. Each shows once and pauses the game.
import { keepsOneSave, orbitOf, type Station, stationReadings } from "../sim";
import { recordScore, scoreBreakdown } from "./bests";
import { readBackups, readChapterSaves } from "./saves";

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

/** Each banner pauses through the clock while it shows, and lets it resume once closed (#224). */
export function createBanners(actions: { pause(by: string): void; resume(by: string): void; changed(): void; restore(save: string, orbit: number): void }): Banners {
  const abandoned = document.getElementById("abandoned") as HTMLElement;
  const result = document.getElementById("challenge-result") as HTMLElement;
  let abandonedSeen = false;
  let resultShownFor: string | null = null;

  document.getElementById("abandoned-close")?.addEventListener("click", () => {
    abandonedSeen = true;
    actions.resume("abandoned");
    actions.changed();
  });
  document.getElementById("challenge-result-close")?.addEventListener("click", () => {
    result.hidden = true;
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
        // In a campaign, offer the backups from the last few orbits.
        const backups = document.getElementById("abandoned-backups");
        if (backups) {
          backups.replaceChildren();
          // A single-save campaign (#248) has nothing to go back to.
          if (station.campaign && !keepsOneSave(station)) {
            for (const start of readChapterSaves(station.campaign.seed)) {
              const button = document.createElement("button");
              button.type = "button";
              button.textContent = `Start of chapter ${start.chapter}`;
              button.addEventListener("click", () => actions.restore(start.save, 0));
              backups.append(button);
            }
            for (const backup of readBackups(station.campaign.seed).filter((b) => b.orbit < orbit).reverse()) {
              const button = document.createElement("button");
              button.type = "button";
              button.textContent = `Back to orbit ${backup.orbit}`;
              button.addEventListener("click", () => actions.restore(backup.save, backup.orbit));
              backups.append(button);
            }
          }
          backups.hidden = backups.childElementCount === 0;
        }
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
