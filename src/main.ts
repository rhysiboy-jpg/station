// The game in the browser: owns the current station and what the player is
// doing (tool, selection, camera, speed, overlay), draws each frame and runs
// the fixed-tick loop. Panels, banners, keys and saves live in src/ui.
import { Application, Container, type FederatedPointerEvent } from "pixi.js";
import {
  applyCommand,
  createCampaign,
  createStation,
  EQUIPMENT_TYPES,
  footprintOf,
  isSpacecraft,
  loadStation,
  moduleWaitsOf,
  MODULE_TYPES,
  partReadout,
  orbitOf,
  TICKS_PER_SECOND_AT_1X,
  type Command,
  wearRuns,
  type Difficulty,
  type EquipmentTypeId,
  type GridCell,
  type ModuleTypeId,
  type PlacedModule,
  type Placement,
  type Rotation,
  type Station,
  waitingDecisions,
  stationReadings,
  NOMINAL_PRESSURE_KPA,
  pressureLevel,
} from "./sim";
import { createBanners } from "./ui/banners";
import { buildPanel } from "./ui/buildPanel";
import { renderChallenge } from "./ui/challengePanel";
import { renderAlerts, renderInspector, renderStatus } from "./ui/hud";
import { renderEconomy } from "./ui/economyPanel";
import { bindCampaignPanels, externalMethod } from "./ui/campaignPanels";
import { bindChapterPanel } from "./ui/chapterPanel";
import { bindNotices } from "./ui/notices";
import { pauseForDecisions } from "./ui/pause";
import { bindDockPopup } from "./ui/dockPopup";
import { bindCrewPopup } from "./ui/crewPopup";
import { bindAttitudePopup } from "./ui/attitudePopup";
import { bindRolesPopup } from "./ui/rolesPopup";
import { bindShelterPopup } from "./ui/shelterPopup";
import { alarmBetween, speedAfter } from "./ui/alarms";
import { cantSkip, skipStop } from "./ui/skip";
import { clock } from "./ui/clock";
import { bindToolbar } from "./ui/toolbar";
import { bindSystems } from "./ui/systems";
import { hideHint, hintsEnabled, NEXT_STEP, setHintsEnabled, showHint, type HintAnchor } from "./ui/hints";
import { bindKeyboard } from "./ui/keyboard";
import { runTicks } from "./ui/frameBudget";
import { createTour } from "./ui/tour";
import { bindSaveControls, readAutosave } from "./ui/saves";
import {
  CELL,
  drawEquipmentGhost,
  drawGhost,
  drawGrid,
  drawModuleOutline,
  drawSpacewalker,
  drawStation,
  stationDrawKey,
  type StationDrawing,
  type StationDrawOptions,
} from "./view/stationView";
import { overlayFor, type OverlayKind } from "./view/overlays";
import { spacewalkerCells } from "./view/spacewalkers";
import { intentAt, moduleAt as moduleAtCell, toolHint, toolLocked, type Tool } from "./ui/intent";
import { gestures, type PointerInput } from "./ui/gestures";
import { palette } from "./view/palette";
import { esc } from "./ui/html";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const PAN_STEP = CELL * 2;
/** The map's element: the canvas fills it. */
const view = document.getElementById("view") as HTMLElement;
/** Zoom limits, the step per key, and where labels fade out (they're gone by ZOOM_LABELS_GONE). */
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2;
const ZOOM_STEP = 1.25;
const ZOOM_LABELS_FULL = 0.6;
const ZOOM_LABELS_GONE = 0.5;
const ZOOM_KEY = "orbitwright.zoom";
/** The map's zoom: 1 is a cell at CELL pixels. Kept across a reload. */
let zoom = (() => {
  try {
    const saved = Number(localStorage.getItem(ZOOM_KEY));
    return saved >= ZOOM_MIN && saved <= ZOOM_MAX ? saved : 1;
  } catch {
    return 1;
  }
})();
/** Never run more than this many ticks in one frame, so a stalled tab doesn't freeze on return. */
const MAX_TICKS_PER_FRAME = 50;

let station: Station = createStation();
let tool: Tool = null;
/** Pausing for Decisions: one rule, fed by what's waiting each frame (#91). */
const decisionPause = pauseForDecisions();
/** Speed, pause and Skip to next: one controller (#224). */
const time = clock();
/** Pop-ups and briefings open that must be answered: Skip to next waits for them (#224). */
const waitingOn = new Set<string>();
const PAUSE_KEY = "orbitwright.pauseDecisions";
const pauseSettingOn = (): boolean => {
  try {
    return localStorage.getItem(PAUSE_KEY) !== "off";
  } catch {
    return true;
  }
};
/** Where the docking pop-up's pointed-at port would put a spacecraft. */
let dockPreview: Placement | null = null;
let rotation: Rotation = 0;
let hover: GridCell | null = null;
/** The edge of the hovered cell the pointer is near, for a port's readout, and the pointer on screen. */
let hoverSide: "north" | "east" | "south" | "west" | undefined;
/** The edge of the hovered cell nearest the pointer, however far: with a tool, it picks between two hardpoints facing one cell (#225). */
let hoverEdge: "north" | "east" | "south" | "west" | undefined;
let pointer = { x: 0, y: 0 };
/** Whether the pointer has been over the view yet: until then there's nothing to point at again. */
let pointed = false;
/** Points again at where the pointer is (#225): the view moved under it (a pan, a zoom), so the cell beneath changed. */
let repoint = (): void => {};
/** When the pointer last moved: the part readout waits for it to settle. */
let hoverSince = 0;
let readoutTimer: number | undefined;
const READOUT_DELAY_MS = 350;
/** How near an edge, in pixels, the pointer must be to read that edge's port. */
const EDGE_PX = 12;
/** However far out the view is zoomed, a port's edge takes this many screen pixels (#225). */
const EDGE_MIN_SCREEN_PX = 4;
/** Half a port's length along its edge, with a little give (unzoomed pixels): beside it is the port, past it the module's corner. */
const PORT_HALF_PX = 12;
let selectedId: number | null = null;
/** A module a hovered contract line points out (#120), ringed until the pointer leaves the line. */
let pointedOut: number | null = null;
document.addEventListener("pointerover", (e) => {
  const line = (e.target as Element | null)?.closest?.<HTMLElement>("[data-point-out]");
  const next = line ? Number(line.dataset.pointOut) : null;
  if (next !== pointedOut) {
    pointedOut = next;
    dirty = true;
  }
});
let overlay: OverlayKind | null = null;
/** Whether any overlay has been shown this visit (the tour asks for one). */
let usedOverlay = false;
/** Screen offset of grid cell (0, 0)'s corner from the centre of the view. */
const camera = { x: (-CELL / 2) * zoom, y: (-CELL / 2) * zoom };
let dirty = true;
/** Time has moved the station since the panels were last rendered. */
let moved = false;
/** When the panels were last rendered (performance.now()). */
let panelsAt = 0;
/** Above 1×, time moving updates the panels at most this often (#187). */
const PANEL_INTERVAL_MS = 200;

