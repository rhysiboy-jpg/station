// Hints: a small popup beside whatever the player just tried, saying why it
// can't be done and what to do instead. On by default for first plays; the
// "Show hints" setting turns them off (the message bar still says why).
// The setting is a per-browser convenience, so it lives in local storage.
import { MODULE_TYPES } from "../sim";

const SETTING_KEY = "orbitwright.hints";
const SHOW_MS = 6000;

export function hintsEnabled(): boolean {
  try {
    return localStorage.getItem(SETTING_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setHintsEnabled(on: boolean): void {
  try {
    localStorage.setItem(SETTING_KEY, on ? "on" : "off");
  } catch {
    // Storage blocked: the setting lasts for this visit only.
  }
}

let popup: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Where a hint points: beside an element, or at a point on screen (client pixels). */
export type HintAnchor = Element | { x: number; y: number };

/** Shows a hint popup if hints are on. Returns whether it showed. */
export function showHint(anchor: HintAnchor, text: string): boolean {
  if (!hintsEnabled() || !text) return false;
  hideHint();
  const el = document.createElement("div");
  el.className = "hint";
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="hint-text"></span><button type="button" class="hint-close" aria-label="Dismiss hint">✕</button>`;
  (el.querySelector(".hint-text") as HTMLElement).textContent = text;
  el.querySelector(".hint-close")?.addEventListener("click", hideHint);
  document.body.append(el);
  place(el, anchor);
  popup = el;
  timer = setTimeout(hideHint, SHOW_MS);
  return true;
}

export function hideHint(): void {
  if (timer) clearTimeout(timer);
  popup?.remove();
  popup = undefined;
}

/** Positions the popup beside the anchor, kept inside the window. */
function place(el: HTMLElement, anchor: HintAnchor): void {
  const box =
    anchor instanceof Element
      ? anchor.getBoundingClientRect()
      : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 };
  const { width, height } = el.getBoundingClientRect();
  const margin = 8;
  // Prefer below the anchor; go above if there's no room.
  let top = box.bottom + margin;
  if (top + height > window.innerHeight - margin) top = box.top - height - margin;
  let left = box.left + box.width / 2 - width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
  top = Math.max(margin, top);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

/** What to try instead, for the refusals players meet most. The core says why; this says what next. */
export const NEXT_STEP: Partial<Record<string, string>> = {
  "not-connected": "Press R to rotate it, or move it so one of its ports meets a free port (the light marks on a module's edge).",
  overlaps: "Pick an empty spot on the grid.",
  "would-split": "Remove the modules beyond it first.",
  "core-node": "Everything grows from the station's first module, so it stays.",
  "wrong-port": "Docking ports (the rings) take spacecraft; module ports (the bars) take modules. Pick a port of the right kind.",
  "blocks-docking-port": "Keep the pink cells out from every docking port empty, so spacecraft can reach it.",
  "approach-blocked": "Turn it with R, or put it where the pink cells out from its docking ports are clear.",
  "in-approach": "Use a hardpoint that doesn't face the pink cells out from a docking port.",
  "crew-aboard": "Use − in the inspector to move its crew out first.",
  "no-beds": `Each habitat sleeps ${MODULE_TYPES.habitat.beds}: build another to add crew, or move crew between modules instead.`,
  "no-room": `Try a bigger module: a habitat holds ${MODULE_TYPES.habitat.maxCrew} and a lab ${MODULE_TYPES.lab.maxCrew}.`,
  unpressurised: "Crew can't work in truss: pick a pressurised module.",
  offline: "Fix what took it offline (look at its warnings), and it recovers on its own.",
  "challenge-running": "Give up the challenge from the Challenge panel to build again. You can still move crew.",
  blocked: "Another module sits on that face. Use a hardpoint on an open face.",
  "space-taken": "Remove that equipment, or use a hardpoint facing an empty cell.",
  "wrong-mount": "Internal equipment goes in a slot (click the module); external goes on a hardpoint (point at the empty cell beside it).",
  occupied: "Remove what's there first, from the inspector.",
  "nothing-to-undo": "",
  abandoned: "Start a new station from the Station section.",
};
