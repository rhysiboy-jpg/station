// When something goes wrong that the game can't put right (#408): it's noted, the game is saved if it can be, and the
// player is told what they can do about it. In the desktop version what's noted goes in a log they can send.
import { desktop } from "./desktop";
import { answered } from "./dialogs";
import { hostWords } from "./hostWords";

/** Notes an error, for whoever looks into it. */
export function note(what: string, error: unknown): void {
  console.error(what, error);
  desktop()?.log.note(`${what}: ${error instanceof Error ? error.stack || `${error.name}: ${error.message}` : String(error)}`);
}

/** Says what has happened, over everything else, and offers to start the game again. */
async function tell(title: string, text: string): Promise<void> {
  const dialog = document.getElementById("trouble") as HTMLDialogElement;
  // One at a time: the first is most likely what led to the next.
  if (dialog.open) return;
  (document.getElementById("trouble-title") as HTMLElement).textContent = title;
  (document.getElementById("trouble-text") as HTMLElement).textContent = text;
  if ((await answered(dialog)) === "again") location.reload();
}

export interface Saving {
  /** Saves the game being played, if there is one, and says how it went: "" when there was nothing to save. */
  save(): string;
  /** Stops its clock. */
  stop(): void;
}

/** How long a graphics card may take to come back, which it mostly does at once, before the player is told it hasn't. */
const BACK_WITHIN_MS = 3000;

/** Looks out for trouble. Returns what to do when each part of the game meets some. */
export function watchForTrouble({ save, stop }: Saving) {
  const told = new Set<string>();
  function unexpected(what: string, error: unknown): void {
    note(what, error);
    // Each is told once: the same one can come with every frame.
    const which = String((error as Error | null)?.message ?? error);
    if (told.has(which)) return;
    told.add(which);
    stop();
    void tell("Something went wrong", `${save()} You can close this and carry on. If the game doesn't work as it should, start it again.`.trim());
  }
  window.addEventListener("error", (e) => {
    // Not an error: a browser says so when a panel's size settles a frame late.
    if (/^ResizeObserver loop/.test(e.message)) return;
    unexpected("Unexpected error", e.error ?? e.message);
  });
  window.addEventListener("unhandledrejection", (e) => unexpected("Unexpected error", e.reason));

  return {
    unexpected,
    /** The game's pictures can't be drawn at all. The menus still work. */
    noGraphics(error: unknown): void {
      note("The graphics couldn't start", error);
      void tell("The graphics couldn't start", hostWords().noGraphics);
    },
    /** Watches the canvas: a graphics card can stop, when its driver is updated or it's asked too much. `back` draws it all again. */
    watchGraphics(canvas: HTMLCanvasElement, back: () => void): void {
      // The card's own name, which the program round the page can't always find.
      const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      const named = gl?.getExtension("WEBGL_debug_renderer_info");
      desktop()?.log.note(`The game is drawn by: ${gl ? String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "not WebGL"}`);
      let waiting = 0;
      canvas.addEventListener("webglcontextlost", () => {
        stop();
        const saved = save();
        note("The graphics stopped", "the card's memory was lost");
        clearTimeout(waiting);
        waiting = window.setTimeout(() => void tell("The graphics stopped", `${saved} ${hostWords().graphicsStopped}`.trim()), BACK_WITHIN_MS);
      });
      canvas.addEventListener("webglcontextrestored", () => {
        clearTimeout(waiting);
        const dialog = document.getElementById("trouble") as HTMLDialogElement;
        if (dialog.open && document.getElementById("trouble-title")?.textContent === "The graphics stopped") dialog.close();
        note("The graphics came back", "drawn again");
        back();
      });
    },
  };
}

/** Shows the ways to the log, which only the desktop version has. */
export function bindLog(): void {
  const log = desktop()?.log;
  if (!log) return;
  for (const button of document.querySelectorAll<HTMLElement>("[data-log]")) {
    button.hidden = false;
    button.addEventListener("click", () => log.open());
  }
}