const message = document.getElementById("message") as HTMLElement;
const modulesEl = document.getElementById("modules") as HTMLElement;
const equipmentEl = document.getElementById("equipment") as HTMLElement;
const removeButton = document.getElementById("remove") as HTMLButtonElement;
const overlaysEl = document.getElementById("overlays") as HTMLElement;

let stickyUntil = 0;

/** Shows the result of an action for a few seconds. */
function say(text: string, bad = false): void {
  message.textContent = text;
  message.classList.toggle("bad", bad);
  stickyUntil = text ? performance.now() + 3000 : 0;
  placeMessage();
}

/**
 * The message keeps clear of an open campaign window and the offer detail
 * beside it (#190): it moves into the room to their right, above the bar.
 */
function placeMessage(): void {
  const open = [document.getElementById("window"), document.getElementById("offer-detail")].filter((el): el is HTMLElement => !!el && !el.hidden && el.getClientRects().length > 0);
  if (open.length === 0 || !message.textContent) {
    message.style.removeProperty("left");
    message.style.removeProperty("transform");
    message.style.removeProperty("max-width");
    return;
  }
  const left = Math.max(...open.map((el) => el.getBoundingClientRect().right)) + 8;
  const systems = document.querySelector<HTMLElement>(".right-column")?.getBoundingClientRect().left ?? window.innerWidth - 16;
  message.style.left = `${Math.round(left)}px`;
  message.style.transform = "none";
  message.style.maxWidth = `${Math.max(160, Math.round(Math.min(systems, window.innerWidth) - left - 16))}px`;
}

/** Shows a hover hint, unless an action's result is still on screen. */
function hint(text: string, bad = false): void {
  if (performance.now() < stickyUntil) return;
  if (message.textContent !== text) message.textContent = text;
  message.classList.toggle("bad", bad);
}

function run(command: Command): boolean {
  const result = applyCommand(station, command);
  if (result.ok) {
    station = result.station;
    const lost = result.displaced.map(
      (d) => `${EQUIPMENT_TYPES[d.equipment].name.toLowerCase()} on the ${MODULE_TYPES[moduleById(d.moduleId)?.type ?? "core-node"].name.toLowerCase()}`,
    );
    say(lost.length > 0 ? `Removed the ${lost.join(", the ")}: its hardpoint is now blocked.` : "", lost.length > 0);
  } else {
    say(result.message, true);
    // A hint beside whatever was just clicked: the reason, and what to try instead.
    const next = NEXT_STEP[result.reason];
    showHint(lastPress, next ? `${result.message} ${next}` : result.message);
  }
  dirty = true;
  return result.ok;
}

/** Where the player last pressed: a control in a panel, or a point on the map. Hints point there. */
let lastPress: HintAnchor = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
document.addEventListener(
  "pointerdown",
  (e) => {
    const control = (e.target as Element | null)?.closest?.("button, select, .panel");
    lastPress = control && control.tagName !== "DIV" && !control.classList.contains("panel") ? control : { x: e.clientX, y: e.clientY };
  },
  true,
);

const startScreen = document.getElementById("start") as HTMLElement;

/**
 * Shows the start screen: a new sandbox station or a new campaign. On a first
 * visit there's nothing to go back to, so it can't be cancelled.
 */
function showStart(firstVisit: boolean): void {
  (document.getElementById("start-cancel") as HTMLElement).hidden = firstVisit;
  (document.getElementById("start-warning") as HTMLElement).hidden = firstVisit;
  startScreen.hidden = false;
  document.body.classList.add("starting");
  (document.getElementById("start-sandbox") as HTMLElement).focus();
}

function closeStart(): void {
  startScreen.hidden = true;
  document.body.classList.remove("starting");
}

/** A new sandbox station keeps the chosen difficulty; a campaign gets a fresh seed. */
function startGame(mode: "sandbox" | "campaign"): void {
  closeStart();
  const difficulty = station.campaign ? "standard" : station.difficulty;
  replaceStation(
    mode === "campaign" ? createCampaign(Math.floor(Math.random() * 2 ** 32)) : { ...createStation(), difficulty },
  );
  say(mode === "campaign" ? "A new campaign: your crew of 2 are aboard and the station is running." : "");
}

/** Swaps in a different station (new, loaded or imported) and resets the view around it. */
function replaceStation(next: Station): void {
  station = next;
  document.body.classList.toggle("campaign", next.campaign !== null);
  (document.getElementById("mode-label") as HTMLElement).textContent = next.campaign ? "Campaign · low Earth orbit" : "Sandbox";
  banners.reset(next);
  notices.reset(next);
  decisionPause.reset();
  time.reset();
  waitingOn.clear();
  if (!next.campaign) toolbar.close();
  selectedId = null;
  setTool(null);
  // Nothing of the old station's carries over (#225): its plan and held offers,
  // pop-ups, an overlay left on, and the camera panned away from it.
  campaignPanels.reset();
  dockPopup.close();
  crewPopup.reset();
  shelterPopup.reset();
  if (overlay) toggleOverlay(overlay);
  camera.x = (-CELL / 2) * zoom;
  camera.y = (-CELL / 2) * zoom;
  const difficulty = document.getElementById("difficulty") as HTMLSelectElement | null;
  if (difficulty) difficulty.value = station.difficulty;
  saves.saveNow();
  dirty = true;
}

