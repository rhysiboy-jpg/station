// The shelter prompt (#160): before each pass of the debris crossing, and
// while it's under way, the player chooses: shelter the crew in the escape
// vehicles (safe from being stranded, but no jobs), or keep them working.
// "Keep working" puts the prompt away for that pass.
import { crossingStatus, TICKS_PER_ORBIT, TICKS_PER_SECOND_AT_1X, type Station, CROSSING } from "../sim";
import { orbitsLong } from "./words";

export interface ShelterPrompt {
  pass: number;
  title: string;
  text: string;
}

/** What the prompt says now, or null when there's nothing to choose. Pure. */
export function shelterPrompt(station: Station): ShelterPrompt | null {
  const x = crossingStatus(station);
  if (!x || !x.canShelter) return null;
  const seconds = Math.max(0, Math.ceil(x.ticks / TICKS_PER_SECOND_AT_1X));
  const crew = station.modules.reduce((sum, m) => sum + m.crew, 0);
  const when =
    x.phase === "pass"
      ? `Pass ${x.pass} of ${x.passes} is under way: ${seconds}s left at 1×.`
      : `Pass ${x.pass} of ${x.passes} begins in ${seconds}s at 1× and lasts ${orbitsLong(CROSSING.passOrbits * TICKS_PER_ORBIT)} (${Math.round((CROSSING.passOrbits * TICKS_PER_ORBIT) / TICKS_PER_SECOND_AT_1X)}s).`;
  return {
    pass: x.pass,
    title: `Debris crossing: pass ${x.pass} of ${x.passes}`,
    text:
      `${when} Shelter the ${crew} crew in the escape vehicles, hatches shut: they can't be stranded, but do no jobs until the pass is over. ` +
      "Or keep them working, to patch leaks as they come, at the risk of being stranded.",
  };
}

export interface ShelterPopupActions {
  /** Shelter the crew; false if the game refused (it says why). */
  shelter(): boolean;
  /** Pause through the clock while it's open (#224). */
  pause(): void;
  /** It's closed: the clock may resume. */
  resume(): void;
}

export interface ShelterPopup {
  isOpen(): boolean;
  render(station: Station): void;
  /** Another station (#225): forget the passes the player chose to work through, and close. */
  reset(): void;
}

export function bindShelterPopup(actions: ShelterPopupActions): ShelterPopup {
  const popup = document.getElementById("shelter-popup") as HTMLElement;
  const title = document.getElementById("shelter-popup-title") as HTMLElement;
  const text = document.getElementById("shelter-popup-text") as HTMLElement;
  /** Passes the player chose to keep working through. */
  const working = new Set<number>();
  let pass: number | null = null;
  document.getElementById("shelter-popup-shelter")?.addEventListener("click", () => {
    if (actions.shelter()) {
      popup.hidden = true;
      actions.resume();
    }
  });
  document.getElementById("shelter-popup-work")?.addEventListener("click", () => {
    if (pass !== null) working.add(pass);
    popup.hidden = true;
    actions.resume();
  });
  return {
    isOpen: () => !popup.hidden,
    reset() {
      working.clear();
      pass = null;
      if (!popup.hidden) actions.resume();
      popup.hidden = true;
    },
    render(station) {
      const prompt = shelterPrompt(station);
      // It waits for the chapter's briefing to be read.
      const briefing = document.getElementById("briefing");
      if (!prompt || working.has(prompt.pass) || (briefing && !briefing.hidden)) {
        if (!popup.hidden) actions.resume();
        popup.hidden = true;
        pass = null;
        return;
      }
      if (popup.hidden) actions.pause();
      pass = prompt.pass;
      popup.hidden = false;
      title.textContent = prompt.title;
      text.textContent = prompt.text;
    },
  };
}
