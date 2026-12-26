// The systems in the status panel (#369): one line each (power, heat, air,
// water, data, crew, and food in the campaign), always in the same order, with
// a bar where a level means something. White when all is well, yellow or red
// with a symbol when it isn't, so the whole station reads at a glance. Clicking
// a line opens that system's detail below and, for a network, shows its
// overlay: detail on demand, tied to the map. Each line's figure is its detail's
// headline row, from the same status lines, so there's one source for every number.
import type { Station } from "../sim";
import { type SystemBar, systemBar } from "./systemBars";
import { overlayKey, type OverlayKind } from "../view/overlays";
import { statusLines } from "./statusLines";
import { esc } from "./html";

export type SystemId = "power" | "heat" | "air" | "water" | "data" | "crew" | "food";

interface SystemLine {
  id: SystemId;
  label: string;
  /** SVG path data on a 24×24 grid, stroked, in its network's colour. */
  icon: string;
  /** The overlay it shows, if it's a network. */
  overlay?: OverlayKind;
  /** The detail row whose figure and colour the line shows. */
  headline: string;
  /** In the campaign, a different row: water lasts, counting the cargo hold. */
  campaignHeadline?: string;
  /** Shorten a long headline for the line. */
  short?: (text: string, level: string) => string;
  campaignOnly?: boolean;
}

