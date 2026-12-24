// HTML panels: station status (time, orbit, totals) and the alerts list.
import { patch } from "./patch";
import { setText } from "./setText";
import { statusLines, TIER_NAMES } from "./statusLines";
import { floorLabels } from "./powerGauge";
import {
  BATTERY_FLOORS,
  MODULE_TYPES,
  orbitOf,
  TICKS_PER_SECOND_AT_1X,
  type ModuleId,
  type Priority,
  type Warning,
  type Station,
  stationReadings,
  leakAlerts,
  TICKS_PER_ORBIT,
  type LeakAlert,
} from "../sim";

export function renderStatus(station: Station): void {
  const orbit = orbitOf(station);

  const power = stationReadings(station).power;

  // Every headline row, from the one place that works them out.
  const lines = statusLines(station);
  for (const [id, line] of Object.entries(lines)) {
    if (line.className === undefined) text(id, line.text);
    else status(id, line.text, line.className);
  }
  // The crossing's countdown shows only while one is coming (#160); the Reserve from chapter 4, and the stand-down while it lasts (#168).
  for (const row of ["crossing", "reserve", "stand-down", "escalation", "scrutiny", "disinformation", "shed-soon"]) {
    for (const id of [row, `${row}-label`]) {
      const el = document.getElementById(id);
      if (el) el.hidden = lines[row] === undefined;
    }
  }
  const phase = document.getElementById("phase-label");
  if (phase) {
    phase.textContent = orbit.phase === "day" ? "Day" : "Eclipse";
    phase.className = orbit.phase;
  }
  const marker = document.getElementById("orbit-marker");
  if (marker) marker.style.left = `${orbit.progress * 100}%`;
  const charge = power.capacity > 0 ? power.stored / power.capacity : 0;
  const bar = document.getElementById("battery-bar");
  if (bar) {
    bar.hidden = power.capacity === 0;
    if (!bar.querySelector(".floor")) {
      for (const [tier, floor] of Object.entries(BATTERY_FLOORS)) {
        if (floor === 0) continue;
        const mark = document.createElement("span");
        mark.className = "floor";
        mark.style.left = `${floor * 100}%`;
        mark.title = `${TIER_NAMES[Number(tier) as Priority]} (P${tier}) stop below ${Math.round(floor * 100)}%`;
        bar.append(mark);
      }
    }
    // What each floor sheds, in words (#119).
    const labels = document.getElementById("floor-labels");
    if (labels) {
      labels.hidden = bar.hidden;
      if (!labels.firstElementChild) labels.innerHTML = floorLabels().map((f) => `<li>${f.text}</li>`).join("");
    }
    const fill = bar.querySelector<HTMLElement>(".fill");
    if (fill) fill.style.width = `${charge * 100}%`;
  }
}

/** A length of time in seconds at 1×. */
export const seconds = (ticks: number) => `${Math.ceil(ticks / TICKS_PER_SECOND_AT_1X)}s`;

/** A warning in player terms. */
export function warningText(w: Warning): string {
  switch (w.condition) {
    case "temperature":
      return `Hot: ${w.value.toFixed(1)} °C`;
    case "o2":
      return `Low O₂: ${w.value.toFixed(1)} kPa`;
    case "co2":
      return `High CO₂: ${w.value.toFixed(2)} kPa`;
    case "pressure":
      return `Low pressure: ${w.value.toFixed(1)} kPa`;
    case "smoke":
      return `Smoke: ${w.value.toFixed(2)} g/m³`;
    case "water":
      return w.value <= 0 ? "No water" : `Water low: ${w.value.toFixed(1)} kg`;
    case "food":
      return w.value <= 0 ? "No food" : `Food low: ${w.value.toFixed(1)} kg`;
    case "power":
      return w.level === "red" ? "No power" : "Shedding equipment";
  }
}

/** How long a leak leaves, in words: "red in about 1.4 orbits". */
export function timeToRed(ticks: number): string {
  if (ticks <= 0) return "red now";
  const orbits = ticks / TICKS_PER_ORBIT;
  return orbits < 0.1 ? "red in moments" : `red in about ${orbits.toFixed(1)} orbit${orbits.toFixed(1) === "1.0" ? "" : "s"}`;
}

/** A leak's row in the alerts: the part of the station losing air, and its time to red. */
function leakRow(station: Station, leak: LeakAlert): string {
  // A known leak points at its module; an unknown one at the part of the station it's in.
  const known = leak.leaks.find((l) => l.found)?.moduleId;
  const where = known !== undefined ? MODULE_TYPES[station.modules.find((m) => m.id === known)?.type ?? "core-node"].name : `${leak.moduleIds.length} module${leak.moduleIds.length === 1 ? "" : "s"}`;
  const level = leak.ticksToRed <= 0 || leak.ticksToRed < TICKS_PER_ORBIT / 2 ? "red" : "yellow";
  return `<li class="${level} leak"><button type="button" data-module="${known ?? leak.moduleIds[0]}"><span>Air is being lost: ${where}</span><span>${timeToRed(leak.ticksToRed)}</span></button></li>`;
}

export interface AlertActions {
  select(moduleId: ModuleId): void;
}

/** The alerts list: every current warning and offline module, red first. */
export function renderAlerts(station: Station, actions: AlertActions): void {
  const panel = document.getElementById("alerts");
  if (!panel) return;
  const failure = stationReadings(station).failure;
  const name = (id: number) => {
    const module = station.modules.find((m) => m.id === id);
    return module ? MODULE_TYPES[module.type].name : "Module";
  };
  const rows: string[] = [];
  // Fires first (#165): the worst emergency.
  for (const fire of station.fires) {
    rows.push(`<li class="red fire"><button type="button" data-module="${fire.moduleId}"><span>${name(fire.moduleId)}</span><span>Fire: ${fire.size}</span></button></li>`);
  }
  // A part of the station losing air (#155): how long until it's red, which closing hatches changes.
  for (const leak of leakAlerts(station)) rows.push(leakRow(station, leak));
  for (const [id, s] of Object.entries(failure.modules)) {
    if (s.offline) rows.push(`<li class="offline"><button type="button" data-module="${id}"><span>${name(Number(id))}</span><span>Offline</span></button></li>`);
  }
  for (const w of failure.warnings) {
    const countdown = w.level === "red" ? failure.modules[w.moduleId]?.ticksToOffline : null;
    const detail = `${warningText(w)}${countdown != null ? ` · ${seconds(countdown)}` : ""}`;
    rows.push(
      `<li class="${w.level}"><button type="button" data-module="${w.moduleId}"><span>${name(w.moduleId)}</span><span>${detail}</span></button></li>`,
    );
  }
  panel.hidden = rows.length === 0;
  const markup = rows.length === 0 ? "" : `<h2>Alerts (${rows.length})</h2><ul>${rows.join("")}</ul>`;
  if (panel.dataset.markup === markup) return;
  panel.dataset.markup = markup;
  const next = document.createElement("template");
  next.innerHTML = markup;
  if (patch(panel, next.content)) return;
  panel.replaceChildren(next.content);
  // One listener for the whole list, reading the row's module when clicked.
  if (!panel.dataset.wired) {
    panel.dataset.wired = "1";
    panel.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>("[data-module]");
      if (button) actions.select(Number(button.dataset.module));
    });
  }
}

function status(id: string, value: string, className: string): void {
  text(id, value);
  const el = document.getElementById(id);
  if (el && el.className !== className) el.className = className;
}

const text = setText;
