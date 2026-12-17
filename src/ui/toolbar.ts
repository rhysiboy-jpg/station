// The campaign's bar of buttons along the bottom, as management games do it:
// each button opens one window (Mission, Contracts, Launches, Crew,
// Research, Cargo, Money), one at a time, and shows a badge when there's
// something to see. Icons are drawn inline in the schematic style: thin
// strokes in the current text colour, so they follow the palette.
import { type Station, stationReadings } from "../sim";
import { contractsProgress, launchesProgress, type ButtonProgress } from "./buttonProgress";
import { patch } from "./patch";
import { esc } from "./html";

export type WindowId = "chapter" | "contracts" | "launches" | "jobs" | "development" | "cargo" | "money";

interface ToolbarButton {
  id: WindowId;
  label: string;
  /** SVG path data on a 24×24 grid, stroked. */
  icon: string;
}

// One idea per icon, readable at 20 px: a flag for the mission's goals, a
// clipboard with a tick for contracts, a rocket for launches, a person for the
// crew, a flask for research, a crate for cargo, and a coin for money.
export const BUTTONS: ToolbarButton[] = [
  { id: "chapter", label: "Mission", icon: "M6 21V4M6 4h11l-2 4 2 4H6" },
  { id: "contracts", label: "Contracts", icon: "M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 13.5l2.5 2.5 4.5-5" },
  {
    id: "launches",
    label: "Launches",
    icon: "M12 3c3 2.5 4 6 4 10l-2 3h-4l-2-3c0-4 1-7.5 4-10zM12 9.5a1.5 1.5 0 1 0 0 .01M8 13l-3 4h4M16 13l3 4h-4M10.5 19l1.5 2 1.5-2",
  },
  { id: "jobs", label: "Crew", icon: "M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2" },
  { id: "development", label: "Research", icon: "M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9" },
  { id: "cargo", label: "Cargo", icon: "M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9" },
  { id: "money", label: "Money", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2a2.5 2 0 0 1-2.5-1.5M12 6v1.5M12 16.5V18" },
];

const TITLES: Record<WindowId, string> = {
  chapter: "Mission",
  contracts: "Contracts",
  launches: "Launches",
  jobs: "Crew jobs",
  development: "Research",
  cargo: "Cargo hold",
  money: "Money and news",
};

/** A badge for each button: a count, and whether it needs the player now. */
function badges(station: Station): Partial<Record<WindowId, { text: string; alert: boolean }>> {
  const c = stationReadings(station).campaign;
  if (!c) return {};
  const met = c.milestones.filter((m) => m.met).length;
  const developing = c.unlocks.filter((u) => u.status === "developing").length;
  const waiting = Object.values(c.cargo.equipment).reduce((sum, n) => sum + (n ?? 0), 0);
  return {
    ...(c.milestones.length > 0 ? { chapter: { text: `${met}/${c.milestones.length}`, alert: false } } : {}),
    ...(c.contracts.length > 0 ? { contracts: { text: String(c.contracts.length), alert: false } } : {}),
    // Something waiting in orbit for a port, or a crew decision, needs the player; otherwise count launches on their way.
    ...(c.arrivals.length + c.decisions.length > 0
      ? { launches: { text: String(c.arrivals.length + c.decisions.length), alert: true } }
      : c.launches.length > 0
        ? { launches: { text: String(c.launches.length), alert: false } }
        : {}),
    ...(c.jobs.length > 0 ? { jobs: { text: String(c.jobs.length), alert: false } } : {}),
    ...(developing > 0 ? { development: { text: String(developing), alert: false } } : {}),
    // Equipment waiting in the hold to be installed.
    ...(waiting > 0 ? { cargo: { text: String(waiting), alert: false } } : {}),
  };
}

export interface Toolbar {
  open(id: WindowId): void;
  close(): void;
  /** Whether a window is open: Esc closes it before anything else. */
  isOpen(): boolean;
  render(station: Station): void;
}

/** `opened` runs whenever a window opens, so a half-finished placement can be cancelled. */
export function bindToolbar(opened: () => void = () => {}): Toolbar {
  const bar = document.getElementById("toolbar") as HTMLElement;
  const win = document.getElementById("window") as HTMLElement;
  const title = document.getElementById("window-title") as HTMLElement;
  let current: WindowId | null = null;

  bar.innerHTML = BUTTONS.map(
    (b) =>
      `<button type="button" class="tool" data-window="${b.id}" aria-label="${esc(b.label)}" aria-pressed="false" title="${esc(b.label)}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${b.icon}" /></svg>` +
      `<span class="tool-label">${b.label}</span><span class="tool-badge" hidden></span>` +
      (b.id === "contracts" || b.id === "launches" ? `<span class="tool-fill" hidden></span><span class="tool-pop" role="tooltip" hidden></span>` : "") +
      `</button>`,
  ).join("");

  const show = (id: WindowId | null) => {
    current = id;
    win.hidden = id === null;
    for (const page of win.querySelectorAll<HTMLElement>("[data-page]")) page.hidden = page.dataset.page !== id;
    for (const button of bar.querySelectorAll<HTMLButtonElement>("[data-window]")) {
      button.setAttribute("aria-pressed", String(button.dataset.window === id));
    }
    if (id) {
      opened();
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
      // The Contracts and Launches buttons fill for whatever finishes soonest, and list them all on hover (#121).
      const c = stationReadings(station).campaign;
      const progress: Partial<Record<WindowId, ButtonProgress>> = c
        ? { contracts: contractsProgress(c.contracts), launches: launchesProgress(c.launches) }
        : {};
      const contractsAlert = progress.contracts?.alert === true;
      if (contractsAlert && all.contracts) all.contracts = { ...all.contracts, alert: true };
      for (const [id, p] of Object.entries(progress) as [WindowId, ButtonProgress][]) {
        const button = bar.querySelector<HTMLButtonElement>(`[data-window="${id}"]`);
        const fill = button?.querySelector<HTMLElement>(".tool-fill");
        const pop = button?.querySelector<HTMLElement>(".tool-pop");
        if (!button || !fill || !pop) continue;
        fill.hidden = p.fill === null;
        fill.style.width = `${((p.fill ?? 0) * 100).toFixed(1)}%`;
        fill.classList.toggle("alert", p.alert);
        pop.hidden = p.list.length === 0;
        const next = document.createElement("span");
        next.innerHTML = p.list
          .map(
            (item) =>
              `<span class="pop-item"><span class="pop-title">${esc(item.title)}</span>` +
              (item.lights ? `<span class="pop-lights">${item.lights.map((l) => `<span class="light ${l}"></span>`).join("")}</span>` : "") +
              `<span class="pop-detail">${esc(item.detail)}</span>` +
              `<span class="job-bar"><span style="width:${Math.round(item.share * 100)}%"></span></span></span>`,
          )
          .join("");
        if (!patch(pop, next)) pop.replaceChildren(...next.childNodes);
      }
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
