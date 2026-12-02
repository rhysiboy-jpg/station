// The game in the browser: owns the current station and what the player is
// doing (tool, selection, camera, speed, overlay), draws each frame and runs
// the fixed-tick loop. Panels, banners, keys and saves live in src/ui.
import { Application, Container, type FederatedPointerEvent } from "pixi.js";
import {
  advance,
  applyCommand,
  checkPlacement,
  createCampaign,
  createStation,
  cutOffFromAir,
  EQUIPMENT_TYPES,
  footprintOf,
  hardpointsOf,
  isSpacecraft,
  loadStation,
  moduleWaitsOf,
  MODULE_TYPES,
  partReadout,
  orbitOf,
  ROBOTIC_ARM,
  SECONDS_PER_TICK,
  sizeOf,
  spacewalkTicks,
  TICKS_PER_ORBIT,
  TICKS_PER_SECOND_AT_1X,
  type Command,
  type Difficulty,
  type EquipmentTypeId,
  type GridCell,
  type HardpointState,
  type ModuleTypeId,
  type PlacedModule,
  type Placement,
  type Rotation,
  type Station,
  waitingDecisions,
  stationReadings,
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
import { bindToolbar } from "./ui/toolbar";
import { bindSystems } from "./ui/systems";
import { hideHint, hintsEnabled, NEXT_STEP, setHintsEnabled, showHint, type HintAnchor } from "./ui/hints";
import { bindKeyboard } from "./ui/keyboard";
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
} from "./view/stationView";
import { overlayFor, type OverlayKind } from "./view/overlays";
import { palette } from "./view/palette";

type Tool =
  | { kind: "place"; module: ModuleTypeId }
  /** Campaign: choosing a port for a module that has arrived. */
  | { kind: "dock"; module: ModuleTypeId; arrivalId: number }
  | { kind: "equip"; equipment: EquipmentTypeId }
  | { kind: "remove" }
  | null;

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
let pointer = { x: 0, y: 0 };
/** When the pointer last moved: the part readout waits for it to settle. */
let hoverSince = 0;
let readoutTimer: number | undefined;
const READOUT_DELAY_MS = 350;
/** How near an edge, in pixels, the pointer must be to read that edge's port. */
const EDGE_PX = 12;
let selectedId: number | null = null;
let speed = 1;
let overlay: OverlayKind | null = null;
/** Whether any overlay has been shown this visit (the tour asks for one). */
let usedOverlay = false;
/** Screen offset of grid cell (0, 0)'s corner from the centre of the view. */
const camera = { x: (-CELL / 2) * zoom, y: (-CELL / 2) * zoom };
let dirty = true;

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
  if (!next.campaign) toolbar.close();
  selectedId = null;
  setTool(null);
  const difficulty = document.getElementById("difficulty") as HTMLSelectElement | null;
  if (difficulty) difficulty.value = station.difficulty;
  saves.saveNow();
  dirty = true;
}

function moduleById(id: number | null): PlacedModule | undefined {
  return station.modules.find((m) => m.id === id);
}

function moduleAt(cell: GridCell): PlacedModule | undefined {
  return station.modules.find((m) => footprintOf(m).some((c) => c.x === cell.x && c.y === cell.y));
}

/** The module placement under the cursor, centred on it. */
function hoveredPlacement(module: ModuleTypeId): Placement | null {
  if (!hover) return null;
  const { width, height } = sizeOf({ type: module, position: { x: 0, y: 0 }, rotation });
  return {
    type: module,
    rotation,
    position: { x: hover.x - Math.floor((width - 1) / 2), y: hover.y - Math.floor((height - 1) / 2) },
  };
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
  dirty = true;
}

/** Whether a spacecraft waits in orbit for a docking port. */
const spacecraftWaiting = () => station.campaign?.arrivals.some((a) => isSpacecraft(a.module)) ?? false;

/**
 * The part readout: once the pointer settles over a part (and nothing is being
 * placed), a small card names it and its figures, the current overlay's first.
 */
