// The systems strip: one chip per system (power, heat, air, water, data, crew,
// and food in the campaign), each showing one figure, coloured green, yellow
// or red, so the whole station reads at a glance. Clicking a chip opens that
// system's detail below and, for a network, shows its overlay: detail on
// demand, tied to the map. Each chip's figure is its detail's headline row, from
// the same status lines the panel shows, so there's one source for every number.
import { BATTERY_FLOORS, type Station, stationReadings } from "../sim";
import type { OverlayKind } from "../view/overlays";
import { statusLines } from "./statusLines";

export type SystemId = "power" | "heat" | "air" | "water" | "data" | "crew" | "food";

interface SystemChip {
  id: SystemId;
  label: string;
  /** The overlay it shows, if it's a network. */
  overlay?: OverlayKind;
  /** The detail row whose figure and colour the chip shows. */
  headline: string;
  /** In the campaign, a different row: water lasts, counting the cargo hold. */
  campaignHeadline?: string;
  /** Overlay key, shown on the chip. */
  key?: string;
  /** Shorten a long headline for the chip. */
  short?: (text: string, level: string) => string;
  campaignOnly?: boolean;
}

const CHIPS: SystemChip[] = [
  { id: "power", label: "Power", overlay: "power", key: "P", headline: "power-balance" },
  { id: "heat", label: "Heat", overlay: "heat", key: "H", headline: "heat-worst" },
  {
    id: "air",
    label: "Air",
    overlay: "air",
    key: "O",
    headline: "air-worst",
    short: (_text, level) => (level.includes("bad") ? "Unsafe" : level.includes("warn") ? "Stale" : "Good"),
  },
  // Water as how full the tanks are; data as the rate sent to Earth.
  {
    id: "water",
    label: "Water",
    overlay: "water",
    key: "U",
    headline: "water-total",
    campaignHeadline: "water-left",
    short: (text) => {
      const [stored = 0, capacity = 0] = text.split(/ \/ | kg/).map(Number);
      return capacity > 0 ? `${Math.round((stored / capacity) * 100)}%` : text;
    },
  },
  { id: "data", label: "Data", overlay: "data", key: "T", headline: "data-flow", short: (text) => text.split(" / ")[1] ?? text },
  { id: "crew", label: "Crew", headline: "crew-total", short: (text) => text.replace(" beds", "") },
  { id: "food", label: "Food", headline: "food", campaignOnly: true },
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

/** The shedding floors above empty, as fractions of charge, lowest first. */
const FLOORS = Object.values(BATTERY_FLOORS).filter((f) => f > 0).sort((a, b) => a - b);

export function bindSystems(actions: SystemsActions): Systems {
  const strip = document.getElementById("systems") as HTMLElement;
  const details = document.getElementById("system-detail") as HTMLElement;
  /** A system without an overlay (crew, food) chosen for its detail. */
  let chosen: SystemId | null = null;

  strip.innerHTML = CHIPS.map(
    (c) =>
      `<button type="button" class="chip net ${c.overlay ?? ""}${c.campaignOnly ? " campaign-only" : ""}" data-system="${c.id}"` +
      `${c.overlay ? ` data-overlay="${c.overlay}"` : ""} aria-pressed="false" title="${c.label}: show the detail${c.overlay ? ` and the ${c.label.toLowerCase()} overlay (${c.key})` : ""}">` +
      `<span class="chip-label">${c.label}${c.key ? ` <kbd>${c.key}</kbd>` : ""}</span><span class="chip-value">–</span></button>`,
  ).join("");

  strip.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-system]")?.dataset.system as SystemId | undefined;
    const chip = CHIPS.find((c) => c.id === id);
    if (!chip) return;
    if (chip.overlay) {
      chosen = null;
      actions.toggleOverlay(chip.overlay);
    } else {
      // Crew and food have no overlay: choosing one clears any overlay.
      const current = actions.overlay();
      if (current && current !== "bottlenecks") actions.toggleOverlay(current);
      chosen = chosen === chip.id ? null : chip.id;
    }
    actions.changed();
  });

  return {
    render(station) {
      const campaign = station.campaign !== null;
      const lines = statusLines(station);
      // The Power chip fills to the batteries' charge, with a mark at each shedding floor.
      const power = stationReadings(station).power;
      const charge = power.capacity > 0 ? power.stored / power.capacity : null;
      const gauge = strip.querySelector<HTMLElement>('[data-system="power"]');
      if (gauge) {
        gauge.classList.toggle("gauge", charge !== null);
        gauge.style.setProperty("--charge", charge === null ? "0%" : `${(charge * 100).toFixed(1)}%`);
        gauge.title = charge === null ? "Power: no batteries" : `Batteries at ${Math.round(charge * 100)}%. Each mark is a shedding floor.`;
        if (!gauge.querySelector(".floor")) {
          for (const f of FLOORS) {
            const mark = document.createElement("span");
            mark.className = "floor";
            mark.style.left = `${f * 100}%`;
            gauge.append(mark);
          }
        }
      }
      const overlay = actions.overlay();
      if (overlay && overlay !== "bottlenecks") chosen = null;
      const open = chosen ?? CHIPS.find((c) => c.overlay === overlay)?.id ?? null;
      for (const c of CHIPS) {
        const button = strip.querySelector<HTMLButtonElement>(`[data-system="${c.id}"]`) as HTMLButtonElement;
        const headline = campaign && c.campaignHeadline ? c.campaignHeadline : c.headline;
        const line = lines[headline];
        const text = line?.text ?? "–";
        const level = line?.className ?? "";
        const value = button.querySelector(".chip-value") as HTMLElement;
        // In the chip, "135 kg aboard" is just "135 kg": the chip is narrow, the label says Water.
        const shown = c.short && headline === c.headline ? c.short(text, level) : text.replace(/ aboard$/, "");
        if (value.textContent !== shown) value.textContent = shown;
        let state = level.includes("bad") ? "bad" : level.includes("warn") ? "warn" : level.includes("good") ? "good" : "";
        // The Power chip's colour is the charge: yellow below the first shedding floor, red below the last.
        if (c.id === "power" && charge !== null && level !== "bad") {
          state = charge < (FLOORS[0] ?? 0) ? "bad" : charge < (FLOORS.at(-1) ?? 0) ? "warn" : "good";
        }
        if (value.className !== `chip-value ${state}`) value.className = `chip-value ${state}`;
        button.classList.toggle("alert", state === "bad" || state === "warn");
        button.setAttribute("aria-pressed", String(open === c.id));
        if (c.campaignOnly && !campaign && open === c.id) chosen = null;
      }
      for (const group of details.querySelectorAll<HTMLElement>("[data-detail]")) group.hidden = group.dataset.detail !== open;
      details.hidden = open === null;
    },
  };
}
