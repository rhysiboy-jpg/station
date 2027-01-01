// What an option does, said in one place on its screen (#398) for whatever is pointed at or has the focus. The words
// are the option's own description, which is what a screen reader reads, so the two can't differ. A screen without a
// `data-help` strip says nothing.

/** What the last of these ids says: one before it is already in sight beside the option. */
const words = (ids: string | null): string => document.getElementById((ids ?? "").split(" ").at(-1) ?? "")?.textContent ?? "";

/** The option with a description at this place on the page: in a setting's row, the one chosen there. */
function optionAt(target: Element): Element | null {
  const own = target.closest(".choice, [aria-describedby]");
  if (own) return own.matches("[aria-describedby]") ? own : own.querySelector("[aria-describedby]");
  const row = target.closest(".setting-row");
  return row && (row.querySelector("[aria-describedby]:checked") ?? row.querySelector("[aria-describedby]"));
}

/** Follows the pointer and the focus over the screens. Returns how to begin on a screen that has just opened, at what's chosen there. */
export function bindDescriptions(layer: HTMLElement): (at: Element | null) => void {
  /** What's described when nothing is pointed at: what had the focus, or was chosen, last. */
  let last: Element | null = null;

  const say = (option: Element | null): void => {
    const strip = option?.closest("[data-screen]")?.querySelector("[data-help]");
    if (!option || !strip) return;
    const name = option.getAttribute("data-name") ?? (words(option.getAttribute("aria-labelledby")) || option.textContent);
    (strip.querySelector("strong") as HTMLElement).textContent = name;
    (strip.querySelector("p") as HTMLElement).textContent = words(option.getAttribute("aria-describedby"));
  };
  const settle = (e: Event): void => {
    last = optionAt(e.target as Element) ?? last;
    say(last);
  };

  // Moving or pressing, not `pointerover`: that also comes when a screen opens or changes under a pointer left still,
  // which mustn't talk over the keyboard.
  for (const type of ["pointermove", "pointerdown"] as const) layer.addEventListener(type, (e) => say(optionAt(e.target as Element) ?? last));
  layer.addEventListener("pointerleave", () => say(last));
  layer.addEventListener("focusin", settle);
  layer.addEventListener("change", settle);

  return (at) => {
    last = at && optionAt(at);
    for (const text of at?.closest("[data-screen]")?.querySelectorAll("[data-help] > *") ?? []) text.textContent = "";
    say(last);
  };
}