function moduleById(id: number | null): PlacedModule | undefined {
  return station.modules.find((m) => m.id === id);
}

function moduleAt(cell: GridCell): PlacedModule | undefined {
  return moduleAtCell(station, cell);
}


/**
 * Zooms to a level, keeping the grid point under `at` (screen pixels within
 * the view; the view's centre if null) where it is.
 */
function zoomAt(at: { x: number; y: number } | null, to: number): void {
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, to));
  if (next === zoom) return;
  const { width, height } = view.getBoundingClientRect();
  const point = at ?? { x: width / 2, y: height / 2 };
  const origin = { x: width / 2 + camera.x, y: height / 2 + camera.y };
  // The grid point under the pointer, in grid pixels; then where the origin must go to keep it there.
  const gx = (point.x - origin.x) / zoom;
  const gy = (point.y - origin.y) / zoom;
  camera.x = point.x - gx * next - width / 2;
  camera.y = point.y - gy * next - height / 2;
  zoom = next;
  try {
    localStorage.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // Storage blocked: the zoom lasts for this visit only.
  }
  repoint();
  dirty = true;
}

/** Frames the whole station: the zoom that fits it, centred. */
function fitStation(): void {
  const cells = station.modules.flatMap((m) => footprintOf(m));
  if (cells.length === 0) return;
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
  const { width, height } = view.getBoundingClientRect();
  // Leave room for the panels: about 60% of the width and 70% of the height, plus a cell of margin.
  const fit = Math.min((width * 0.6) / ((maxX - minX + 2) * CELL), (height * 0.7) / ((maxY - minY + 2) * CELL));
  zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, fit));
  camera.x = -((minX + maxX) / 2) * CELL * zoom;
  camera.y = -((minY + maxY) / 2) * CELL * zoom;
  try {
    localStorage.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // Storage blocked: the zoom lasts for this visit only.
  }
  repoint();
  dirty = true;
}

/** Whether a spacecraft waits in orbit for a docking port. */
/** Modules below nominal air pressure (#155): a gauge each, by share of nominal and level. */
const pressureGauges = (s: Station) =>
  Object.fromEntries(Object.entries(s.pressure).map(([id, p]) => [id, { share: p / NOMINAL_PRESSURE_KPA, level: pressureLevel(p) }]));
/** Whether any module is in red and counting down to offline: those pulse. */
const anyRed = (s: Station) => Object.values(stationReadings(s).failure.modules).some((m) => m.ticksToOffline !== null);
const spacecraftWaiting = () => station.campaign?.arrivals.some((a) => isSpacecraft(a.module)) ?? false;

/**
 * The part readout: once the pointer settles over a part (and nothing is being
 * placed), a small card names it and its figures, the current overlay's first.
 */
function renderReadout(): void {
  const el = document.getElementById("readout");
  if (!el) return;
  // Not over the selected module: the inspector already has its figures, and the card would cover it (#192).
  const overSelected = hover !== null && selectedId !== null && moduleAt(hover)?.id === selectedId;
  const part = !tool && hover && !overSelected && performance.now() - hoverSince >= READOUT_DELAY_MS ? partReadout(station, hover, hoverSide) : null;
  if (!part) {
    el.hidden = true;
    return;
  }
  const lines = [...part.lines].sort((a, b) => Number(b.net === overlay) - Number(a.net === overlay));
  const html = `<strong>${esc(part.title)}</strong>` + lines.map((l) => `<span class="${l.net ? `net ${l.net}` : ""}">${esc(l.text)}</span>`).join("");
  if (el.innerHTML !== html) el.innerHTML = html;
  el.hidden = false;
  // Beside the pointer, but kept inside the window (#225): flipped to the other side near an edge.
  const right = pointer.x + 16 + el.offsetWidth > window.innerWidth - 8;
  const below = pointer.y + 16 + el.offsetHeight > window.innerHeight - 8;
  el.style.left = `${Math.max(8, Math.round(right ? pointer.x - 16 - el.offsetWidth : pointer.x + 16))}px`;
  el.style.top = `${Math.max(8, Math.round(below ? pointer.y - 16 - el.offsetHeight : pointer.y + 16))}px`;
}


function setTool(next: Tool): void {
  // The sim says when a tool is locked: parts aren't placed by hand in the
  // campaign, and building is locked while a challenge runs.
  const why = toolLocked(station, next);
  if (why) {
    say(why, true);
    showHint(lastPress, why);
    return;
  }
  tool = next;
  // While placing or docking, notices let the pointer through to the station (#193).
  document.body.classList.toggle("placing", tool !== null);
  hideHint();
  for (const button of modulesEl.querySelectorAll<HTMLButtonElement>("button")) {
    button.setAttribute("aria-pressed", String(tool?.kind === "place" && tool.module === button.dataset.id));
  }
  for (const button of equipmentEl.querySelectorAll<HTMLButtonElement>("button")) {
    button.setAttribute("aria-pressed", String(tool?.kind === "equip" && tool.equipment === button.dataset.id));
  }
  removeButton.setAttribute("aria-pressed", String(tool?.kind === "remove"));
  // While something is being placed, say what, and how to stop.
  const chip = document.getElementById("tool-chip") as HTMLElement;
  chip.hidden = tool === null;
  if (tool) {
    const what =
      tool.kind === "place"
        ? `Placing a ${MODULE_TYPES[tool.module].name.toLowerCase()} · R rotates`
        : tool.kind === "dock"
          ? `Docking the ${MODULE_TYPES[tool.module].name.toLowerCase()}: choose a port · R rotates`
          : tool.kind === "equip"
            ? `Fitting a ${EQUIPMENT_TYPES[tool.equipment].name.toLowerCase()}`
            : "Removing modules";
    (document.getElementById("tool-chip-text") as HTMLElement).textContent = `${what} · Esc or right-click to cancel`;
  }
  say("");
  hint(toolHint(tool));
  dirty = true;
}

