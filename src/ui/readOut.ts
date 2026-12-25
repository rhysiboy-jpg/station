// What the player is told over play, and only has to read (#363): a briefing, a challenge's result, the station abandoned.
import { keyUsed } from "./heldKey";

export interface ReadOut {
  /** It has just been shown. */
  opened(): void;
  /** It has just been hidden. */
  closed(): void;
}

/**
 * Gives one of these the focus while it shows, so that it's read out by its name, and gives the focus back afterwards.
 * It takes the focus itself, not its button, so a key meant for the game doesn't put it away unread; Enter does, where
 * `done` is the only answer.
 */
export function bindReadOut(dialog: HTMLElement, done: HTMLElement | null): ReadOut {
  let had: Element | null = null;
  dialog.tabIndex = -1;
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target === dialog) done?.click();
  });
  return {
    opened() {
      had = document.activeElement;
      dialog.focus({ preventScroll: true });
      keyUsed();
    },
    closed() {
      if (had instanceof HTMLElement && had !== document.body) had.focus({ preventScroll: true });
      keyUsed();
    },
  };
}
