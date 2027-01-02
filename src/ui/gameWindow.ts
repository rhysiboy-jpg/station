// The desktop version's window, from the page's side (#406): fullscreen or not, and quitting. None of it is there in a
// browser, where the player has the browser's own.
import { desktop } from "./desktop";
import { choose, SCREEN, settingNow } from "./settings";

/** Makes the window what the setting says. */
export const showScreen = (): void => desktop()?.window.fullscreen(settingNow(SCREEN) === "fullscreen");

/** `quit` closes the game once it's saved; `settingsShown` shows on the Settings screen what's chosen now. */
export function bindWindow({ quit, settingsShown }: { quit(): void; settingsShown(): void }): void {
  const window_ = desktop()?.window;
  if (!window_) return;
  for (const button of document.querySelectorAll<HTMLElement>("[data-quit]")) button.hidden = false;
  // The title's is made each time it's filled.
  document.getElementById("screens")?.addEventListener("click", (e) => {
    if ((e.target as Element).closest("[data-quit]")) quit();
  });
  window_.onClose(quit);
  window_.onFullscreen((on) => {
    choose(SCREEN, on ? "fullscreen" : "window");
    settingsShown();
  });
  // Before anything else hears it: Enter alone would press the button it's on.
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Enter" || !e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      choose(SCREEN, settingNow(SCREEN) === "fullscreen" ? "window" : "fullscreen");
      showScreen();
      settingsShown();
    },
    { capture: true },
  );
}