/** The player chose a speed by hand. Playing on while Decisions wait puts them off; a skip is over. */
function setSpeed(next: number): void {
  decisionPause.playerChose(next, waitingDecisions(station));
  time.choose(next);
  showSpeed();
}

/** Space: pause, or resume the speed it was paused from (#224). */
function togglePause(): void {
  const next = time.togglePause();
  decisionPause.playerChose(next, waitingDecisions(station));
  showSpeed();
}

/** The speed buttons show the clock's speed; Skip to next shows while skipping. */
function showSpeed(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.setAttribute("aria-pressed", String(!time.skipping() && Number(button.dataset.speed) === time.speed()));
  }
  document.getElementById("skip-next")?.setAttribute("aria-pressed", String(time.skipping()));
  dirty = true;
}

/**
 * A pop-up or briefing that must be answered opened (#224): Skip to next waits
 * for it, and it pauses the clock (a Decision's pop-up only with the setting on).
 */
function popupOpened(by: string, pauses = true): void {
  waitingOn.add(by);
  if (pauses) time.hold(by);
  showSpeed();
}
/** It closed: once nothing holds the clock, the earlier speed comes back. */
function popupClosed(by: string): void {
  if (!waitingOn.delete(by)) return;
  time.release(by);
  showSpeed();
}

/**
 * Whether the pop-up place (#225) is taken by another than `mine`, a briefing is
 * being read, or a tool is in hand: a Decision's pop-up then waits to open by itself.
 */
function popupPlaceTaken(mine: "dock" | "crew"): boolean {
  if (tool !== null || waitingOn.has("briefing")) return true;
  return shelterPopup.isOpen() || rolesPopup.isOpen() || (mine !== "dock" && dockPopup.isOpen()) || (mine !== "crew" && crewPopup.isOpen());
}

/** Skip to next (#205): top speed until something needs the player. Pressed again while skipping, it stops. */
function skipToNext(): void {
  if (time.skipping()) return endSkip(null);
  const why = cantSkip(station, decisionPause.facing(waitingDecisions(station)).length, waitingOn.size > 0);
  if (why) return say(`Can't skip ahead: ${why}`, true);
  time.startSkip();
  showSpeed();
}

/** Ends a skip, back at the speed it started from, saying why it stopped. */
function endSkip(why: string | null): void {
  if (time.endSkip() === null) return;
  showSpeed();
  if (why) say(`Skipped to orbit ${orbitOf(station).orbit}: ${why}.`);
}

