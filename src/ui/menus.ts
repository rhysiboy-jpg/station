// The screens over the game on the page (#356): one shows at a time, filled just before it shows, with the focus and
// the keyboard kept inside it. Which one shows, and where Back goes, is screens.ts's.
import { bindDescriptions } from "./descriptions";
import { keyUsed } from "./heldKey";
import { onlyThis } from "./only";
import { atTitle, back, escDoes, movedChoice, NOTHING_OPEN, opened, type Screen, type Screens, showing } from "./screens";

export interface Menus {
  /** The screen showing, or null while the game is played. */
  showing(): Screen | null;
  /** Whether the player is at the title, or on a screen opened from it: no game is being played. */
  atTitle(): boolean;
  open(screen: Screen): void;
  /** Closes them all: the game is being played. */
  close(): void;
}

export interface MenuActions {
  /** Fills a screen with what's true now, just before it shows. `cameBack`: from a screen opened from it. */
  fill: Record<Screen, (cameBack: boolean) => void>;
  /** A screen has opened or closed. */
  changed(): void;
}

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]";
const seen = (el: Element): el is HTMLElement => el instanceof HTMLElement && el.getClientRects().length > 0;

/**
 * Binds the page's screens. In their markup, `data-screen` names one, `data-menu` is a list the arrow keys go through,
 * `data-open` opens a screen and `data-back` goes back.
 */
export function bindMenus(actions: MenuActions): Menus {
  const layer = document.getElementById("screens") as HTMLElement;
  const sections = [...layer.querySelectorAll<HTMLElement>("[data-screen]")];
  let screens: Screens = [];
  let letGo: (() => void) | null = null;
  /** What had the focus in the game when a screen opened over it. */
  let inGame: Element | null = null;

  const describe = bindDescriptions(layer);

  const section = () => sections.find((s) => s.dataset.screen === showing(screens));
  const items = (menu: Element) => [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(seen);
  /** Marks a menu's choice. The mark is its own, so it's there when the page hasn't the keyboard's focus yet. */
  const mark = (item: Element): void => {
    for (const other of item.closest("[data-menu]")?.querySelectorAll(".chosen") ?? []) other.classList.remove("chosen");
    item.classList.add("chosen");
  };

  const show = (next: Screens): void => {
    const from = showing(screens);
    const cameBack = next.length < screens.length;
    screens = next;
    const now = showing(screens);
    document.body.classList.toggle("at-title", atTitle(screens));
    layer.hidden = now === null;
    for (const s of sections) s.hidden = s.dataset.screen !== now;
    keyUsed();
    if (now === null) {
      letGo?.();
      letGo = null;
      // The focus goes back to what had it; or to nothing, so that the game has the keys at once.
      if (inGame instanceof HTMLElement && inGame !== document.body) inGame.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
    } else {
      if (!letGo) inGame = document.activeElement;
      letGo ??= onlyThis(layer);
      actions.fill[now](cameBack);
      // Back where the player left it, or at the start.
      const all = [...(section()?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(seen);
      const start = (cameBack && all.find((el) => el.dataset.open === from)) || all.find((el) => el.matches("[data-first]")) || all[0];
      start?.focus({ preventScroll: true });
      // Without the page's focus, no focus event says so.
      if (start?.closest("[data-menu]")) mark(start);
      describe(start ?? null);
    }
    actions.changed();
  };

  layer.addEventListener("focusin", (e) => {
    const item = (e.target as Element).closest("[data-menu] button");
    if (item) mark(item);
  });
  // The mouse chooses what it's over, so there's only ever one choice shown.
  layer.addEventListener("pointermove", (e) => {
    const item = e.pointerType === "mouse" && (e.target as Element).closest<HTMLButtonElement>("[data-menu] button:not(:disabled)");
    if (item && !item.classList.contains("chosen")) item.focus({ preventScroll: true });
  });
  layer.addEventListener("click", (e) => {
    const target = e.target as Element;
    const to = target.closest<HTMLElement>("[data-open]")?.dataset.open;
    if (to) show(opened(screens, to as Screen));
    else if (target.closest("[data-back]")) show(back(screens));
  });
  window.addEventListener("keydown", (e) => {
    if (showing(screens) === null || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.key === "Escape") {
      if (escDoes(screens, NOTHING_OPEN) !== "back") return;
      // It's used up: back in the game, the same press doesn't open the Pause screen again.
      e.preventDefault();
      return show(back(screens));
    }
    // A screen's menu answers from anywhere on it but a field with keys of its own.
    const on = e.target instanceof Element ? e.target : null;
    if (on?.matches("input, select, textarea")) return;
    const menu = on?.closest("[data-menu]") ?? section()?.querySelector("[data-menu]");
    if (!menu) return;
    const all = items(menu);
    const at = all.findIndex((item) => item.classList.contains("chosen"));
    if (e.key === "Enter" && !on?.matches("button, a")) all[at]?.click();
    const to = movedChoice(at, e.key, all.length);
    if (to === null) return;
    e.preventDefault();
    all[to]?.focus();
  });

  return {
    showing: () => showing(screens),
    atTitle: () => atTitle(screens),
    open: (screen) => show(opened(screens, screen)),
    close: () => {
      // On to another game, or something else to do in this one.
      inGame = null;
      if (screens.length > 0) show([]);
    },
  };
}