const SYSTEMS: SystemLine[] = [
  { id: "power", label: "Power", icon: "M13 3 6 13h5l-1 8 8-11h-5z", overlay: "power", headline: "power-balance" },
  { id: "heat", label: "Heat", icon: "M10 13V5a2 2 0 0 1 4 0v8a4.5 4.5 0 1 1-4 0zM12 9v8", overlay: "heat", headline: "heat-worst" },
  {
    id: "air",
    label: "Air",
    icon: "M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7",
    overlay: "air",
    headline: "air-worst",
    // Low pressure (#155) leads the headline: then the air isn't stale, it's leaking. Smoke (#225) next.
    short: (text, level) => {
      const off = level.includes("bad") || level.includes("warn");
      if (off && /^\d+(\.\d)? kPa/.test(text)) return "Leaking";
      if (off && /^Smoke /.test(text)) return "Smoky";
      return level.includes("bad") ? "Unsafe" : level.includes("warn") ? "Stale" : "Good";
    },
  },
  // Water as how full the tanks are; data as the rate sent to Earth.
  {
    id: "water",
    label: "Water",
    icon: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z",
    overlay: "water",
    headline: "water-total",
    campaignHeadline: "water-left",
    short: (text) => {
      const [stored = 0, capacity = 0] = text.split(/ \/ | kg/).map(Number);
      return capacity > 0 ? `${Math.round((stored / capacity) * 100)}%` : text;
    },
  },
  { id: "data", label: "Data", icon: "M5 14a8 8 0 0 0 8 6M4 9l11 11M9.5 14.5 15 9M15 4a5 5 0 0 1 5 5", overlay: "data", headline: "data-flow", short: (text) => text.split(" / ")[1] ?? text },
  { id: "crew", label: "Crew", icon: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-4 3-6 7-6s7 2 7 6", headline: "crew-total", short: (text) => text.replace(" beds", "") },
  { id: "food", label: "Food", icon: "M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16 3c-2 2-2 7 0 9v9", headline: "food", campaignOnly: true },
];

export interface SystemsActions {
  /** Show or hide a network's overlay. */
  toggleOverlay(kind: OverlayKind): void;
  /** The overlay showing now. */
  overlay(): OverlayKind | null;
  changed(): void;
}

export interface Systems {
  render(station: Station): void;
}

export function bindSystems(actions: SystemsActions): Systems {
  const strip = document.getElementById("systems") as HTMLElement;
  const details = document.getElementById("system-detail") as HTMLElement;
  /** A system without an overlay (crew, food) chosen for its detail. */
  let chosen: SystemId | null = null;

  strip.innerHTML = SYSTEMS.map(
    (c) =>
      `<button type="button" class="system net ${c.overlay ?? ""}${c.campaignOnly ? " campaign-only" : ""}" data-system="${c.id}"` +
      `${c.overlay ? ` data-overlay="${c.overlay}"` : ""} aria-pressed="false" title="${esc(`${c.label}: show the detail${c.overlay ? ` and the ${c.label.toLowerCase()} overlay (${overlayKey(c.overlay)})` : ""}`)}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${c.icon}" /></svg><span class="system-label">${c.label}</span>` +
      `<span class="system-bar" role="img" hidden><span class="system-fill"></span></span><span class="system-value">–</span>` +
      `${c.overlay ? `<kbd>${overlayKey(c.overlay)}</kbd>` : ""}</button>`,
  ).join("");

  strip.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-system]")?.dataset.system as SystemId | undefined;
    const system = SYSTEMS.find((c) => c.id === id);
    if (!system) return;
    if (system.overlay) {
      chosen = null;
      actions.toggleOverlay(system.overlay);
    } else {
      // Crew and food have no overlay: choosing one clears any overlay.
      const current = actions.overlay();
      if (current && current !== "bottlenecks") actions.toggleOverlay(current);
      chosen = chosen === system.id ? null : system.id;
    }
    actions.changed();
  });

  return {
    render(station) {
      const campaign = station.campaign !== null;
      const lines = statusLines(station);
      const overlay = actions.overlay();
      if (overlay && overlay !== "bottlenecks") chosen = null;
      const open = chosen ?? SYSTEMS.find((c) => c.overlay === overlay)?.id ?? null;
      for (const c of SYSTEMS) {
        const button = strip.querySelector<HTMLButtonElement>(`[data-system="${c.id}"]`) as HTMLButtonElement;
        const headline = campaign && c.campaignHeadline ? c.campaignHeadline : c.headline;
        const line = lines[headline];
        const text = line?.text ?? "–";
        const level = line?.className ?? "";
        const value = button.querySelector(".system-value") as HTMLElement;
        // In the line, "135 kg aboard" is just "135 kg": it already says Water.
        const shown = c.short && headline === c.headline ? c.short(text, level) : text.replace(/ aboard$/, "");
        if (value.textContent !== shown) value.textContent = shown;
        const bar = systemBar(c.id, station);
        let state = level.includes("bad") ? "bad" : level.includes("warn") ? "warn" : level.includes("good") ? "good" : "";
        // Power's colour is the worse of the balance and what the charge has shed.
        if (c.id === "power" && bar?.level && state !== "bad") state = bar.level;
        if (value.className !== `system-value ${state}`) value.className = `system-value ${state}`;
        renderBar(button.querySelector(".system-bar") as HTMLElement, bar, state);
        const pressed = String(open === c.id);
        if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
        if (c.campaignOnly && !campaign && open === c.id) chosen = null;
      }
      for (const group of details.querySelectorAll<HTMLElement>("[data-detail]")) {
        const closed = group.dataset.detail !== open;
        if (group.hidden !== closed) group.hidden = closed;
      }
      if (details.hidden !== (open === null)) details.hidden = open === null;
    },
  };
}

/** Draws a bar's level, its marks and what it means, touching only what changed. */
function renderBar(el: HTMLElement, bar: SystemBar | null, state: string): void {
  if (el.hidden !== (bar === null)) el.hidden = bar === null;
  if (!bar) return;
  // The bar is in trouble when its level is, or the figure it stands beside.
  const className = `system-bar ${bar.level ?? (state === "good" ? "" : state)}`.trim();
  if (el.className !== className) el.className = className;
  const width = `${(bar.fill * 100).toFixed(1)}%`;
  const fill = el.firstElementChild as HTMLElement;
  if (fill.style.width !== width) fill.style.width = width;
  if (el.title !== bar.title) {
    el.title = bar.title;
    el.setAttribute("aria-label", bar.title);
  }
  if (bar.marks && el.childElementCount === 1) {
    for (const at of bar.marks) {
      const mark = document.createElement("span");
      mark.className = "floor";
      mark.style.left = `${at * 100}%`;
      el.append(mark);
    }
  }
}