/** Shows an overlay, or hides it if it is already showing. */
function toggleOverlay(kind: OverlayKind): void {
  // The Wear overlay is there once wear runs, from chapter 4 (#164): its key does nothing before (#225).
  if (kind === "wear" && overlay !== "wear" && !wearRuns(station)) return;
  overlay = overlay === kind ? null : kind;
  if (overlay) usedOverlay = true;
  for (const button of overlaysEl.querySelectorAll<HTMLButtonElement>("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.overlay === overlay));
  }
  dirty = true;
}

function click(): void {
  const intent = intentAt(station, tool, hover, rotation, externalMethod(station), tool ? hoverEdge : hoverSide);
  if (intent.select !== undefined) {
    selectedId = intent.select;
    dirty = true;
    return;
  }
  if (intent.refusal) return say(intent.refusal, true);
  if (!intent.click || !run(intent.click.command)) return;
  const sent = intent.click.command;
  if (sent.type === "remove" && selectedId === sent.moduleId) selectedId = null;
  const after = intent.click.after;
  if (after?.endTool) setTool(null);
  if (after) say(after.say);
}

async function start(): Promise<void> {
  const host = document.getElementById("view");
  if (!host) throw new Error("#view element missing");

  const app = new Application();
  await app.init({
    resizeTo: host,
    background: palette.background,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
  });
  host.appendChild(app.canvas);
  app.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  const scene = new Container();
  app.stage.addChild(scene);
  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;

  const origin = () => ({
    x: Math.round(app.screen.width / 2 + camera.x),
    y: Math.round(app.screen.height / 2 + camera.y),
  });

  // The view in layers (#186): the grid, redrawn only when the screen, camera
  // or zoom move; the station, redrawn only when something it shows changes;
  // and on top what follows the pointer, redrawn each time. Pulses animate
  // the station's drawing in place.
  const gridLayer = new Container();
  const world = new Container();
  const top = new Container();
  scene.addChild(gridLayer, world);
  let gridKey = "";
  let drawn: { key: string; drawing: StationDrawing } | null = null;
  const clear = (layer: Container) => layer.removeChildren().forEach((child) => child.destroy({ children: true }));

  /** Pulses only (#228): red modules and free docking ports, set on the drawing already made, nothing drawn again. */
  const animateView = (): void => {
    drawn?.drawing.animate({
      redPulse: anyRed(station) ? (performance.now() % 1400) / 1400 : undefined,
      pulse: spacecraftWaiting() ? (performance.now() % 1200) / 1200 : undefined,
    });
  };

  /** The canvas: grid, station and what follows the pointer. */
  const renderView = (): void => {
    // How many times the view has been worked out (#228): tests read it to see a pulse doesn't.
    view.dataset.views = String(Number(view.dataset.views ?? 0) + 1);
    const { width, height } = app.screen;
    const o = origin();
    const nextGridKey = `${width}x${height}@${o.x},${o.y}x${zoom}`;
    if (nextGridKey !== gridKey) {
      clear(gridLayer);
      gridLayer.addChild(drawGrid(width, height, o.x, o.y, zoom));
      gridKey = nextGridKey;
    }
    // For tests and tools: where grid (0, 0) is on screen, and the zoom.
    view.dataset.originX = String(o.x);
    view.dataset.originY = String(o.y);
    view.dataset.zoom = String(zoom);
    view.dataset.pointedOut = pointedOut === null ? "" : String(pointedOut);

    world.position.set(o.x, o.y);
    world.scale.set(zoom);
    const hovered = hover ? moduleAt(hover) : undefined;
    const external = tool?.kind === "equip" && EQUIPMENT_TYPES[tool.equipment].mount === "external";
    const options: StationDrawOptions = {
      removing: tool?.kind === "remove" ? hovered?.id : undefined,
      selected: selectedId ?? undefined,
      pointedOut: pointedOut ?? undefined,
      showFreeHardpoints: external,
      overlay: overlay ? overlayFor(overlay, station) : undefined,
      status: stationReadings(station).failure.modules,
      pressure: pressureGauges(station),
      // The direction of travel (#157): east until the player picks an attitude in chapter 3.
      travel: station.campaign ? (station.campaign.attitude ?? "east") : undefined,
      waits: station.campaign ? moduleWaitsOf(station) : undefined,
      labels: Math.max(0, Math.min(1, (zoom - ZOOM_LABELS_GONE) / (ZOOM_LABELS_FULL - ZOOM_LABELS_GONE))),
    };
    const key = stationDrawKey(station, options);
    if (drawn?.key !== key) {
      world.removeChild(top);
      clear(world);
      drawn = { key, drawing: drawStation(station, options) };
      world.addChild(drawn.drawing.layer, top);
      // How many times the station has been drawn from scratch (#228): tests and the benchmark read it.
      view.dataset.draws = String(Number(view.dataset.draws ?? 0) + 1);
      // How many display objects the station drawing holds (#228): a long run mustn't grow it.
      const count = (c: Container): number => c.children.reduce((n, child) => n + 1 + count(child), 0);
      view.dataset.objects = String(count(world));
    }
    animateView();

    // What pointing here with the tool in hand would do: its preview and hint.
    clear(top);
    const intent = intentAt(station, tool, hover, rotation, externalMethod(station), tool ? hoverEdge : hoverSide);
    const ghost = intent.ghost;
    if (ghost?.kind === "module") top.addChild(drawGhost(ghost.placement, ghost.ok));
    else if (ghost?.kind === "equipment") top.addChild(drawEquipmentGhost(ghost.hardpoint, ghost.equipment));
    else if (ghost?.kind === "outline") top.addChild(drawModuleOutline(ghost.module, ghost.ok ? palette.valid : palette.invalid));
    if (intent.hint) hint(intent.hint.text, intent.hint.bad ?? false);
    else if (!tool) hint("");
    if (dockPreview) top.addChild(drawGhost(dockPreview, true));
    // Crew outside on spacewalks.
    for (const cell of spacewalkerCells(station)) top.addChild(drawSpacewalker(cell));
    renderReadout();
  };

  /** The HUD, panels, pop-ups and banners. */
  const renderPanels = (): void => {
    placeMessage();
    renderStatus(station);
    systems.render(station);
    renderEconomy(station);
    campaignPanels.render(station);
    chapterPanel.render(station);
    toolbar.render(station);
    notices.render(station);
    // One pop-up place (#225): the shelter prompt first, then roles, then a Decision's
    // pop-up (docking or crew). One that gives way is closed, not put off: it comes back.
    shelterPopup.render(station);
    rolesPopup.render(station);
    if (shelterPopup.isOpen() || rolesPopup.isOpen() || waitingOn.has("briefing")) {
      if (dockPopup.isOpen()) dockPopup.close();
      if (crewPopup.isOpen()) crewPopup.close();
    }
    dockPopup.render(station);
    crewPopup.render(station);
    attitudePopup.render(station);
    // The Wear overlay's button shows once wear runs, from chapter 4 (#164).
    const wearButton = overlaysEl.querySelector<HTMLButtonElement>('[data-overlay="wear"]');
    if (wearButton) wearButton.hidden = !wearRuns(station);
    renderAlerts(station, {
      select: (moduleId) => {
        setTool(null);
        selectedId = moduleId;
        dirty = true;
      },
    });
    renderChallenge(station, {
      start: (id) => {
        if (run({ type: "challenge", challenge: id })) say("Challenge started. Good luck.");
      },
      quit: () => run({ type: "challenge", challenge: null }),
    });
    banners.update(station);
    tour.update({ station, usedOverlay });
    // Building is locked while a challenge runs: grey out the controls and drop any build tool.
    const locked = station.challenge?.outcome === "running";
    if (document.body.classList.contains("challenge-locked") !== locked) {
      document.body.classList.toggle("challenge-locked", locked);
      if (locked && tool) setTool(null);
    }
    renderInspector(station, moduleById(selectedId), {
      unfit: (moduleId, mount) => {
        if (!station.campaign) run({ type: "unfit", moduleId, mount });
        else if (run({ type: "queue-removal", moduleId, mount, method: mount.kind === "hardpoint" ? externalMethod(station) : undefined })) {
          say("Queued: it will be taken off and put in the cargo hold.");
        }
      },
      moveCrew: (from, to, role) => run({ type: "move-crew", from, to, ...(role ? { role } : {}) }),
      repair: (moduleId, mount) => {
        const command: Command = mount.kind === "slot" ? { type: "queue-repair", moduleId, slot: mount.index } : { type: "queue-repair", moduleId, hardpoint: mount.index };
        if (run(command)) say(mount.kind === "slot" ? "Queued: crew will repair it." : "Queued: crew will repair it on a spacewalk.");
      },
      fightFire: (moduleId) => {
        if (run({ type: "queue-fight-fire", moduleId })) say("Queued: crew will fight the fire.");
      },
      refit: (moduleId) => {
        if (run({ type: "queue-refit", moduleId })) say("Queued: crew will refit the burnt-out module.");
      },
      service: (moduleId, mount) => {
        if (run({ type: "queue-service", moduleId, mount })) say(mount.kind === "slot" ? "Queued: crew will service it." : "Queued: crew will service it on a spacewalk.");
      },
      leakJob: (moduleId, job) => {
        if (run({ type: job === "patch" ? "queue-patch" : "queue-find-leak", moduleId })) say(job === "patch" ? "Queued: crew will patch the leak." : "Queued: crew will search it for the leak.");
      },
      sendHome: (moduleId) => {
        if (run({ type: "send-home", moduleId })) {
          selectedId = null;
          say("The cargo ship is on its way home. Its docking port is free.");
        }
      },
      explain: (near, text) => {
        if (!showHint(near, text)) say(text, true);
      },
      changeCrew: (moduleId, delta) =>
        run({ type: "crew", moduleId, headcount: (moduleById(moduleId)?.crew ?? 0) + delta }),
      close: () => {
        selectedId = null;
        dirty = true;
      },
    });
  };

  const render = (): void => {
    renderView();
    renderPanels();
    panelsAt = performance.now();
    dirty = false;
    moved = false;
  };

  /** Points at a spot in the view (CSS pixels): the cell, and the edge if near one. */
  const pointTo = (x: number, y: number): void => {
    pointed = true;
    const o = origin();
    const cell = CELL * zoom;
    hover = { x: Math.floor((x - o.x) / cell), y: Math.floor((y - o.y) / cell) };
    // Near an edge of the cell: that edge's port, if any (in unzoomed pixels).
    const lx = (x - o.x - hover.x * cell) / zoom;
    const ly = (y - o.y - hover.y * cell) / zoom;
    const edges = [
      { side: "west" as const, d: lx },
      { side: "east" as const, d: CELL - lx },
      { side: "north" as const, d: ly },
      { side: "south" as const, d: CELL - ly },
    ].sort((a, b) => a.d - b.d);
    // A port's edge counts only beside its middle, not in a module's corners, and
    // takes at least a few screen pixels however far out the view is zoomed (#225).
    const near = Math.min(CELL / 3, Math.max(EDGE_PX, EDGE_MIN_SCREEN_PX / zoom));
    const along = edges[0] && (edges[0].side === "west" || edges[0].side === "east" ? ly : lx);
    const besideMiddle = along !== undefined && Math.abs(along - CELL / 2) <= PORT_HALF_PX;
    hoverSide = edges[0] && edges[0].d <= near && besideMiddle ? edges[0].side : undefined;
    hoverEdge = edges[0]?.side;
    pointer = { x, y };
  };
  repoint = () => {
    if (!pointed) return;
    pointTo(pointer.x, pointer.y);
    hoverSince = performance.now();
    dirty = true;
  };

  app.stage.on("pointermove", (e: FederatedPointerEvent) => {
    pointTo(e.global.x, e.global.y);
    hoverSince = performance.now();
    window.clearTimeout(readoutTimer);
    readoutTimer = window.setTimeout(() => (dirty = true), READOUT_DELAY_MS + 10);
    dirty = true;
  });
  app.stage.on("pointerleave", () => {
    hover = null;
    dirty = true;
  });
  // The wheel (and a trackpad pinch, which arrives as a wheel with Ctrl) zooms about the pointer.
  host.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    },
    { passive: false },
  );
  // Presses and movement on the view (#118): a click, a pan or a pinch, for mouse, pen and touch.
  // A left or one-finger drag pans, a right-click cancels, two fingers pinch to zoom.
  const gesture = gestures();
  const canvas = app.canvas;
  canvas.style.touchAction = "none";
  const onPointer = (type: PointerInput["type"]) => (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (type === "down") {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Not a live pointer (a synthetic event): carry on without capture.
      }
    }
    for (const action of gesture.handle({ type, id: e.pointerId, pointerType: e.pointerType, button: e.button, x, y })) {
      if (action.kind === "pan") {
        camera.x += action.dx;
        camera.y += action.dy;
        dirty = true;
      } else if (action.kind === "zoom") zoomAt({ x: action.x, y: action.y }, zoom * action.factor);
      else if (action.kind === "cancel") {
        if (tool) setTool(null);
      } else {
        pointTo(action.x, action.y);
        click();
      }
    }
  };
  canvas.addEventListener("pointerdown", onPointer("down"));
  canvas.addEventListener("pointermove", onPointer("move"));
  canvas.addEventListener("pointerup", onPointer("up"));
  canvas.addEventListener("pointercancel", onPointer("cancel"));

  document.getElementById("rotate")?.addEventListener("click", () => {
    rotation = ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % 4] as Rotation;
    dirty = true;
  });
  removeButton.addEventListener("click", () => setTool(tool?.kind === "remove" ? null : { kind: "remove" }));
  document.getElementById("tool-chip-cancel")?.addEventListener("click", () => setTool(null));
  document.getElementById("undo")?.addEventListener("click", () => run({ type: "undo" }));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.addEventListener("click", () => setSpeed(Number(button.dataset.speed)));
  }
  document.getElementById("skip-next")?.addEventListener("click", skipToNext);

  const difficulty = document.getElementById("difficulty") as HTMLSelectElement;
  difficulty.addEventListener("change", () => run({ type: "difficulty", difficulty: difficulty.value as Difficulty }));
  document.getElementById("new-station")?.addEventListener("click", () => showStart(false));
  // The station menu (#196) folds away once something in it is chosen, or on a click elsewhere.
  const stationMenu = document.getElementById("station-menu") as HTMLDetailsElement;
  stationMenu.addEventListener("click", (e) => {
    if ((e.target as Element).closest("#new-station, #export-station, #import-station, #restart-tour")) stationMenu.open = false;
  });
  document.addEventListener("pointerdown", (e) => {
    if (stationMenu.open && !stationMenu.contains(e.target as Node)) stationMenu.open = false;
  });
  document.getElementById("abandoned-new")?.addEventListener("click", () => showStart(false));
  document.getElementById("start-sandbox")?.addEventListener("click", () => startGame("sandbox"));
  document.getElementById("start-campaign")?.addEventListener("click", () => startGame("campaign"));
  document.getElementById("start-cancel")?.addEventListener("click", closeStart);
  // Fixed-tick loop (ADR 0002): speed only changes how many ticks run per real second.
  let pending = 0;
  app.ticker.add((ticker) => {
    pending += (ticker.deltaMS / 1000) * TICKS_PER_SECOND_AT_1X * time.speed();
    // Ticks run until the frame's time budget is spent (#188); the rest carry over, never more than a frame's worth.
    const wanted = Math.min(Math.floor(pending), MAX_TICKS_PER_FRAME);
    // While skipping, ticks stop at the first one that needs the player.
    const { station: next, ran: ticks, stopped } = runTicks(station, wanted, undefined, undefined, time.skipping() ? skipStop : undefined);
    pending = stopped ? 0 : Math.min(pending - ticks, MAX_TICKS_PER_FRAME);
    if (ticks > 0) {
      const before = station;
      station = next;
      if (stopped) {
        endSkip(stopped);
        dirty = true;
      }
      // Something went wrong at speed (#164): drop to 1×, never unpausing.
      const speed = time.speed();
      if (time.alarm(speedAfter(alarmBetween(before, station), speed)) !== speed) showSpeed();
      moved = true;
    }
    // Pause while a Decision waits that the player hasn't put off; resume once none does.
    const speed = time.speed();
    if (decisionPause.update(waitingDecisions(station), pauseSettingOn())) time.hold("decisions");
    else time.release("decisions");
    if (time.speed() !== speed) showSpeed();
    // A spacecraft still waiting, and not put off, gets the docking pop-up once it's free.
    const nextDock = decisionPause.facing(waitingDecisions(station)).find((d) => d.kind === "dock");
    if (nextDock && !dockPopup.isOpen() && station.campaign && !popupPlaceTaken("dock")) {
      dockPopup.open(nextDock.id);
      dirty = true;
    }
    // Time moving updates the panels at most a few times a second above 1× (#187);
    // anything the player does updates them at once.
    if (dirty || (moved && performance.now() - panelsAt >= (time.speed() > 1 ? PANEL_INTERVAL_MS : 0))) render();
    else if (moved) renderView();
    // Free docking ports and red modules pulse: animate the drawing in place (#228).
    else if (spacecraftWaiting() || anyRed(station)) animateView();
  });
  app.renderer.on("resize", () => {
    dirty = true;
  });
}