function renderReadout(): void {
  const el = document.getElementById("readout");
  if (!el) return;
  const part = !tool && hover && performance.now() - hoverSince >= READOUT_DELAY_MS ? partReadout(station, hover, hoverSide) : null;
  if (!part) {
    el.hidden = true;
    return;
  }
  const lines = [...part.lines].sort((a, b) => Number(b.net === overlay) - Number(a.net === overlay));
  const html = `<strong>${part.title}</strong>` + lines.map((l) => `<span class="${l.net ? `net ${l.net}` : ""}">${l.text}</span>`).join("");
  if (el.innerHTML !== html) el.innerHTML = html;
  el.hidden = false;
  el.style.left = `${Math.round(pointer.x + 16)}px`;
  el.style.top = `${Math.round(pointer.y + 16)}px`;
}

/** A free hardpoint facing the hovered cell, for external equipment. */
function hoveredHardpoint(): { module: PlacedModule; hardpoint: HardpointState } | null {
  if (!hover) return null;
  for (const module of station.modules) {
    for (const hardpoint of hardpointsOf(station, module)) {
      const facing = {
        north: { x: hardpoint.x, y: hardpoint.y - 1 },
        south: { x: hardpoint.x, y: hardpoint.y + 1 },
        east: { x: hardpoint.x + 1, y: hardpoint.y },
        west: { x: hardpoint.x - 1, y: hardpoint.y },
      }[hardpoint.side];
      if (facing.x === hover.x && facing.y === hover.y && !hardpoint.equipment && !hardpoint.blocked && !hardpoint.taken) {
        return { module, hardpoint };
      }
    }
  }
  return null;
}

function setTool(next: Tool): void {
  // Nothing is placed by hand in the campaign: parts are launched, and crew install equipment from the hold.
  if (next && station.campaign && next.kind !== "equip" && next.kind !== "dock") {
    const why = "In the campaign, parts arrive by launch and crew install them.";
    say(why, true);
    showHint(lastPress, why);
    return;
  }
  // Building is locked while a challenge runs, whether by button or shortcut.
  if (next && station.challenge?.outcome === "running") {
    const why = "Building is locked while a challenge runs. You can still move crew, or give up the challenge to build.";
    say(why, true);
    showHint(lastPress, why);
    return;
  }
  tool = next;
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
  hint(
    tool?.kind === "remove"
      ? "Click a module to remove it."
      : tool?.kind === "equip"
        ? EQUIPMENT_TYPES[tool.equipment].mount === "external"
          ? "Point at the empty cell beside a free hardpoint (green marks)."
          : "Click a module with a free slot."
        : "",
  );
  dirty = true;
}

/** The player chose a speed. Playing on while Decisions wait puts them off. */
function setSpeed(next: number): void {
  decisionPause.playerChose(next, waitingDecisions(station));
  applySpeed(next);
}

function applySpeed(next: number): void {
  speed = next;
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === speed));
  }
}

