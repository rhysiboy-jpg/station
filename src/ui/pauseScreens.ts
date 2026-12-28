// The Pause screen and This game on the page (#360): over the stopped game, everything that isn't playing it. What they
// say is gameWords.ts's and startPoints.ts's.
import { canExport, DIFFICULTIES, orbitOf, summaryOf, type Difficulty, type MissionPatch, type Station } from "../sim";
import { ask } from "./dialogs";
import { gameWords, pointWords } from "./gameWords";
import { esc } from "./html";
import { changeMission, showMission } from "./missionPatch";
import { DIFFICULTIES_IN, difficultyEffects } from "./newGame";
import type { EarlierPoint, Kept } from "./savedGames";
import { exportStation, saveWords } from "./saves";
import { choiceRow } from "./settingsScreen";
import { exportNote, goingBack, pointsNote, thisGameHolds } from "./startPoints";

export interface PauseActions {
  current(): Station;
  /** Saves the game now, and says how that went. */
  save(): Kept;
  earlierPoints(): EarlierPoint[];
  /** Plays on from an Earlier point. */
  goBack(point: EarlierPoint): void;
  /** Gives the mission this name and patch. */
  rename(mission: MissionPatch): void;
  setDifficulty(difficulty: Difficulty): void;
  restartTour(): void;
  quit(): void;
  say(text: string): void;
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const DIFFICULTY = "this-difficulty-choice";

/** An Earlier point to press, a row for the chapters and one for the last orbits. */
function pointRow(points: readonly EarlierPoint[], kind: EarlierPoint["kind"], title: string): string {
  const these = points.filter((p) => p.kind === kind);
  if (these.length === 0) return "";
  const picks = these.map((p) => `<button type="button" class="pick" data-point="${points.indexOf(p)}" aria-label="${esc(pointWords(p))}">${p.number}</button>`);
  return `<div class="picks"><span aria-hidden="true">${title}</span>${picks.join("")}</div>`;
}

/** Fills the two screens with the game being played, just before each shows. */
export function bindPauseScreens(actions: PauseActions): { pause(): void; "this game"(): void } {
  const exporting = el<HTMLButtonElement>("export-station");
  let points: EarlierPoint[] = [];

  const effects = Object.fromEntries(DIFFICULTIES_IN.sandbox.map((d) => [d, difficultyEffects("sandbox", d)]));
  const names = Object.fromEntries(DIFFICULTIES_IN.sandbox.map((d) => [d, DIFFICULTIES[d].name]));
  el("this-difficulty").innerHTML = choiceRow(DIFFICULTY, "Difficulty", effects, names);
  const difficulties = [...document.querySelectorAll<HTMLInputElement>(`input[name="${DIFFICULTY}"]`)];

  const thisGame = (): void => {
    const station = actions.current();
    const game = summaryOf(station);
    points = actions.earlierPoints();
    showMission(el("this-game"), game.mission);
    el("this-game-words").textContent = gameWords(game);
    exporting.disabled = !canExport(game);
    el("export-note").textContent = exportNote(game);
    // A button that can't be pressed can't be reached with the keyboard: what it waits for is in sight.
    el("export-note").hidden = canExport(game);
    el("earlier-note").textContent = pointsNote(game, points);
    el("earlier-points").innerHTML = pointRow(points, "chapter", "Start of chapter") + pointRow(points, "orbit", "Back to orbit");
    // A challenge is played as it was started: nothing about the design changes until it's over.
    for (const input of difficulties) {
      input.checked = input.value === station.difficulty;
      input.disabled = station.challenge?.outcome === "running";
    }
  };

  el("edit-patch").addEventListener("click", async () => {
    const mission = await changeMission(actions.current().mission);
    if (!mission) return;
    actions.rename(mission);
    thisGame();
  });
  exporting.addEventListener("click", () => {
    exportStation(actions.current());
    actions.say(`${actions.current().mission.name} exported.`);
  });
  el("earlier-points").addEventListener("click", async (e) => {
    const point = points[Number((e.target as Element).closest<HTMLElement>("[data-point]")?.dataset.point ?? -1)];
    const question = point && goingBack(summaryOf(actions.current()), point);
    if (point && (!question || (await ask(question)))) actions.goBack(point);
  });
  el("this-difficulty").addEventListener("change", (e) => {
    actions.setDifficulty((e.target as HTMLInputElement).value as Difficulty);
    thisGame();
  });
  el("restart-tour").addEventListener("click", actions.restartTour);
  el("quit").addEventListener("click", actions.quit);

  return {
    pause: () => {
      const station = actions.current();
      // Saved first: it may be what keeps this orbit as an Earlier point.
      el("save-state").textContent = `· ${saveWords(actions.save(), station).line}`;
      showMission(el("pause-mission"), station.mission);
      el("pause-words").textContent = `${DIFFICULTIES[station.difficulty].name} · Orbit ${orbitOf(station).orbit}`;
      el("this-game-holds").textContent = thisGameHolds(summaryOf(station), actions.earlierPoints());
    },
    "this game": thisGame,
  };
}