const chapterPanel = bindChapterPanel({
  pause: () => popupOpened("briefing"),
  resume: () => popupClosed("briefing"),
  turn: () => {
    toolbar.close();
    attitudePopup.open();
  },
  openContracts: () => {
    toolbar.open("contracts");
    dirty = true;
  },
});
const systems = bindSystems({ toggleOverlay, overlay: () => overlay, changed: () => (dirty = true) });
const toolbar = bindToolbar(() => {
  if (tool) setTool(null);
  placeWindow();
});

/**
 * A campaign window opens on the side of the screen that covers less of the
 * station (#196), and not over an open decision pop-up (the attitude choice
 * sits on the left, docking on the right).
 */
function placeWindow(): void {
  const cells = station.modules.flatMap((m) => footprintOf(m));
  const win = document.getElementById("window") as HTMLElement;
  if (cells.length === 0) return;
  const xs = cells.map((c) => c.x);
  const box = view.getBoundingClientRect();
  const screenX = (gx: number) => box.left + box.width / 2 + camera.x + gx * CELL * zoom;
  const span = [screenX(Math.min(...xs)), screenX(Math.max(...xs) + 1)] as const;
  const width = Math.max(300, Math.min(380, window.innerWidth - 640));
  const sides = { left: [16, 16 + width], right: [window.innerWidth - 352 - width, window.innerWidth - 352] } as const;
  const overlap = (a: readonly [number, number], b: readonly [number, number]) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
  const popups = [...document.querySelectorAll<HTMLElement>(".dock-popup")].filter((p) => !p.hidden).map((p) => p.getBoundingClientRect());
  const blocked = (side: keyof typeof sides) => popups.some((r) => overlap([r.left, r.right], sides[side]) > 0);
  const covers = (side: keyof typeof sides) => overlap(span, sides[side]);
  let right = covers("right") < covers("left") || (covers("right") === covers("left") && (span[0] + span[1]) / 2 < window.innerWidth / 2);
  if (blocked(right ? "right" : "left") && !blocked(right ? "left" : "right")) right = !right;
  win.classList.toggle("window-right", right);
}
/**
 * Choosing a port for an arrival: the window closes so the station is clear.
 * A spacecraft gets the docking pop-up, listing free docking ports; a module
 * is placed by pointing at a port.
 */
