// A new game on the page (#358): its three screens, each with a choice already made. What was chosen stays while the
// player goes back and forth between them, and nothing is created until Launch. What they offer is newGame.ts's.
import { createCampaign, DEMO_CHAPTERS, DIFFICULTIES, ORBITS, readyMadeStation, type Difficulty, type OrbitType, type Station } from "../sim";
import { geostationaryOpen } from "./campaignComplete";
import { DEMO } from "./demo";
import { esc } from "./html";
import { patchDesigner, surprise } from "./missionPatch";
import { DIFFICULTIES_IN, difficultyEffects, gameChosen, orbitEffects, READY_MADE, started, type Mode } from "./newGame";
import type { Screen } from "./screens";
import { upper } from "./words";

export interface NewGameActions {
  /** Plays the game that's launched. */
  launch(station: Station): void;
  /** Draws a station's picture on a canvas. */
  picture(canvas: HTMLCanvasElement, station: Station): void;
  open(screen: Screen): void;
}

/** How long the first step shows before its pictures are drawn: going straight on doesn't wait for them. */
const SETTLE_MS = 120;
/** What each kind of game's picture is of: a campaign as it starts, and what can be built. */
const PICTURED: Record<Mode, () => Station> = { campaign: () => createCampaign(1), sandbox: readyMadeStation };

/** What a choice the demo leaves out says beside its name (#414). */
const IN_FULL = "In the full game";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** One of a set of choices, in a list: its name, what a player must see before choosing it, and what it means. */
const listed = (set: string, id: string, name: string, words: string, chosen: boolean, tag = "", locked = false): string =>
  `<label class="big choice"><input type="radio" name="${set}" value="${id}" aria-labelledby="${set}-${id}" aria-describedby="${tag ? `${set}-${id}-tag ` : ""}${set}-${id}-words"${chosen ? " checked" : ""}${locked ? " disabled" : ""} />` +
  `<span id="${set}-${id}">${esc(name)}</span>${tag ? `<small id="${set}-${id}-tag">${esc(tag)}</small>` : ""}</label><span id="${set}-${id}-words" hidden>${esc(words)}</span>`;

export function bindNewGame(actions: NewGameActions): Record<"new game" | "difficulty" | "mission", (cameBack: boolean) => void> {
  const form = { mode: el<HTMLFormElement>("new-game-form"), difficulty: el<HTMLFormElement>("difficulty-form"), mission: el<HTMLFormElement>("mission-form") };
  const designer = patchDesigner(el("mission-designer"));
  let game = READY_MADE;
  let settling = 0;

  if (DEMO) {
    (form.mode.querySelector('input[value="sandbox"]') as HTMLInputElement).disabled = true;
    el("mode-sandbox").insertAdjacentHTML("beforeend", ` <small>${IN_FULL}</small>`);
    el("mode-campaign-words").textContent += ` The demo has the first ${DEMO_CHAPTERS}, and your station can go on in the full game.`;
  }

  /** The focus starts on what's chosen, so the arrow keys change it and Enter goes on. */
  const startAt = (input: HTMLInputElement | null): void => {
    for (const other of input?.form?.querySelectorAll("[data-first]") ?? []) other.removeAttribute("data-first");
    input?.setAttribute("data-first", "");
  };

  const drawPictures = (): void => {
    clearTimeout(settling);
    settling = window.setTimeout(() => {
      if (form.mode.closest("[hidden]")) return;
      for (const mode of ["campaign", "sandbox"] as const) actions.picture(el<HTMLCanvasElement>(`picture-${mode}`), PICTURED[mode]());
    }, SETTLE_MS);
  };

  const showOrbits = (): void => {
    const host = el("orbit-choices");
    host.hidden = game.mode === "sandbox";
    const open = !DEMO && geostationaryOpen();
    if (!open) game = { ...game, orbit: "LEO" };
    host.innerHTML =
      `<legend>Orbit</legend>` +
      (["LEO", "GEO"] as const)
        .map((orbit) => {
          const locked = orbit === "GEO" && !open;
          return listed("orbit", orbit, upper(ORBITS[orbit].name), orbitEffects(orbit, game.difficulty.campaign), game.orbit === orbit, locked ? (DEMO ? IN_FULL : "Finish a campaign to unlock") : "", locked);
        })
        .join("");
  };

  form.mode.addEventListener("change", (e) => (game = { ...game, mode: (e.target as HTMLInputElement).value as Mode }));
  form.difficulty.addEventListener("change", (e) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === "orbit") game = { ...game, orbit: value as OrbitType };
    else {
      game = { ...game, difficulty: { ...game.difficulty, [game.mode]: value as Difficulty } };
      // How often launches come depends on both.
      showOrbits();
    }
  });
  const onSubmit = (of: HTMLFormElement, then: () => void): void =>
    of.addEventListener("submit", (e) => {
      e.preventDefault();
      then();
    });
  onSubmit(form.mode, () => actions.open("difficulty"));
  onSubmit(form.difficulty, () => actions.open("mission"));
  onSubmit(form.mission, () => actions.launch(started(game, designer.read(), Math.floor(Math.random() * 2 ** 32))));

  return {
    "new game": (cameBack) => {
      if (!cameBack) {
        game = READY_MADE;
        designer.show(surprise(designer.read()), false);
      }
      const chosen = form.mode.querySelector<HTMLInputElement>(`input[value="${game.mode}"]`);
      if (chosen) chosen.checked = true;
      startAt(chosen);
      drawPictures();
    },
    difficulty: () => {
      el("difficulty-title").textContent = game.mode === "campaign" ? "Difficulty and orbit" : "Difficulty";
      el("difficulty-choices").innerHTML =
        `<legend>Difficulty</legend>` +
        DIFFICULTIES_IN[game.mode]
          .map((id) => listed("difficulty", id, DIFFICULTIES[id].name, difficultyEffects(game.mode, id), game.difficulty[game.mode] === id, game.mode === "campaign" && DIFFICULTIES[id].singleSave ? "One save only" : ""))
          .join("");
      showOrbits();
      startAt(form.difficulty.querySelector<HTMLInputElement>('input[name="difficulty"]:checked'));
    },
    mission: () => {
      el("mission-game").textContent = gameChosen(game);
    },
  };
}