/** Shows an overlay, or hides it if it is already showing. */
function toggleOverlay(kind: OverlayKind): void {
  overlay = overlay === kind ? null : kind;
  if (overlay) usedOverlay = true;
  for (const button of overlaysEl.querySelectorAll<HTMLButtonElement>("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.overlay === overlay));
  }
  dirty = true;
}

function click(): void {
  if (!hover) return;
  if (tool?.kind === "dock") {
    const placement = hoveredPlacement(tool.module);
    if (placement && run({ type: "dock", arrivalId: tool.arrivalId, position: placement.position, rotation })) {
      const name = MODULE_TYPES[tool.module].name.toLowerCase();
      setTool(null);
      say(`The ${name} is docking. It will take about a quarter orbit.`);
    }
  } else if (tool?.kind === "place") {
    const placement = hoveredPlacement(tool.module);
    if (placement) run({ type: "place", module: placement.type, position: placement.position, rotation });
  } else if (tool?.kind === "remove") {
    const target = moduleAt(hover);
    if (target) {
      if (run({ type: "remove", moduleId: target.id }) && selectedId === target.id) selectedId = null;
    }
  } else if (tool?.kind === "equip") {
    const equipment = tool.equipment;
    if (EQUIPMENT_TYPES[equipment].mount === "external") {
      const target = hoveredHardpoint();
      if (!target) say("Point at the empty cell beside a free hardpoint.", true);
      else if (!station.campaign) run({ type: "fit", moduleId: target.module.id, mount: { kind: "hardpoint", index: target.hardpoint.index }, equipment });
      else {
        const method = externalMethod(station);
        if (run({ type: "queue-install", moduleId: target.module.id, mount: { kind: "hardpoint", index: target.hardpoint.index }, equipment, method })) {
          setTool(null);
          const name = EQUIPMENT_TYPES[equipment].name.toLowerCase();
          say(method === "arm" ? `Queued: the robotic arm will fit the ${name}.` : `Queued: two crew will fit the ${name} on a spacewalk.`);
        }
      }
    } else {
      const target = moduleAt(hover);
      if (!target) return;
      const slot = target.slots.indexOf(null);
      if (station.campaign) {
        // A free slot that no job is already waiting to fill.
        const waiting = station.campaign.jobs.filter((j) => j.moduleId === target.id && j.mount?.kind === "slot").map((j) => j.mount?.index);
        const free = target.slots.findIndex((e, i) => e === null && !waiting.includes(i));
        if (free === -1) say(target.slots.length === 0 ? "This module has no slots." : "This module has no free slot.", true);
        else if (run({ type: "queue-install", moduleId: target.id, mount: { kind: "slot", index: free }, equipment })) {
          setTool(null);
          say(`Queued: crew will install the ${EQUIPMENT_TYPES[equipment].name.toLowerCase()}.`);
        }
      } else if (slot === -1) say(target.slots.length === 0 ? "This module has no slots." : "This module's slots are full.", true);
      else run({ type: "fit", moduleId: target.id, mount: { kind: "slot", index: slot }, equipment });
    }
  } else {
    selectedId = moduleAt(hover)?.id ?? null;
    dirty = true;
  }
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

  const render = (): void => {
    scene.removeChildren().forEach((child) => child.destroy({ children: true }));
    const { width, height } = app.screen;
    const o = origin();
    scene.addChild(drawGrid(width, height, o.x, o.y, zoom));
    // For tests and tools: where grid (0, 0) is on screen, and the zoom.
    view.dataset.originX = String(o.x);
    view.dataset.originY = String(o.y);
    view.dataset.zoom = String(zoom);

    const world = new Container();
    world.position.set(o.x, o.y);
    world.scale.set(zoom);
    const hovered = hover ? moduleAt(hover) : undefined;
    const external = tool?.kind === "equip" && EQUIPMENT_TYPES[tool.equipment].mount === "external";
    world.addChild(
      drawStation(station, {
        removing: tool?.kind === "remove" ? hovered?.id : undefined,
        selected: selectedId ?? undefined,
        showFreeHardpoints: external,
        overlay: overlay ? overlayFor(overlay, station) : undefined,
        status: stationReadings(station).failure.modules,
        waits: station.campaign ? moduleWaitsOf(station) : undefined,
        pulse: spacecraftWaiting() ? (performance.now() % 1200) / 1200 : undefined,
        labels: Math.max(0, Math.min(1, (zoom - ZOOM_LABELS_GONE) / (ZOOM_LABELS_FULL - ZOOM_LABELS_GONE))),
      }),
    );

    if (tool?.kind === "place" || tool?.kind === "dock") {
      const placement = hoveredPlacement(tool.module);
      if (placement) {
        const check = checkPlacement(station, placement);
        world.addChild(drawGhost(placement, check.ok));
        if (!check.ok) hint(check.message, true);
        else if (cutOffFromAir(station, placement)) {
          hint(`It would join only through truss, which carries no air: no air would reach it. Join it to a pressurised module instead.`, true);
        } else hint(`${MODULE_TYPES[tool.module].name}: click to ${tool.kind === "dock" ? "dock it at this port" : "place"}, R to rotate.`);
      }
    } else if (tool?.kind === "equip") {
      if (external) {
        const target = hoveredHardpoint();
        if (target) {
          world.addChild(drawEquipmentGhost(target.hardpoint, tool.equipment));
          const ticks = station.campaign ? spacewalkTicks(station, target.module.id, target.hardpoint.index) : null;
          if (ticks !== null && externalMethod(station) === "arm") {
            hint(`Robotic arm: about ${Math.round((ticks * ROBOTIC_ARM.slowdown * SECONDS_PER_TICK) / 60)} minutes, no crew. Click to queue.`);
          } else if (ticks !== null) {
            hint(`Spacewalk: about ${Math.round((ticks * SECONDS_PER_TICK) / 60)} minutes for two crew (${(ticks / TICKS_PER_ORBIT).toFixed(2)} of an orbit). Click to queue.`);
          }
        }
      } else if (hovered) {
        world.addChild(drawModuleOutline(hovered, hovered.slots.includes(null) ? palette.valid : palette.invalid));
      }
    } else if (!tool) {
      hint("");
    }
    if (dockPreview) world.addChild(drawGhost(dockPreview, true));
    // Crew outside on spacewalks.
    for (const job of stationReadings(station).campaign?.jobs ?? []) {
      if (!job.spacewalk || job.state !== "working") continue;
      const module = moduleById(job.moduleId);
      if (!module) continue;
      // A hook-up is worked on the module's hull.
      if (job.kind === "hook-up" || !job.mount) {
        world.addChild(drawSpacewalker(module.position));
        continue;
      }
      const hardpoint = hardpointsOf(station, module)[job.mount.index];
      if (!hardpoint) continue;
      const step = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[hardpoint.side];
      world.addChild(drawSpacewalker({ x: hardpoint.x + (step[0] ?? 0), y: hardpoint.y + (step[1] ?? 0) }));
    }
    scene.addChild(world);
    renderReadout();

    renderStatus(station);
    systems.render(station);
    renderEconomy(station);
    campaignPanels.render(station);
    chapterPanel.render(station);
    toolbar.render(station);
    notices.render(station);
    dockPopup.render(station);
    crewPopup.render(station);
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
      moveCrew: (from, to) => run({ type: "move-crew", from, to }),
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
    dirty = false;
  };

  let panning: { x: number; y: number } | null = null;

  app.stage.on("pointermove", (e: FederatedPointerEvent) => {
    if (panning) {
      camera.x += e.global.x - panning.x;
      camera.y += e.global.y - panning.y;
      panning = { x: e.global.x, y: e.global.y };
    }
    const o = origin();
    const cell = CELL * zoom;
    hover = { x: Math.floor((e.global.x - o.x) / cell), y: Math.floor((e.global.y - o.y) / cell) };
    // Near an edge of the cell: that edge's port, if any (in unzoomed pixels).
    const lx = (e.global.x - o.x - hover.x * cell) / zoom;
    const ly = (e.global.y - o.y - hover.y * cell) / zoom;
    const edges = [
      { side: "west" as const, d: lx },
      { side: "east" as const, d: CELL - lx },
      { side: "north" as const, d: ly },
      { side: "south" as const, d: CELL - ly },
    ].sort((a, b) => a.d - b.d);
    hoverSide = edges[0] && edges[0].d <= EDGE_PX ? edges[0].side : undefined;
    pointer = { x: e.global.x, y: e.global.y };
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
  app.stage.on("pointerdown", (e: FederatedPointerEvent) => {
    if (e.button === 2 || e.button === 1) {
      panning = { x: e.global.x, y: e.global.y };
      return;
    }
    if (e.button === 0) click();
  });
  // A right-click that doesn't drag cancels whatever is being placed; a right-drag pans.
  let rightDownAt: { x: number; y: number } | null = null;
  app.stage.on("rightdown", (e: FederatedPointerEvent) => {
    rightDownAt = { x: e.global.x, y: e.global.y };
  });
  app.stage.on("rightup", (e: FederatedPointerEvent) => {
    if (rightDownAt && Math.hypot(e.global.x - rightDownAt.x, e.global.y - rightDownAt.y) < 4 && tool) setTool(null);
    rightDownAt = null;
  });
  const stopPanning = () => {
    panning = null;
  };
  app.stage.on("pointerup", stopPanning);
  app.stage.on("pointerupoutside", stopPanning);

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

  const difficulty = document.getElementById("difficulty") as HTMLSelectElement;
  difficulty.addEventListener("change", () => run({ type: "difficulty", difficulty: difficulty.value as Difficulty }));
  document.getElementById("new-station")?.addEventListener("click", () => showStart(false));
  document.getElementById("abandoned-new")?.addEventListener("click", () => showStart(false));
  document.getElementById("start-sandbox")?.addEventListener("click", () => startGame("sandbox"));
  document.getElementById("start-campaign")?.addEventListener("click", () => startGame("campaign"));
  document.getElementById("start-cancel")?.addEventListener("click", closeStart);
  // Fixed-tick loop (ADR 0002): speed only changes how many ticks run per real second.
  let pending = 0;
  app.ticker.add((ticker) => {
    pending += (ticker.deltaMS / 1000) * TICKS_PER_SECOND_AT_1X * speed;
    const ticks = Math.min(Math.floor(pending), MAX_TICKS_PER_FRAME);
    pending = Math.min(pending - ticks, MAX_TICKS_PER_FRAME);
    if (ticks > 0) {
      station = advance(station, ticks);
      dirty = true;
    }
    // Pause while a Decision waits that the player hasn't put off; resume once none does.
    const paused = decisionPause.update(waitingDecisions(station), speed, pauseSettingOn());
    if (paused !== null) {
      applySpeed(paused);
      dirty = true;
    }
    // A spacecraft still waiting, and not put off, gets the docking pop-up once it's free.
    const nextDock = decisionPause.facing(waitingDecisions(station)).find((d) => d.kind === "dock");
    if (nextDock && !dockPopup.isOpen() && station.campaign) {
      dockPopup.open(nextDock.id);
      dirty = true;
    }
    // Free docking ports pulse while a spacecraft waits: keep drawing.
    if (spacecraftWaiting()) dirty = true;
    if (dirty) render();
  });
  app.renderer.on("resize", () => {
    dirty = true;
  });
}

const chapterPanel = bindChapterPanel({ pause: () => setSpeed(0), resume: () => setSpeed(1) });
const systems = bindSystems({ toggleOverlay, overlay: () => overlay, changed: () => (dirty = true) });
const toolbar = bindToolbar(() => {
  if (tool) setTool(null);
});
/**
 * Choosing a port for an arrival: the window closes so the station is clear.
 * A spacecraft gets the docking pop-up, listing free docking ports; a module
 * is placed by pointing at a port.
 */
const startDocking = (arrivalId: number, module: ModuleTypeId) => {
  toolbar.close();
  if (isSpacecraft(module)) {
    if (tool) setTool(null);
    dockPopup.open(arrivalId);
    dirty = true;
  } else {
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
const notices = bindNotices({
  dock: startDocking,
  spacecraftArrived: (arrivalId) => {
    if (!dockPopup.isOpen()) dockPopup.open(arrivalId);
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
  pause: () => setSpeed(0),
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

let lastSpeed = 1;
bindKeyboard({
  undo: () => run({ type: "undo" }),
  togglePause: () => {
    if (speed === 0) setSpeed(lastSpeed);
    else {
      lastSpeed = speed;
      setSpeed(0);
    }
  },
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