const startDocking = (arrivalId: number, module: ModuleTypeId) => {
  toolbar.close();
  if (isSpacecraft(module)) {
    if (tool) setTool(null);
    // The player asked for this one: a crew pop-up gives way, and comes back after.
    if (crewPopup.isOpen()) crewPopup.close();
    dockPopup.open(arrivalId);
    dirty = true;
  } else {
    // A spacecraft's pop-up waits while a module is pointed at its port.
    if (dockPopup.isOpen()) dockPopup.later();
    setTool({ kind: "dock", arrivalId, module });
  }
};
const dockPopup = bindDockPopup({
  bringBack: (id) => decisionPause.bringBack({ kind: "dock", id }),
  putOff: (id) => decisionPause.putOff({ kind: "dock", id }),
  current: () => station,
  dock: (arrivalId, spot) => {
    const arrival = stationReadings(station).campaign?.arrivals.find((a) => a.id === arrivalId);
    if (!run({ type: "dock", arrivalId, position: spot.position, rotation: spot.rotation })) return false;
    dockPreview = null;
    say(`The ${arrival ? MODULE_TYPES[arrival.module].name.toLowerCase() : "spacecraft"} is docking. It will take about a quarter orbit.`);
    return true;
  },
  preview: (arrivalId, spot) => {
    const arrival = stationReadings(station).campaign?.arrivals.find((a) => a.id === arrivalId);
    dockPreview = arrival && spot ? { type: arrival.module, position: spot.position, rotation: spot.rotation } : null;
    dirty = true;
  },
});
const crewPopup = bindCrewPopup({
  waiting: () => popupPlaceTaken("crew"),
  bringBack: (id) => decisionPause.bringBack({ kind: "crew", id }),
  putOff: (id) => decisionPause.putOff({ kind: "crew", id }),
  current: () => station,
  decide: (decisionId, sendHome) => {
    const rotation = stationReadings(station).campaign?.decisions.find((d) => d.id === decisionId)?.rotation;
    if (!run({ type: "decide-crew", decisionId, sendHome })) return false;
    say(
      rotation
        ? "After the handover, the old crew will go home in that escape vehicle."
        : sendHome === null
          ? "Both escape vehicles stay docked."
          : "The old escape vehicle is going home empty. Its docking port is free.",
    );
    return true;
  },
});
const attitudePopup = bindAttitudePopup({
  current: () => station,
  pause: () => popupOpened("attitude", pauseSettingOn()),
  resume: () => popupClosed("attitude"),
  choose: (attitude) => {
    const first = station.campaign?.attitude === undefined;
    if (!run({ type: "set-attitude", attitude })) return false;
    say(first ? `The station flies with its ${attitude} side forward. Shield the exposed faces there.` : `The station is turning its ${attitude} side forward: no launches or dockings for an orbit.`);
    return true;
  },
});
const rolesPopup = bindRolesPopup({
  waiting: () => shelterPopup.isOpen(),
  pause: () => popupOpened("roles", pauseSettingOn()),
  resume: () => popupClosed("roles"),
  choose: (scientists) => {
    if (!run({ type: "set-roles", scientists })) return false;
    say("Roles assigned. New crew bring theirs with them: choose them in the launch planner.");
    return true;
  },
});
const shelterPopup = bindShelterPopup({
  pause: () => popupOpened("shelter", pauseSettingOn()),
  resume: () => popupClosed("shelter"),
  shelter: () => {
    if (!run({ type: "shelter" })) return false;
    say("The crew are sheltering in the escape vehicles until the pass is over.");
    return true;
  },
});
const notices = bindNotices({
  dock: startDocking,
  spacecraftArrived: (arrivalId) => {
    // Not while a module is being docked or something placed: it waits until that's done.
    if (tool !== null || popupPlaceTaken("dock")) return false;
    if (!dockPopup.isOpen()) dockPopup.open(arrivalId);
    return true;
  },
  openMoney: () => toolbar.open("money"),
  openContracts: () => toolbar.open("contracts"),
  decideComplication: (contractId, take) => void run({ type: "decide-complication", contractId, take }),
  putOffComplication: (id) => decisionPause.putOff({ kind: "complication", id }),
});
const campaignPanels = bindCampaignPanels({
  run,
  current: () => station,
  changed: () => (dirty = true),
  dock: startDocking,
  decide: (decisionId) => {
    toolbar.close();
    if (tool) setTool(null);
    if (dockPopup.isOpen()) dockPopup.close();
    crewPopup.open(decisionId);
  },
});
document.getElementById("cargo")?.addEventListener("click", (e) => {
  const id = (e.target as Element).closest<HTMLButtonElement>("[data-install]")?.dataset.install;
  if (!id) return;
  setTool({ kind: "equip", equipment: id as EquipmentTypeId });
  if (tool) {
    toolbar.close();
    hint(EQUIPMENT_TYPES[id as EquipmentTypeId].mount === "external" ? "Point at the empty cell beside a free hardpoint." : "Click a module with a free slot: crew will install it there.");
  }
});

