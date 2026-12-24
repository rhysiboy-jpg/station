// The first-play tour: a short guided build, shown once, skippable, and
// restartable from Settings. Each step completes on its own when the station
// shows the player has done it, so the tour never blocks play.
// Progress is a per-browser convenience, kept in local storage.
import { OVERLAYS } from "../view/overlays";
import { orbitOf, type Station, MODULE_TYPES, ORBITS } from "../sim";
import { moduleKey } from "./buildPanel";

const STORAGE_KEY = "orbitwright.tour";

/** What the tour can see besides the station. */
export interface TourContext {
  station: Station;
  /** Whether the player has turned on any overlay yet. */
  usedOverlay: boolean;
}

interface Step {
  title: string;
  text: string;
  done?: (c: TourContext) => boolean;
}

const has = (s: Station, equipment: string) =>
  s.modules.some((m) => [...m.slots, ...m.hardpoints].includes(equipment as never));

const STEPS: Step[] = [
  {
    title: "Welcome to Orbitwright",
    text: "You're the engineer of a space station. Everything you add connects to its neighbours, and where things go matters as much as what you build. This tour takes about five minutes; skip it any time.",
  },
  {
    title: "Power first",
    text: `Pick Truss segment (or press ${moduleKey("truss")}) and place it against a side of the core node; R rotates it. Then pick Solar panel and point at the empty cell beside the truss.`,
    done: (c) => has(c.station, "solar-panel"),
  },
  {
    title: "Last the night",
    text: `${Math.round((1 - ORBITS.LEO.dayFraction) * 100)}% of every orbit is eclipse, with no sunlight. Pick Battery and click the core node to fit it in its slot.`,
    done: (c) => has(c.station, "battery"),
  },
  {
    title: "Somewhere to sleep",
    text: `Crew need beds. Place a Habitat (${moduleKey("habitat")}) against a free port. Each one sleeps ${MODULE_TYPES.habitat.beds}.`,
    done: (c) => c.station.modules.some((m) => m.type === "habitat"),
  },
  {
    title: "Crew aboard",
    text: "Press Esc, click the habitat to open the inspector, and press + to add crew.",
    done: (c) => c.station.modules.some((m) => m.crew > 0),
  },
  {
    title: "Air to breathe",
    text: `Crew breathe out CO₂. Place a Life support module (${moduleKey("life-support")}) and fit an O2 / CO2 unit in it.`,
    done: (c) => has(c.station, "oxygen-generator"),
  },
  {
    title: "Keep cool",
    text: "Everything powered makes heat. Fit a Radiator on a hardpoint, on the truss is a good spot.",
    done: (c) => has(c.station, "radiator"),
  },
  {
    title: "Watch it run",
    text: "Press 10× and watch a full orbit: day, then eclipse. Keep an eye on the battery bar and the alerts.",
    done: (c) => orbitOf(c.station).orbit >= 2,
  },
  {
    title: "See the networks",
    text: `Press ${OVERLAYS.filter((o) => o.kind !== "wear").map((o) => o.key.toUpperCase()).join(", ").replace(/, (\w)$/, " or $1")} to show power, heat, air, water, data or the connections that limit them. Press it again to hide it.`,
    done: (c) => c.usedOverlay,
  },
  {
    title: "Set yourself a goal",
    text: "Pick a challenge in the Challenge panel and start it. Building locks while it runs, so get your station ready first. Good luck!",
    done: (c) => c.station.challenge !== null,
  },
];

function load(): number | "done" {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "done") return "done";
    const n = Number(saved);
    return Number.isInteger(n) && n >= 0 && n < STEPS.length ? n : 0;
  } catch {
    return 0;
  }
}

function save(value: number | "done"): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Storage blocked: the tour just won't remember where it was.
  }
}

export interface Tour {
  /** Advance past any steps the station now satisfies, and redraw. */
  update(context: TourContext): void;
  restart(): void;
}

export function createTour(): Tour {
  const card = document.createElement("section");
  card.className = "panel tour";
  card.setAttribute("aria-label", "Tour");
  card.hidden = true;
  document.body.append(card);

  let step = load();
  let shown: number | "done" | undefined;

  const finish = () => {
    step = "done";
    save(step);
    render();
  };
  const next = () => {
    if (step === "done") return;
    step = step + 1 >= STEPS.length ? "done" : step + 1;
    save(step);
    render();
  };

  function render(): void {
    if (step === shown) return;
    shown = step;
    card.hidden = step === "done";
    if (step === "done") return;
    const s = STEPS[step] as Step;
    card.innerHTML =
      `<p class="tour-count">Tour · ${step + 1} of ${STEPS.length}</p>` +
      `<h2 class="tour-title"></h2><p class="tour-text"></p>` +
      `<div class="tour-actions">` +
      (s.done ? `<span class="muted">Do this to carry on</span>` : `<button type="button" data-next>Start</button>`) +
      `<button type="button" data-skip>Skip tour</button></div>`;
    (card.querySelector(".tour-title") as HTMLElement).textContent = s.title;
    (card.querySelector(".tour-text") as HTMLElement).textContent = s.text;
    card.querySelector("[data-next]")?.addEventListener("click", next);
    card.querySelector("[data-skip]")?.addEventListener("click", finish);
  }

  render();
  return {
    update(context) {
      // The tour teaches the sandbox; the campaign will have its own guidance.
      if (context.station.campaign !== null) {
        card.hidden = true;
        shown = undefined;
        return;
      }
      if (shown === undefined) render();
      while (step !== "done" && (STEPS[step] as Step).done?.(context)) next();
    },
    restart() {
      step = 0;
      save(step);
      render();
    },
  };
}
