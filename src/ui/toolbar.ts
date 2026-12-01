// The campaign's bar of buttons along the bottom, as management games do it:
// each button opens one window (Chapter, Contracts, Launches, Jobs,
// Development, Ledger), one at a time, and shows a badge when there's
// something to see. Icons are drawn inline in the schematic style: thin
// strokes in the current text colour, so they follow the palette.
import { campaignOf, type Station } from "../sim";

export type WindowId = "chapter" | "contracts" | "launches" | "jobs" | "development" | "ledger";

interface ToolbarButton {
  id: WindowId;
  label: string;
  /** SVG path data on a 24×24 grid, stroked. */
  icon: string;
}

// One idea per icon, readable at 20 px: a flag for the chapter's goal, a
// clipboard with a tick for contracts, a rocket for launches, a spanner for
// crew jobs, a flask for development, and rising bars for the ledger.
const BUTTONS: ToolbarButton[] = [
  { id: "chapter", label: "Chapter", icon: "M6 21V4M6 4h11l-2 4 2 4H6" },
  { id: "contracts", label: "Contracts", icon: "M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 13.5l2.5 2.5 4.5-5" },
  {
    id: "launches",
    label: "Launches",
    icon: "M12 3c3 2.5 4 6 4 10l-2 3h-4l-2-3c0-4 1-7.5 4-10zM12 9.5a1.5 1.5 0 1 0 0 .01M8 13l-3 4h4M16 13l3 4h-4M10.5 19l1.5 2 1.5-2",
  },
  { id: "jobs", label: "Jobs", icon: "M14.5 5.5a4 4 0 0 0 4.8 5.2L12 18l-2.5 2.5-3-3L9 15l7.3-7.3a4 4 0 0 0-1.8-2.2z" },
  { id: "development", label: "Development", icon: "M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9" },
  { id: "ledger", label: "Ledger", icon: "M4 20h16M7 20v-6M11 20v-9M15 20v-4M19 20V7" },
];

const TITLES: Record<WindowId, string> = {
  chapter: "Chapter",
  contracts: "Contracts",
  launches: "Launches",
  jobs: "Jobs",
  development: "Development",
  ledger: "Ledger, cargo and news",
};

/** A badge for each button: a count, and whether it needs the player now. */
function badges(station: Station): Partial<Record<WindowId, { text: string; alert: boolean }>> {
  const c = campaignOf(station);
  if (!c) return {};
  const met = c.milestones.filter((m) => m.met).length;
  const developing = c.unlocks.filter((u) => u.status === "developing").length;
  return {
    ...(c.milestones.length > 0 ? { chapter: { text: `${met}/${c.milestones.length}`, alert: false } } : {}),
    ...(c.contracts.length > 0 ? { contracts: { text: String(c.contracts.length), alert: false } } : {}),
    // A module waiting for a port needs the player; otherwise count launches on their way.
    ...(c.arrivals.length > 0
      ? { launches: { text: String(c.arrivals.length), alert: true } }
      : c.launches.length > 0
        ? { launches: { text: String(c.launches.length), alert: false } }
        : {}),
    ...(c.jobs.length > 0 ? { jobs: { text: String(c.jobs.length), alert: false } } : {}),
    ...(developing > 0 ? { development: { text: String(developing), alert: false } } : {}),
  };
}

export interface Toolbar {
  open(id: WindowId): void;
  close(): void;
  /** Whether a window is open: Esc closes it before anything else. */
  isOpen(): boolean;
  render(station: Station): void;
}

export function bindToolbar(): Toolbar {
  const bar = document.getElementById("toolbar") as HTMLElement;
  const win = document.getElementById("window") as HTMLElement;
  const title = document.getElementById("window-title") as HTMLElement;
  let current: WindowId | null = null;

  bar.innerHTML = BUTTONS.map(
    (b) =>
      `<button type="button" class="tool" data-window="${b.id}" aria-label="${b.label}" aria-pressed="false" title="${b.label}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${b.icon}" /></svg>` +
      `<span class="tool-label">${b.label}</span><span class="tool-badge" hidden></span></button>`,
  ).join("");

  const show = (id: WindowId | null) => {
    current = id;
    win.hidden = id === null;
    for (const page of win.querySelectorAll<HTMLElement>("[data-page]")) page.hidden = page.dataset.page !== id;
    for (const button of bar.querySelectorAll<HTMLButtonElement>("[data-window]")) {
      button.setAttribute("aria-pressed", String(button.dataset.window === id));
    }
    if (id) {
      title.textContent = TITLES[id];
      win.setAttribute("aria-label", TITLES[id]);
    }
  };
  bar.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-window]")?.dataset.window as WindowId | undefined;
    if (id) show(current === id ? null : id);
  });
  document.getElementById("window-close")?.addEventListener("click", () => show(null));
  show(null);

  return {
    open: (id) => show(id),
    close: () => show(null),
    isOpen: () => current !== null,
    render(station) {
      const all = badges(station);
      for (const button of bar.querySelectorAll<HTMLButtonElement>("[data-window]")) {
        const badge = button.querySelector<HTMLElement>(".tool-badge") as HTMLElement;
        const b = all[button.dataset.window as WindowId];
        badge.hidden = !b;
        if (b && badge.textContent !== b.text) badge.textContent = b.text;
        badge.classList.toggle("alert", b?.alert === true);
      }
    },
  };
}