const banners = createBanners({
  pause: (by) => popupOpened(by),
  resume: (by) => popupClosed(by),
  changed: () => (dirty = true),
  restore: (save) => {
    const loaded = loadStation(save);
    if (!loaded.ok) return say(`That backup couldn't be loaded: ${loaded.message}`, true);
    replaceStation(loaded.station);
    say(`Back to orbit ${orbitOf(loaded.station).orbit}. Good luck.`);
  },
});
const saves = bindSaveControls({ current: () => station, replace: replaceStation, say });

buildPanel({
  pickModule: (id) => setTool(tool?.kind === "place" && tool.module === id ? null : { kind: "place", module: id }),
  pickEquipment: (id) => setTool(tool?.kind === "equip" && tool.equipment === id ? null : { kind: "equip", equipment: id }),
  toggleOverlay,
});

bindKeyboard({
  undo: () => run({ type: "undo" }),
  togglePause,
  skipToNext,
  rotate: () => (rotation = ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % 4] as Rotation),
  toggleOverlay,
  toggleRemove: () => setTool(tool?.kind === "remove" ? null : { kind: "remove" }),
  cancel: () => {
    // Esc closes an open window first, then stops building.
    if (toolbar.isOpen()) return toolbar.close();
    setTool(null);
    selectedId = null;
  },
  pickModule: (id) => setTool({ kind: "place", module: id }),
  pan: (dx, dy) => {
    camera.x -= dx * PAN_STEP;
    camera.y -= dy * PAN_STEP;
    repoint();
  },
  zoom: (step) => zoomAt(null, step > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP),
  fit: () => fitStation(),
  changed: () => (dirty = true),
});

const tour = createTour();
document.getElementById("restart-tour")?.addEventListener("click", () => {
  tour.restart();
  dirty = true;
});

const pauseSetting = document.getElementById("pause-decisions") as HTMLInputElement;
pauseSetting.checked = pauseSettingOn();
pauseSetting.addEventListener("change", () => {
  try {
    localStorage.setItem(PAUSE_KEY, pauseSetting.checked ? "on" : "off");
  } catch {
    // Storage blocked: the setting lasts for this visit only.
  }
});

const showHints = document.getElementById("show-hints") as HTMLInputElement;
showHints.checked = hintsEnabled();
showHints.addEventListener("change", () => {
  setHintsEnabled(showHints.checked);
  if (!showHints.checked) hideHint();
});

setSpeed(1);
{
  const restored = readAutosave();
  if (restored.station) replaceStation(restored.station);
  else showStart(true);
  if (restored.message) say(restored.message, !restored.station);
}
start().catch((error: unknown) => {
  console.error(error);
  say("Could not start the renderer.", true);
});
