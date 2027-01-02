// The game in the browser: owns the current station and what the player is
// doing (tool, selection, camera, speed, overlay), draws each frame and runs
// the fixed-tick loop. Panels, banners, keys and saves live in src/ui.
import { createCamera } from "./ui/camera";
import { Application, Container, type FederatedPointerEvent, type WebGLRenderer } from "pixi.js";
import {
  applyCommand,
  equipmentName,
  createStation,
  EQUIPMENT_TYPES,
  footprintOf,
  isSpacecraft,
  moduleWaitsOf,
  DOCKING_TICKS,
  MODULE_TYPES,
  partReadout,
  orbitOf,
  readyMadeStation,
  type Command,
  wearRuns,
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
  approachPreview,
  envelopePreview,
  launchStorms,
  withMission,
  type MissionPatch,
  TICKS_PER_SECOND_AT_1X,
  summaryOf,
} from "./sim";
import { keepAchievements } from "./ui/achievements";
import { createBanners } from "./ui/banners";
import { buildPanel, drawPartPictures } from "./ui/buildPanel";
import { renderChallenge } from "./ui/challengePanel";
import { renderAlerts, renderStatus } from "./ui/hud";
import { renderInspector, repairOf, type InspectorActions } from "./ui/inspector";
import { renderEconomy, showNewsTab } from "./ui/economyPanel";
import { bindCampaignPanels, externalMethod } from "./ui/campaignPanels";
import { bindChapterPanel } from "./ui/chapterPanel";
import { bindNotices } from "./ui/notices";
import { bindTimeControls } from "./ui/timeControls";
import { bindDockPopup } from "./ui/dockPopup";
import { bindCrewPopup } from "./ui/crewPopup";
import { bindAttitudePopup } from "./ui/attitudePopup";
import { bindRolesPopup } from "./ui/rolesPopup";
import { bindCampaignComplete } from "./ui/campaignComplete";
import { bindShelterPopup } from "./ui/shelterPopup";
import { SKIP_SPEED } from "./ui/skip";
import { bindToolbar } from "./ui/toolbar";
import { bindStatusRoom } from "./ui/statusRoom";
import { bindSystems } from "./ui/systems";
import { hideHint, NEXT_STEP, showHint, type HintAnchor } from "./ui/hints";
import { EARTH_DETAIL, HINTS, isOn, LOOK, MOTION, NAMES, PAUSE_FOR_DECISIONS, settingNow, TEXT_SIZE } from "./ui/settings";
import type { Looking } from "./sound/heard";
import { inCrisis } from "./sound/music";
import { bindSound } from "./ui/sound";
import { bindSettings } from "./ui/settingsScreen";
import { bindPauseScreens } from "./ui/pauseScreens";
import { kindWords } from "./ui/gameWords";
import { backdropOf } from "./view/backdrop";
import { createEarthClock } from "./view/earthClock";
import { createCrewMotion } from "./view/crewMotion";
import { damageNow, type DamageNow } from "./view/damageLook";
import { detailAt, type Detail } from "./view/detail";
import type { EquipmentState } from "./view/equipmentLook";
import { equipmentStates } from "./view/equipmentState";
import { createBackdropView, type BackdropView } from "./view/backdropView";
import { makePicturesWith } from "./view/pictures";
import { showMission } from "./ui/missionPatch";
import { bindCameraMode } from "./ui/cameraMode";
import { bindKeyboard } from "./ui/keyboard";
import { simThread } from "./ui/simThread";
import { createTour } from "./ui/tour";
import { bringInFormerGames, earlierPoints, newGameId, openGame, type EarlierPoint } from "./ui/savedGames";
import { DEMO, demoOver, notInDemo } from "./ui/demo";
import { fillDemoOver } from "./ui/demoOver";
import { desktop } from "./ui/desktop";
import { bindWindow, showScreen } from "./ui/gameWindow";
import { keepSaving, saveWords } from "./ui/saves";
import { bindMenus } from "./ui/menus";
import { escDoes } from "./ui/screens";
import { fillTitle, readTitle, roomForStation } from "./ui/titleScreen";
import { bindLog, note, watchForTrouble } from "./ui/trouble";
import { bindSpeedTest } from "./ui/speedTest";
import { bindLoadScreen } from "./ui/loadScreen";
import { bindNewGame } from "./ui/newGameScreens";
import { ask } from "./ui/dialogs";
import { iconSvg } from "./view/logo";
import { DRIFT } from "./view/portrait";
import { createPortraitView, type PortraitView } from "./view/portraitView";
import {
  CELL,
  drawApproaches,
  drawEquipmentGhost,
  drawGhost,
  drawSpinEnvelope,
  drawGrid,
  drawModuleOutline,
  drawPointedName,
  drawSpacewalker,
  drawStation,
  drawsIllustrated,
  stationDrawKey,
  type StationDrawing,
  type StationDrawOptions,
} from "./view/stationView";
import { overlayFor, type OverlayKind } from "./view/overlays";
import { hideLeftOut, leftOut } from "./view/leaveOut";
import { createDepartures } from "./view/spacecraftView";
import { spacewalkerCells } from "./view/spacewalkers";
import { intentAt, moduleAt as moduleAtCell, toolHint, toolLocked, type Tool } from "./ui/intent";
import { gestures, type PointerInput } from "./ui/gestures";
import { palette } from "./view/palette";
import { esc } from "./ui/html";
import { orbitsLong } from "./ui/words";
import fontLicence from "./assets/fonts/OFL.txt?url";
import allLicences from "./assets/licences.txt?url";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
/** What the device asks for (#361). */
const deviceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
let lessMotion = false;
/** Whether as little as possible moves by itself: chosen in Settings, or asked for by the device. */
const reducedMotion = (): boolean => lessMotion || (deviceMotion?.matches ?? false);
/** The map's element: the canvas fills it. */
const view = document.getElementById("view") as HTMLElement;
let station: Station = createStation();
/** The saved game being played (#355): the station is kept there as it changes. None until one is started or opened. */
let gameId: string | null = null;
/**
 * The clock, on its own thread (#263): it runs the ticks and hands the station
 * back. Every command is applied here, to the station on screen, and handed
 * to the clock to carry on from.
 */
const sim = simThread(station, (ran) => {
  const before = station;
  station = ran.station;
  tickedAt = performance.now();
  moved = true;
  // The tick, for the browser benchmark's ticks a second.
  view.dataset.tick = String(station.tick);
  if (ran.stopped) {
    time.endSkip(ran.stopped);
    dirty = true;
  }
  // A speed test keeps the speed it asked for, and has no alarms.
  if (!speedTest.running()) sound.ticked(before, station, { speed: time.speed(), skipping: time.skipping(), stopped: Boolean(ran.stopped) });
  // Something went wrong at speed (#164): drop to 1×, never unpausing.
  if (!speedTest.running()) time.ticked(before, station);
  // The clock waits after a stop until it's told the speed again.
  if (ran.held) sentSpeed = null;
}, (what, error) => {
  note(`The simulation (${what})`, error);
  document.body.dataset.clock = sim.where;
  if (what === "worker") {
    sayTrouble("The game's background thread stopped working, so the game carries on without it. A big station may run slower.");
    return;
  }
  // The same tick would fail again: stop, and leave it to the player.
  time.endSkip(null);
  time.setSpeed(0);
  sentSpeed = null;
  dirty = true;
  sayTrouble("The simulation hit an error, so the game is paused. Export your station from This game, in the menu, to keep a copy.");
});
document.body.dataset.clock = sim.where;
/** When the frame being drawn began, which comes evenly; what's done before Earth is drawn in it doesn't. */
let frameAt = 0;
/** When the last ticks arrived. */
let tickedAt = 0;
/** The station the view last showed, to see what has undocked since (#271); null for a game just opened. */
let lastShown: Station | null = null;
/** Whether any spacecraft are still flying off. */
let leaving = false;
/** Each station's warnings: the clock sends them with it, and the view reads them every frame. */
const failureOf = (s: Station) => stationReadings(s).failure;
/** The speed last sent to the clock; null to send it again. */
let sentSpeed: string | null = null;
/** Tells the clock the speed, when it has changed: paused while the page is hidden, as a page's frames stop then. */
function syncSpeed(): void {
  const skipping = time.skipping();
  const speed = document.hidden ? 0 : skipping ? SKIP_SPEED : time.speed();
  const key = `${speed}:${skipping}`;
  if (key === sentSpeed) return;
  sentSpeed = key;
  // Paused, the station stays as the player last saw it: ticks already on their way are dropped.
  if (speed === 0) sim.adopt(station);
  sim.setSpeed(speed, skipping);
}
document.addEventListener("visibilitychange", syncSpeed);
let tool: Tool = null;
/** Speed, pause, Skip to next and the pop-ups that hold the clock (#224, #229). */
const time = bindTimeControls(
  () => station,
  (text, bad) => say(text, bad),
  () => (dirty = true),
);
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
/** The settings the view is drawn by, as they are now (#267). */
let look = settingNow(LOOK);
let showNames = isOn(NAMES);
let earthDetail = settingNow(EARTH_DETAIL);
/** The settings that make the game easier to see and to sit with (#361): the page's styles go by them too. */
function setAccessibility(): void {
  lessMotion = settingNow(MOTION) === "reduced";
  const page = document.documentElement.dataset;
  page.textSize = settingNow(TEXT_SIZE);
  page.motion = settingNow(MOTION);
}
setAccessibility();
// With nothing moving, nothing is drawn (#317), so a change on the device asks for it.
deviceMotion?.addEventListener("change", () => (dirty = true));
/** Whether any overlay has been shown this visit (the tour asks for one). */
let usedOverlay = false;
/** The map's camera: pans, zooms (kept across a reload) and fits the station (#229). */
const camera = createCamera(view, () => {
  repoint();
  dirty = true;
});
let dirty = true;
/** Draws this many dots however big the window is, for the speed test; null for the screen's own. Nothing to draw with until the graphics start. */
let drawDots: (dots: number | null) => void = () => undefined;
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
/** Until then, ordinary messages wait their turn: the one showing is about something that went wrong with the game. */
let troubleUntil = 0;

/** Says that the game itself went wrong, for long enough to notice and read (#316). */
function sayTrouble(text: string): void {
  const forMs = 15_000;
  troubleUntil = 0;
  say(text, true, forMs);
  troubleUntil = performance.now() + forMs;
}
let hushing = 0;
/** Shows the result of an action for a few seconds. */
function say(text: string, bad = false, forMs = 3000): void {
  if (!bad && performance.now() < troubleUntil) return;
  message.textContent = text;
  message.classList.toggle("bad", bad);
  stickyUntil = text ? performance.now() + forMs : 0;
  placeMessage();
  // In play a hint takes its place in time; on a screen there are none, so it goes by itself, once it can have been read.
  clearTimeout(hushing);
  if (text) hushing = window.setTimeout(() => menus.showing() !== null && (message.textContent = ""), Math.max(forMs, 6000));
}

/**
 * The message keeps clear of an open campaign window and the offer detail
 * beside it (#190): it moves into the room to their right, above the bar.
 */
function placeMessage(): void {
  const open = document.getElementById("window");
  if (!open || open.hidden || open.getClientRects().length === 0 || !message.textContent) {
    message.style.removeProperty("left");
    message.style.removeProperty("transform");
    message.style.removeProperty("max-width");
    return;
  }
  const left = open.getBoundingClientRect().right + 8;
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
  sound.ran(command, result.ok);
  if (result.ok) {
    station = result.station;
    sim.adopt(station);
    // What's undone was never seen to happen: nobody travels back, and nothing flies off.
    if (command.type === "undo") lastShown = null;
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

/** Starts the game chosen on the New game screens, as a saved game of its own. */
function launch(next: Station): void {
  play(next, newGameId());
  say(next.campaign ? "A new campaign: your crew of 2 are aboard and the station is running." : "");
}

/** Opens a saved game, as it was left or at an Earlier point. Returns why, if it can't be read or isn't in the demo. */
function playSaved(id: string, point?: EarlierPoint): string | null {
  // The one being played is kept as it is now first, in case it's the same one.
  saveNow();
  const opened = openGame(id, point);
  const why = opened.ok ? notInDemo(summaryOf(opened.station)) : opened.message;
  if (opened.ok && why === null) play(opened.station, id);
  return why;
}

/** Plays a saved game chosen on a screen, or says why it can't. */
function playChosen(id: string): void {
  const why = playSaved(id);
  if (why !== null) say(`That game couldn't be opened: ${why}`, true);
}

/** Plays this station as this saved game, whatever was showing before. From the title, a game starts at 1×. */
function play(next: Station, id: string): void {
  if (menus.atTitle()) time.setSpeed(1);
  menus.close();
  replaceStation(next, id);
}

/** The Earlier points of the game being played. */
const pointsNow = (): EarlierPoint[] => (gameId === null ? [] : earlierPoints(gameId));

/** Goes back to an Earlier point of the game being played. It waits there, so there's time to see what to do differently. */
function goBack(point: EarlierPoint): void {
  const why = gameId === null ? null : playSaved(gameId, point);
  if (why !== null) return say(`That Earlier point couldn't be loaded: ${why}`, true);
  time.setSpeed(0);
  say(`Back to orbit ${orbitOf(station).orbit}, and paused. Good luck.`);
}

/** Saves the game being played before it's left. If it can't be, the player says whether to leave all the same. */
async function savedToLeave(): Promise<boolean> {
  const kept = saveNow();
  if (kept !== "full" && kept !== "blocked") return true;
  desktop()?.window.asking(true);
  const text = `${saveWords(kept, station).trouble} What you've done since it was last saved is lost if you go now.`;
  const leave = await ask({ title: "Quit without saving?", text, yes: "Quit without saving", no: "Don't quit" });
  desktop()?.window.asking(false);
  return leave;
}

/** Leaves the game being played for the Title screen. */
async function quitToTitle(): Promise<void> {
  if (!(await savedToLeave())) return;
  gameId = null;
  menus.open("title");
}

/** Closes the desktop version: from a menu, or with the window's own button (#406). */
async function quitToDesktop(): Promise<void> {
  if (await savedToLeave()) desktop()?.window.quit();
}

/** Whether something waits for the player's answer: a Decision they haven't put off, or the pop-up of one. Nothing does once the station is abandoned. */
const asked = (): boolean =>
  !station.abandoned &&
  (["attitude", "roles", "shelter", "complete"].some((popup) => time.waiting(popup)) || dockPopup.isOpen() || crewPopup.isOpen() || time.decisions.facing(waitingDecisions(station)).length > 0);

/** Stops the game and opens the Pause screen (#360), but not over something that waits for an answer. */
function openPause(): void {
  if (asked()) return say("Can't open the menu: something is waiting for your answer.", true);
  menus.open("pause");
}

/** Leaves the station being played, saved, for this one, kept as this saved game (or nowhere, for the speed test), and resets the view around it. */
function replaceStation(next: Station, id: string | null): void {
  saveNow();
  gameId = id;
  station = next;
  lastShown = null;
  // The speed test's own stations run in the demo too: nobody plays them, and nothing of them is kept.
  sim.adopt(next, id === null);
  // Its clock waits until it has been drawn.
  sim.setSpeed(0, false);
  sentSpeed = null;
  document.body.classList.toggle("campaign", next.campaign !== null);
  banners.reset(next);
  notices.reset(next);
  time.reset();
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
  camera.centre();
  saveNow();
  dirty = true;
}

function moduleById(id: number | null): PlacedModule | undefined {
  return station.modules.find((m) => m.id === id);
}

function moduleAt(cell: GridCell): PlacedModule | undefined {
  return moduleAtCell(station, cell);
}

/** Modules below nominal air pressure (#155): a gauge each, by share of nominal and level. */
const pressureGauges = (s: Station) =>
  Object.fromEntries(Object.entries(s.pressure).map(([id, p]) => [id, { share: p / NOMINAL_PRESSURE_KPA, level: pressureLevel(p) }]));
/** Whether any module is in red and counting down to offline: those pulse. */
const anyRed = (s: Station) => Object.values(failureOf(s).modules).some((m) => m.ticksToOffline !== null);
/** Whether a spacecraft waits in orbit for a docking port. */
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

/**
 * Whether the pop-up place (#225) is taken by another than `mine`, a briefing is
 * being read, or a tool is in hand: a Decision's pop-up then waits to open by itself.
 */
function popupPlaceTaken(mine: "dock" | "crew"): boolean {
  if (tool !== null || time.waiting("briefing")) return true;
  return shelterPopup.isOpen() || rolesPopup.isOpen() || completeScreen.isOpen() || (mine !== "dock" && dockPopup.isOpen()) || (mine !== "crew" && crewPopup.isOpen());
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

/** The map: the canvas's layers, drawn again only as far as something in them has changed. */
interface MapView {
  /** What's drawn over the backdrop. */
  layer: Container;
  /** Draws the grid, the station and what follows the pointer, as they are now. */
  render(): void;
  /** Moves what pulses, flies or burns, on the drawing already made. */
  animate(): void;
  /** Whether anything on it moves by itself now. */
  moving(): boolean;
  /** Puts the scene on the screen, if it has changed since it last was. */
  paint(): void;
}

/** While only the crew move, the station is drawn this far apart at most, about 30 times a second: they're slow, and every drawing costs the whole view (#384). */
const CREW_FRAME_MS = 30;

function createMapView(app: Application, backdrop: BackdropView, origin: () => { x: number; y: number }): MapView {
  /** Something in the scene has changed since it was last drawn. */
  let sceneChanged = true;
  // The view in layers (#186): the grid, redrawn only when the screen, camera
  // or zoom move; the station, redrawn only when something it shows changes;
  // and on top what follows the pointer, redrawn each time. Pulses animate
  // the station's drawing in place.
  const layer = new Container();
  const gridLayer = new Container();
  const world = new Container();
  const top = new Container();
  // Spacecraft flying off after they've undocked (#271): the station no longer holds them.
  const departures = createDepartures();
  const earthClock = createEarthClock();
  layer.addChild(gridLayer, world, departures.layer);
  let gridKey = "";
  type Drawn = { key: string; drawing: StationDrawing; illustrated: boolean; detail: Detail };
  let drawn: Drawn | null = null;
  // The other detail levels' drawings (#273), kept so that zooming back draws nothing again while they still stand.
  const shelf = new Map<Detail, Drawn>();
  const clearShelf = (): void => {
    for (const d of shelf.values()) d.drawing.layer.destroy({ children: true });
    shelf.clear();
  };
  /** Takes a drawing off the view: kept if it's another level of what's showing now, or else destroyed. */
  const putAway = (d: Drawn): void => {
    world.removeChild(d.drawing.layer);
    if (d.illustrated && drawn?.illustrated && d.detail !== drawn.detail) {
      shelf.get(d.detail)?.drawing.layer.destroy({ children: true });
      shelf.set(d.detail, d);
    } else d.drawing.layer.destroy({ children: true });
  };
  // Turning an overlay on or off crossfades between the two looks (#268); the old drawing fades out over the new.
  let fading: { from: Drawn; start: number; ms: number } | null = null;
  const CROSSFADE_MS = 150;
  /** How far out a free docking port's ring stands, of its way out as it pulses, when motion is reduced (#361). */
  const STEADY_RING = 0.35;
  const clear = (layer: Container) => layer.removeChildren().forEach((child) => child.destroy({ children: true }));

  /** What each piece of equipment is doing (#269), worked out once for each state of the station. */
  let equipmentFor: { station: Station; states: Record<string, EquipmentState> } | null = null;
  const equipmentNow = (): Record<string, EquipmentState> => {
    if (equipmentFor?.station !== station) equipmentFor = { station, states: equipmentStates(station, backdropOf(station.orbit, station.tick).night) };
    return equipmentFor.states;
  };

  /** The damage that moves with the readings (#272), worked out once a tick. */
  let damageFor: { station: Station; speed: number; now: DamageNow } | undefined;
  const damageShown = (): DamageNow => {
    // Paused, a flash keeps the length it had.
    const speed = time.speed() || (damageFor?.speed ?? 1);
    if (damageFor?.station !== station || damageFor.speed !== speed) damageFor = { station, speed, now: damageNow(station, speed) };
    return damageFor.now;
  };
  /** The crew, wherever they've got to (#384): the same people whatever is drawn again under them. */
  const crew = createCrewMotion();
  /** How many of them are on the screen. */
  let crewSeen = 0;
  /** What flames and mist move by: tenths of a second the clock has run, at any speed, so they never race or strobe. */
  let flameClock = 0;
  let flameAt = 0;

  /** Pulses only (#228): red modules and free docking ports, set on the drawing already made, nothing drawn again. */
  const animateView = (): void => {
    sceneChanged = true;
    if (fading && drawn) {
      const t = Math.min(1, (performance.now() - fading.start) / fading.ms);
      fading.from.drawing.layer.alpha = 1 - t;
      drawn.drawing.layer.alpha = t;
      if (t >= 1) {
        putAway(fading.from);
        fading = null;
      }
    }
    const night = drawn?.illustrated ? backdropOf(station.orbit, station.tick).night : 0;
    leaving = departures.animate(performance.now(), night, reducedMotion());
    const part = sinceTick();
    const now = performance.now();
    const passed = time.speed() > 0 ? Math.min(250, now - flameAt) : 0;
    flameClock += passed / 100;
    flameAt = now;
    const steady = reducedMotion();
    if (drawn?.illustrated) {
      crew.follow(station, steady);
      crew.pass(passed / 1000, time.speed(), steady);
      const bodies = crew.bodies(steady);
      crewSeen = drawn.drawing.showCrew(bodies);
      fading?.from.drawing.showCrew(bodies);
      // For tests: who has got where, and how many are on their way.
      const { inside, outside, travelling } = crew.whereabouts();
      view.dataset.crew = JSON.stringify(inside);
      view.dataset.outside = String(outside);
      view.dataset.visiting = String(crew.visiting());
      view.dataset.travelling = String(travelling);
    } else {
      // Nobody was watching: they're where they belong when they're next seen.
      crew.settle();
      crewSeen = 0;
    }
    drawn?.drawing.animate({
      redPulse: anyRed(station) && !steady ? (now % 1400) / 1400 : undefined,
      pulse: spacecraftWaiting() ? (steady ? STEADY_RING : (now % 1200) / 1200) : undefined,
      equipment: drawn.illustrated ? { states: equipmentNow(), tick: station.tick, moment: station.tick + part, steady, night, damage: damageShown(), clock: flameClock } : undefined,
    });
  };

  /** How much of the next tick has gone by, so what moves does so smoothly; none while the clock is stopped. */
  const sinceTick = (now = performance.now()): number => (document.hidden || time.speed() === 0 ? 0 : Math.min(1, (Math.max(0, now - tickedAt) / 1000) * TICKS_PER_SECOND_AT_1X * time.speed()));
  /** Earth glides between ticks at High detail (#401). Low is for slower graphics, and every frame of it costs the whole view: it moves with the ticks. With motion reduced it glides all the same: it passes by either way, and jumps are harder on the eye. */
  const earthGlides = (): boolean => look === "illustrated" && !overlay && earthDetail === "high" && !leftOut("earth");
  /** Draws Earth as it is at this moment; whether that changed anything. */
  const showEarth = (width: number, height: number): boolean => {
    const storms = launchStorms(station).map((s) => ({ latitude: s.site.latitude, longitude: s.site.longitude, strength: s.strength }));
    const moment = earthGlides() ? earthClock.at(station.tick, sinceTick(frameAt), time.speed(), frameAt) : station.tick;
    const changed = backdrop.update(backdropOf(station.orbit, moment, storms), width, height, reducedMotion(), earthDetail);
    // For tests: the moment Earth was last drawn at, in ticks.
    if (changed) view.dataset.earthMoment = moment.toFixed(3);
    // For tests: the moment and the storms the backdrop shows now.
    if (backdrop.ready()) view.dataset.earthDrawn = `${station.tick}:${storms.length}`;
    return changed;
  };

  /** Earth behind the station, and the grid over it. */
  const showBackdrop = (illustrated: boolean, width: number, height: number, o: { x: number; y: number }): void => {
    const building = tool !== null || dockPreview !== null;
    backdrop.layer.visible = illustrated;
    if (illustrated && !leftOut("earth")) showEarth(width, height);
    // For tests: Earth's pictures have loaded and it has been drawn.
    if (illustrated && backdrop.ready()) view.dataset.earth = "ready";
    gridLayer.visible = !illustrated || building;
    view.dataset.look = illustrated ? "illustrated" : "schematic";
    view.dataset.grid = String(gridLayer.visible);
    const nextGridKey = `${width}x${height}@${o.x},${o.y}x${camera.zoom}`;
    if (gridLayer.visible && nextGridKey !== gridKey) {
      clear(gridLayer);
      gridLayer.addChild(drawGrid(width, height, o.x, o.y, camera.zoom));
      gridKey = nextGridKey;
    }
  };

  /** How the station is drawn now: what's picked out on it, its warnings and its overlay. */
  const drawOptions = (): StationDrawOptions => {
    const hovered = hover ? moduleAt(hover) : undefined;
    const fitting = tool?.kind === "equip" && EQUIPMENT_TYPES[tool.equipment].mount === "external" ? tool.equipment : undefined;
    return {
      removing: tool?.kind === "remove" ? hovered?.id : undefined,
      selected: selectedId ?? undefined,
      pointedOut: pointedOut ?? undefined,
      fitting,
      markPorts: (tool !== null && tool.kind !== "remove") || dockPopup.isOpen(),
      overlay: overlay ? overlayFor(overlay, station) : undefined,
      status: failureOf(station).modules,
      pressure: pressureGauges(station),
      // The direction of travel (#157): east until the player picks an attitude in chapter 3.
      travel: station.campaign ? (station.campaign.attitude ?? "east") : undefined,
      waits: station.campaign ? moduleWaitsOf(station) : undefined,
      labels: camera.labels() > 0,
      names: showNames,
      detail: detailAt(camera.zoom),
      look,
    };
  };

  /** The station's drawing for these options: the one showing if it still stands, one from the shelf, or a new one. */
  const showStation = (options: StationDrawOptions): StationDrawing => {
    const key = stationDrawKey(station, options);
    if (drawn?.key === key) return drawn.drawing;
    const shows = drawsIllustrated(options);
    const detail = detailAt(camera.zoom);
    const changed = drawn !== null && drawn.illustrated !== shows;
    const zoomed = drawn !== null && drawn.illustrated && shows && drawn.detail !== detail;
    const fade = (changed || zoomed) && !reducedMotion() ? CROSSFADE_MS : 0;
    // Any earlier fade ends now.
    if (fading) putAway(fading.from);
    fading = null;
    // Something it shows changed, not just the zoom: the other levels are out of date too.
    if (!zoomed) clearShelf();
    const kept = shelf.get(detail);
    if (kept?.key === key) shelf.delete(detail);
    const outgoing = drawn;
    drawn = shows && kept?.key === key ? kept : { key, drawing: drawStation(station, options), illustrated: shows, detail };
    const fresh = drawn !== kept;
    drawn.drawing.layer.alpha = 1;
    world.removeChild(top);
    if (outgoing) {
      // The drawing going out stays while the new one fades in over it.
      if (fade > 0) {
        fading = { from: outgoing, start: performance.now(), ms: fade };
        drawn.drawing.layer.alpha = 0;
      } else putAway(outgoing);
    }
    // For tests: how long the last change of look took to fade, in ms.
    if (changed) view.dataset.crossfade = String(fade);
    world.addChild(drawn.drawing.layer, top);
    if (fresh) hideLeftOut(drawn.drawing.layer);
    // For tests: the level of detail showing.
    view.dataset.detail = shows ? detail : "";
    // For tests: whether ports are marked in their colours (#334).
    view.dataset.marks = String(!shows || options.markPorts === true);
    // How many times the station has been drawn from scratch (#228): tests and the benchmark read it.
    if (fresh) view.dataset.draws = String(Number(view.dataset.draws ?? 0) + 1);
    // How many display objects the station drawing holds (#228): a long run mustn't grow it.
    const count = (c: Container): number => c.children.reduce((n, child) => n + 1 + count(child), 0);
    view.dataset.objects = String(count(drawn.drawing.layer) + count(top));
    return drawn.drawing;
  };

  /** The names of the modules pointed at, on the map or from a panel, and selected (#330). Not while building: the hint says what's there. */
  const showPointedNames = (): void => {
    const always = showNames && camera.labels() > 0.5;
    const ids = [!tool && hover ? moduleAt(hover)?.id : undefined, pointedOut, selectedId];
    const named = always ? [] : station.modules.filter((m) => ids.includes(m.id));
    for (const m of named) top.addChild(drawPointedName(m, camera.zoom));
    // For tests: whose names show.
    view.dataset.names = (always ? station.modules : named).map((m) => m.id).join(",");
  };

  /** What follows the pointer: what the tool in hand would do here, and the approaches and envelopes to keep clear. */
  const showPointed = (illustrated: boolean): void => {
    // What pointing here with the tool in hand would do: its preview and hint.
    clear(top);
    if (illustrated) showPointedNames();
    else view.dataset.names = "";
    const intent = intentAt(station, tool, hover, rotation, externalMethod(station), tool ? hoverEdge : hoverSide);
    const ghost = intent.ghost;
    // The Centrifuge's spin envelope (#255): shown while placing a module, where it matters.
    const placing = ghost?.kind === "module" ? ghost.placement : (dockPreview ?? undefined);
    const envelope = placing ? envelopePreview(station, placing) : [];
    if (envelope.length > 0) top.addChild(drawSpinEnvelope(envelope));
    // The approaches docking ports need clear (#298): while building outside the station, or choosing a port.
    const outside = tool?.kind === "place" || tool?.kind === "dock" || (tool?.kind === "equip" && EQUIPMENT_TYPES[tool.equipment].mount === "external");
    const approaches = outside || dockPopup.isOpen() ? approachPreview(station, placing) : [];
    // A piece pointed into one is what's in its way.
    if (tool?.kind === "equip" && intent.hint?.bad) for (const c of approaches) if ((c.x === hover?.x && c.y === hover?.y) || (ghost?.kind === "equipment" && ghost.cells.some((g) => g.x === c.x && g.y === c.y))) c.obstructed = true;
    if (approaches.length > 0) top.addChild(drawApproaches(approaches));
    // For tests: how many cells of approach show, and how many of them are obstructed.
    view.dataset.approach = `${approaches.length}:${approaches.filter((c) => c.obstructed).length}`;
    if (ghost?.kind === "module") top.addChild(drawGhost(ghost.placement, ghost.ok));
    else if (ghost?.kind === "equipment") top.addChild(drawEquipmentGhost(ghost.hardpoint, ghost.equipment, ghost.cells));
    else if (ghost?.kind === "outline") top.addChild(drawModuleOutline(ghost.module, ghost.ok ? palette.valid : palette.invalid));
    if (intent.hint) hint(intent.hint.text, intent.hint.bad ?? false);
    else if (!tool) hint("");
    if (dockPreview) top.addChild(drawGhost(dockPreview, true));
    // Crew outside on spacewalks, in the schematic; the Illustrated look draws its own crew (#270).
    if (!illustrated) for (const cell of spacewalkerCells(station)) top.addChild(drawSpacewalker(cell));
  };

  /** The canvas: grid, station and what follows the pointer. */
  const renderView = (): void => {
    sceneChanged = true;
    // How many times the view has been worked out (#228): tests read it to see a pulse doesn't.
    view.dataset.views = String(Number(view.dataset.views ?? 0) + 1);
    const { width, height } = app.screen;
    const o = origin();
    // The Illustrated look (#267): Earth behind the station, and the grid only while
    // building. Schematic, or an overlay showing, is the plain grid as ever.
    const illustrated = look === "illustrated" && !overlay;
    // What has undocked since the last look flies off, in the Illustrated look.
    if (illustrated && lastShown) departures.watch(lastShown, station, performance.now());
    else departures.clear();
    if (!lastShown) crew.settle();
    lastShown = station;
    showBackdrop(illustrated, width, height, o);
    // For tests and tools: where grid (0, 0) is on screen, and the zoom.
    view.dataset.originX = String(o.x);
    view.dataset.originY = String(o.y);
    view.dataset.zoom = String(camera.zoom);
    view.dataset.pointedOut = pointedOut === null ? "" : String(pointedOut);

    world.position.set(o.x, o.y);
    world.scale.set(camera.zoom);
    departures.layer.position.set(o.x, o.y);
    departures.layer.scale.set(camera.zoom);
    const options = drawOptions();
    const drawing = showStation(options);
    const seen = { left: -o.x / camera.zoom, top: -o.y / camera.zoom, right: (width - o.x) / camera.zoom, bottom: (height - o.y) / camera.zoom };
    // For tests: how many pieces of the station are off the screen, and not drawn.
    view.dataset.away = String(drawing.showWithin(seen));
    fading?.from.drawing.showWithin(seen);
    drawing.fadeLabels(camera.labels());
    drawing.showWarnings(options.status ?? {});
    animateView();

    showPointed(illustrated);
    renderReadout();
  };

  return {
    layer,
    render: renderView,
    animate: animateView,
    // Free docking ports and red modules pulse, looks crossfade, and spacecraft, flames and strikes move with the clock.
    moving: () =>
      ((spacecraftWaiting() || anyRed(station)) && !reducedMotion()) || fading !== null || leaving || (time.speed() > 0 && (drawn?.drawing.moving === true || (crewSeen > 0 && performance.now() - flameAt >= CREW_FRAME_MS && crew.moving(reducedMotion())) || (drawn?.illustrated === true && damageShown().strike !== undefined))),
    paint: () => {
      // Only Earth is drawn again for this, not the station in front of it.
      // And every frame, whatever else has moved: left out of those where the crew did, it stuttered behind them (#417).
      if (time.speed() > 0 && earthGlides() && backdrop.ready() && showEarth(app.screen.width, app.screen.height)) sceneChanged = true;
      if (sceneChanged) app.render();
      sceneChanged = false;
    },
  };
}

/** The station behind the Title screen (#356): the last one played, or one to look forward to. */
let pictured: Station = createStation();
/** That one, once it has been needed (#362). */
let readyMade: Station | null = null;
/** Orbits Earth has drifted behind it. */
let drifted = 0;

/**
 * Behind the Title screen: Earth drifts, no time passes, and nothing is drawn again that hasn't moved. Under another
 * screen it can hardly be seen, so it waits.
 */
function showPortrait(app: Application, portrait: PortraitView, ms: number): void {
  if (menus.showing() === "title" && !reducedMotion()) drifted += (Math.min(ms, 100) / 1000) * DRIFT;
  const { width, height } = app.screen;
  try {
    if (portrait.show({ station: pictured, width, height, room: roomForStation(), drifted, earthDetail }) || dirty) app.render();
    // For tests: whose station it is, and whether Earth is behind it.
    view.dataset.portrait = pictured.mission.name;
    if (portrait.ready()) view.dataset.portraitEarth = "ready";
  } catch (error) {
    // The picture is only that: without it the menu still works.
    note("The title's picture", error);
    pictured = createStation();
  }
  dirty = false;
}

/** Stations a screen wants pictures of on its cards (#357). */
const stills = new Map<HTMLCanvasElement, Station>();

/** Asks for a station's picture on this canvas, or none. */
function picture(canvas: HTMLCanvasElement, of: Station | null): void {
  if (of) stills.set(canvas, of);
  else {
    stills.delete(canvas);
    canvas.width = 0;
  }
}

/** Draws the pictures asked for, once Earth's own have loaded. */
function drawStills(portrait: PortraitView): void {
  for (const [canvas, of] of stills) {
    try {
      if (!portrait.still(canvas, of, earthDetail)) return;
    } catch (error) {
      // The card still says all there is to know.
      note("A saved game's picture", error);
    }
    stills.delete(canvas);
    // The backdrop was the picture's for a moment.
    dirty = true;
  }
}

/** What the module inspector's buttons do. */
const inspectorActions: InspectorActions = {
  unfit: (moduleId, mount) => {
    if (!station.campaign) run({ type: "unfit", moduleId, mount });
    else if (run({ type: "queue-removal", moduleId, mount, method: mount.kind === "hardpoint" ? externalMethod(station) : undefined })) {
      say("Queued: it will be taken off and put in the cargo hold.");
    }
  },
  moveCrew: (from, to, role) => run({ type: "move-crew", from, to, ...(role ? { role } : {}) }),
  repair: (moduleId, mount) => {
    if (run(repairOf(moduleId, mount))) say(mount.kind === "slot" ? "Queued: crew will repair it." : "Queued: crew will repair it on a spacewalk.");
  },
  fightFire: (moduleId) => {
    if (run({ type: "queue-fight-fire", moduleId })) say("Queued: crew will fight the fire.");
  },
  refit: (moduleId) => {
    if (run({ type: "queue-refit", moduleId })) say("Queued: crew will refit the burnt-out module.");
  },
  setMode: (moduleId, mode) => {
    if (run({ type: "set-mode", moduleId, mode })) say(`Set to ${mode === "normal" ? "Normal" : mode === "boost" ? "Boost" : "Economy"}.`);
  },
  makeExtinguisher: (moduleId) => {
    if (run({ type: "queue-make-extinguisher", moduleId })) say("Queued: crew will make an extinguisher.");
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
};

/** The name and patch in the corner of the screen. */
let missionShown: MissionPatch | null = null;
const modeLabel = document.getElementById("mode-label") as HTMLElement;

const corner = document.getElementById("panel") as HTMLElement;
/** Tells the page's styles how far down this comes, for what opens under it. */
function tellBottom(name: string, el: HTMLElement): void {
  new ResizeObserver(() => document.documentElement.style.setProperty(name, `${Math.ceil(el.getBoundingClientRect().bottom)}px`)).observe(el);
}
// A long name takes two lines.
tellBottom("--corner", corner);

/** The corner of the screen: whose station this is, and what kind of game. */
function renderCorner(): void {
  if (station.mission !== missionShown) showMission(document.getElementById("mission") as HTMLElement, (missionShown = station.mission));
  const words = kindWords(station);
  if (modeLabel.textContent !== words) modeLabel.textContent = words;
}

/** The HUD, panels, pop-ups and banners. */
function renderPanels(): void {
  placeMessage();
  renderCorner();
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
  completeScreen.render(station);
  if (shelterPopup.isOpen() || rolesPopup.isOpen() || completeScreen.isOpen() || time.waiting("briefing")) {
    if (dockPopup.isOpen()) dockPopup.close();
    if (crewPopup.isOpen()) crewPopup.close();
  }
  dockPopup.render(station);
  crewPopup.render(station);
  attitudePopup.render(station);
  // The Wear overlay's button shows once wear runs, from chapter 4 (#164).
  const wearButton = overlaysEl.querySelector<HTMLButtonElement>('[data-overlay="wear"]');
  if (wearButton && wearButton.hidden === wearRuns(station)) wearButton.hidden = !wearRuns(station);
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
  // Last, once a win's score and a finished campaign have been recorded. The speed test's stations are no saved game, so they earn nothing.
  if (gameId !== null) achieve(station);
  if (!speedTest.running()) tour.update({ station, usedOverlay });
  // Building is locked while a challenge runs: grey out the controls and drop any build tool.
  const locked = station.challenge?.outcome === "running";
  if (document.body.classList.contains("challenge-locked") !== locked) {
    document.body.classList.toggle("challenge-locked", locked);
    if (locked && tool) setTool(null);
  }
  renderInspector(station, moduleById(selectedId), inspectorActions);
}

/** The pointer on the map: pointing, clicking, panning and zooming. */
function bindPointer(app: Application, host: HTMLElement, origin: () => { x: number; y: number }): void {
  /** Points at a spot in the view (CSS pixels): the cell, and the edge if near one. */
  const pointTo = (x: number, y: number): void => {
    pointed = true;
    const o = origin();
    const cell = CELL * camera.zoom;
    hover = { x: Math.floor((x - o.x) / cell), y: Math.floor((y - o.y) / cell) };
    // Near an edge of the cell: that edge's port, if any (in unzoomed pixels).
    const lx = (x - o.x - hover.x * cell) / camera.zoom;
    const ly = (y - o.y - hover.y * cell) / camera.zoom;
    const edges = [
      { side: "west" as const, d: lx },
      { side: "east" as const, d: CELL - lx },
      { side: "north" as const, d: ly },
      { side: "south" as const, d: CELL - ly },
    ].sort((a, b) => a.d - b.d);
    // A port's edge counts only beside its middle, not in a module's corners, and
    // takes at least a few screen pixels however far out the view is zoomed (#225).
    const near = Math.min(CELL / 3, Math.max(EDGE_PX, EDGE_MIN_SCREEN_PX / camera.zoom));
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
      camera.zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, camera.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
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
        camera.drag(action.dx, action.dy);
      } else if (action.kind === "zoom") camera.zoomAt({ x: action.x, y: action.y }, camera.zoom * action.factor);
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
}

/** The buttons and menus that are always on the page. */
function bindButtons(): void {
  document.getElementById("rotate")?.addEventListener("click", () => {
    rotation = ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % 4] as Rotation;
    dirty = true;
  });
  removeButton.addEventListener("click", () => setTool(tool?.kind === "remove" ? null : { kind: "remove" }));
  document.getElementById("tool-chip-cancel")?.addEventListener("click", () => setTool(null));
  document.getElementById("undo")?.addEventListener("click", () => run({ type: "undo" }));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    button.addEventListener("click", () => time.setSpeed(Number(button.dataset.speed)));
  }
  document.getElementById("skip-next")?.addEventListener("click", () => time.skipToNext());

  document.getElementById("demo-title")?.addEventListener("click", () => void quitToTitle());
  const menuButton = document.getElementById("open-pause");
  menuButton?.addEventListener("click", openPause);
  // Pressed with the mouse it doesn't take the focus, or Space would press it again after Resume instead of pausing time.
  menuButton?.addEventListener("mousedown", (e) => e.preventDefault());
  document.getElementById("abandoned-new")?.addEventListener("click", () => menus.open("new game"));
  // A saved game chosen on any screen: Continue, or one from the list.
  document.getElementById("screens")?.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLElement>("[data-play]")?.dataset.play;
    if (id) playChosen(id);
  });
}

async function start(): Promise<void> {
  const host = document.getElementById("view");
  if (!host) throw new Error("#view element missing");

  const app = new Application();
  // The names on the station are drawn once, so their lettering is ready first (#373); if it won't come, the next font does.
  const lettering = Promise.all([500, 700].map((weight) => document.fonts.load(`${weight} 12px "Chakra Petch"`))).catch(() => []);
  const letteringOrLate = Promise.race([lettering, new Promise((done) => setTimeout(done, 1000))]);
  await app.init({
    resizeTo: host,
    background: palette.background,
    antialias: !leftOut("smooth edges"),
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
  });
  await letteringOrLate;
  host.appendChild(app.canvas);
  const ownSharpness = app.renderer.resolution;
  drawDots = (dots) => {
    // Not app.screen's size, which the sharpness before has rounded.
    const { clientWidth: width, clientHeight: height } = host;
    app.renderer.resize(width, height, dots === null ? ownSharpness : Math.sqrt(dots / (width * height)));
  };
  // Pixi draws the scene every frame by itself. The ticker below draws it only when it has changed (#317).
  app.ticker.remove(app.render, app);
  app.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;

  const origin = () => ({
    x: Math.round(app.screen.width / 2 + camera.x),
    y: Math.round(app.screen.height / 2 + camera.y),
  });

  makePicturesWith(app.renderer);
  const backdrop = createBackdropView(app.renderer, () => {
    dirty = true;
  });
  const map = createMapView(app, backdrop, origin);
  const portrait = createPortraitView(app.renderer, backdrop);
  app.stage.addChild(backdrop.layer, map.layer, portrait.layer);
  drawPartPictures(app.renderer);
  bindPointer(app, host, origin);
  const render = (): void => {
    map.render();
    renderPanels();
    panelsAt = performance.now();
    dirty = false;
    moved = false;
  };

  // Fixed-tick loop (ADR 0002): speed only changes how many ticks run per real second. The clock
  // runs them on its own thread (#263) and hands the station back; on the page, within the frame's budget.
  const frame = (ticker: { deltaMS: number; lastTime: number; elapsedMS: number }): void => {
    frameAt = ticker.lastTime + ticker.elapsedMS;
    if (stills.size > 0) drawStills(portrait);
    sound.frame(station, looking());
    portrait.layer.visible = menus.atTitle();
    map.layer.visible = !portrait.layer.visible;
    if (portrait.layer.visible) {
      // No time passes at the title, for the game just left either.
      syncSpeed();
      return showPortrait(app, portrait, ticker.deltaMS);
    }
    // The demo's end (#414): the chapter after it has begun, and waits for the full game, so nothing of it shows.
    if (demoOver(station) && !speedTest.running()) {
      if (menus.showing() !== "demo over") menus.open("demo over");
      return syncSpeed();
    }
    portrait.clear();
    // A game just opened is drawn, and the briefing it opens on, before its clock starts.
    if (lastShown === null) render();
    syncSpeed();
    sim.frame(ticker.deltaMS);
    // Pause while a Decision waits that the player hasn't put off; resume once none does.
    time.frame(station);
    syncSpeed();
    // Camera mode covers the game (#342): nothing under it needs drawing.
    if (cameraMode.isOpen()) return;
    // A spacecraft still waiting, and not put off, gets the docking pop-up once it's free.
    const nextDock = time.decisions.facing(waitingDecisions(station)).find((d) => d.kind === "dock");
    if (nextDock && !dockPopup.isOpen() && station.campaign && !popupPlaceTaken("dock")) {
      dockPopup.open(nextDock.id);
      dirty = true;
    }
    // Time moving updates the panels at most a few times a second above 1× (#187);
    // anything the player does updates them at once.
    if (dirty || (moved && performance.now() - panelsAt >= (time.speed() > 1 ? PANEL_INTERVAL_MS : 0))) render();
    else if (moved) map.render();
    else if (map.moving()) map.animate();
    map.paint();
  };
  const { gl } = app.renderer as Partial<WebGLRenderer>;
  // An error let out of here would stop Pixi's ticker, and the game with it, for good.
  app.ticker.add((ticker) => {
    try {
      speedTest.timed(gl, () => frame(ticker));
    } catch (error) {
      trouble.unexpected("A frame couldn't be drawn", error);
    }
  });
  // The graphics card's memory came back: what was on screen has gone.
  trouble.watchGraphics(app.canvas, () => {
    portrait.clear();
    dirty = true;
    if (!menus.atTitle()) sayTrouble("Your graphics card stopped for a moment. Your game was saved, and is paused.");
  });
  app.renderer.on("resize", () => {
    dirty = true;
  });
}

const chapterPanel = bindChapterPanel({
  pause: () => time.popupOpened("briefing"),
  resume: () => time.popupClosed("briefing"),
  turn: () => {
    toolbar.close();
    attitudePopup.open();
  },
  openContracts: () => {
    toolbar.open("contracts");
    dirty = true;
  },
});
// The guide takes as many lines as its step has to say.
tellBottom("--guide", chapterPanel.guide);
bindStatusRoom();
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
  const screenX = (gx: number) => box.left + box.width / 2 + camera.x + gx * CELL * camera.zoom;
  const span = [screenX(Math.min(...xs)), screenX(Math.max(...xs) + 1)] as const;
  /** From where to where it is on a side. */
  const onSide = (right: boolean): [number, number] => {
    win.classList.toggle("window-right", right);
    const r = win.getBoundingClientRect();
    return [r.left, r.right];
  };
  const sides = { left: onSide(false), right: onSide(true) };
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
  bringBack: (id) => time.decisions.bringBack({ kind: "dock", id }),
  putOff: (id) => time.decisions.putOff({ kind: "dock", id }),
  current: () => station,
  dock: (arrivalId, spot) => {
    const arrival = stationReadings(station).campaign?.arrivals.find((a) => a.id === arrivalId);
    if (!run({ type: "dock", arrivalId, position: spot.position, rotation: spot.rotation })) return false;
    dockPreview = null;
    say(`The ${arrival?.harvester ? "Harvester" : arrival ? MODULE_TYPES[arrival.module].name.toLowerCase() : "spacecraft"} is docking. It will take about ${orbitsLong(DOCKING_TICKS)}.`);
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
  bringBack: (id) => time.decisions.bringBack({ kind: "crew", id }),
  putOff: (id) => time.decisions.putOff({ kind: "crew", id }),
  current: () => station,
  chooseGoingHome: (decisionId, members) => run({ type: "choose-going-home", decisionId, members }),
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
  pause: () => time.popupOpened("attitude", isOn(PAUSE_FOR_DECISIONS)),
  resume: () => time.popupClosed("attitude"),
  choose: (attitude) => {
    const first = station.campaign?.attitude === undefined;
    if (!run({ type: "set-attitude", attitude })) return false;
    say(first ? `The station flies with its ${attitude} side forward. Shield the exposed faces there.` : `The station is turning its ${attitude} side forward: no launches or dockings for an orbit.`);
    return true;
  },
});
const rolesPopup = bindRolesPopup({
  waiting: () => shelterPopup.isOpen(),
  pause: () => time.popupOpened("roles", isOn(PAUSE_FOR_DECISIONS)),
  resume: () => time.popupClosed("roles"),
  choose: (scientists) => {
    if (!run({ type: "set-roles", scientists })) return false;
    say("Roles assigned. New crew bring theirs with them: choose them in the launch planner.");
    return true;
  },
});
const completeScreen = bindCampaignComplete({
  pause: () => time.popupOpened("complete", isOn(PAUSE_FOR_DECISIONS)),
  resume: () => time.popupClosed("complete"),
  carryOn: () => {
    if (!run({ type: "carry-on" })) return false;
    say("Free play: the station is yours. Contracts, wear and Fatigue carry on; there are no more milestones.");
    return true;
  },
});
const shelterPopup = bindShelterPopup({
  pause: () => time.popupOpened("shelter", isOn(PAUSE_FOR_DECISIONS)),
  resume: () => time.popupClosed("shelter"),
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
  openMoney: () => {
    showNewsTab();
    toolbar.open("money");
    dirty = true;
  },
  openContracts: () => toolbar.open("contracts"),
  decideComplication: (contractId, take) => void run({ type: "decide-complication", contractId, take }),
  putOffComplication: (id) => time.decisions.putOff({ kind: "complication", id }),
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
  // Service a worn piece in the hold before it's refitted (#230).
  const service = (e.target as Element).closest<HTMLButtonElement>("[data-service-held]")?.dataset.serviceHeld;
  if (service) {
    if (run({ type: "queue-held-service", equipment: service as EquipmentTypeId })) say(`Queued: crew will service the ${equipmentName(service as EquipmentTypeId)} in the hold.`);
    return;
  }
  const id = (e.target as Element).closest<HTMLButtonElement>("[data-install]")?.dataset.install;
  if (!id) return;
  setTool({ kind: "equip", equipment: id as EquipmentTypeId });
  if (tool) {
    toolbar.close();
    hint(EQUIPMENT_TYPES[id as EquipmentTypeId].mount === "external" ? "Point at the empty cell beside a free hardpoint." : "Click a module with a free slot: crew will install it there.");
  }
});

const achieve = keepAchievements();
const banners = createBanners({
  pause: (by) => time.popupOpened(by),
  resume: (by) => time.popupClosed(by),
  changed: () => (dirty = true),
  earlierPoints: pointsNow,
  goBack,
});
const sound = bindSound(
  (muted) => {
    settings();
    say(muted ? "Sound off. M turns it on again." : "Sound on.");
  },
  () => ({ at: menus.atTitle() ? "title" : cameraMode.isOpen() ? "camera" : "play", paused: time.speed() === 0 || menus.showing() !== null, crisis: inCrisis(station) }),
);
/** What the player hears the rooms of (#376): the cells on screen, and how close. Null while no time passes, or something covers the station. */
function looking(): Looking | null {
  if (menus.showing() !== null || cameraMode.isOpen() || time.speed() === 0 || station.abandoned) return null;
  const size = CELL * camera.zoom;
  const [x, y] = [view.clientWidth / 2 + camera.x, view.clientHeight / 2 + camera.y];
  return { left: -x / size, top: -y / size, right: (view.clientWidth - x) / size, bottom: (view.clientHeight - y) / size, close: Math.max(0, Math.min(1, (camera.zoom - 0.5) * 2)) };
}
const cameraMode = bindCameraMode({
  saved: () => sound.play("shutter"),
  current: () => station,
  earthDetail: () => earthDetail,
  opened: () => {
    time.popupOpened("camera");
    syncSpeed();
  },
  closed: () => {
    time.popupClosed("camera");
    dirty = true;
  },
  say,
});
const saveNow = keepSaving(
  () => station,
  () => gameId,
  sayTrouble,
);
const trouble = watchForTrouble({
  save: () => {
    if (gameId === null) return "";
    const kept = saveNow();
    return kept === "full" || kept === "blocked" ? saveWords(kept, station).trouble : "Your game has been saved.";
  },
  stop: () => {
    speedTest.stop();
    if (menus.atTitle()) return;
    time.endSkip(null);
    time.setSpeed(0);
    dirty = true;
  },
});
bindLog();
/** Draws by the player's settings. */
function drawAsSet(): void {
  look = settingNow(LOOK);
  showNames = isOn(NAMES);
  earthDetail = settingNow(EARTH_DETAIL);
  setAccessibility();
}
const settings = bindSettings(() => {
  drawAsSet();
  showScreen();
  sound.changed();
  if (!isOn(HINTS)) hideHint();
  dirty = true;
});
(document.getElementById("font-licence") as HTMLAnchorElement).href = fontLicence;
(document.getElementById("all-licences") as HTMLAnchorElement).href = allLicences;
bindWindow({ quit: () => void quitToDesktop(), settingsShown: settings });
const pauseScreens = bindPauseScreens({
  current: () => station,
  save: saveNow,
  earlierPoints: pointsNow,
  goBack,
  rename: (mission) => {
    station = withMission(station, mission);
    sim.adopt(station);
    dirty = true;
  },
  setDifficulty: (difficulty) => run({ type: "difficulty", difficulty }),
  restartTour: () => {
    tour.restart();
    menus.close();
  },
  quit: () => void quitToTitle(),
  say,
});
const newGame = bindNewGame({ launch, picture, open: (screen) => menus.open(screen) });
/** The zoom to go back to after a speed test. */
let zoomBefore = camera.zoom;
const speedTest = bindSpeedTest({
  begin: () => {
    zoomBefore = camera.zoom;
    [look, showNames, earthDetail, lessMotion] = ["illustrated", false, "high", false];
    document.body.classList.add("speed-testing");
    menus.close();
  },
  show: (next, { zoom, speed, dots }) => {
    drawDots(dots);
    camera.show(zoom);
    replaceStation(next, null);
    time.setSpeed(speed);
  },
  rest: () => time.setSpeed(0),
  tick: () => station.tick,
  reducedMotion,
  end: () => {
    drawAsSet();
    drawDots(null);
    camera.show(zoomBefore);
    replaceStation(createStation(), null);
    time.setSpeed(1);
    document.body.classList.remove("speed-testing");
  },
  reopen: () => {
    for (const screen of ["title", "settings", "speed test"] as const) menus.open(screen);
  },
});
const loadScreen = bindLoadScreen({
  play: (id, next) => play(next, id),
  picture,
  empty: () => menus.open("title"),
  say,
});
const menus = bindMenus({
  fill: {
    title: () => {
      const { offer, station: last } = readTitle();
      fillTitle(offer);
      pictured = last ?? (readyMade ??= readyMadeStation());
    },
    ...newGame,
    ...pauseScreens,
    settings,
    credits: () => undefined,
    "speed test": speedTest.fill,
    "load game": loadScreen.fill,
    "demo over": () => {
      saveNow();
      fillDemoOver(station, picture);
    },
  },
  // Time waits while one is open.
  changed: () => {
    if (menus.showing() === null) time.popupClosed("menu");
    else time.popupOpened("menu");
    dirty = true;
  },
});

buildPanel({
  pickModule: (id) => setTool(tool?.kind === "place" && tool.module === id ? null : { kind: "place", module: id }),
  pickEquipment: (id) => setTool(tool?.kind === "equip" && tool.equipment === id ? null : { kind: "equip", equipment: id }),
  toggleOverlay,
});

bindKeyboard({
  playing: () => menus.showing() === null && !speedTest.running(),
  undo: () => run({ type: "undo" }),
  togglePause: () => time.togglePause(),
  skipToNext: () => time.skipToNext(),
  rotate: () => (rotation = ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % 4] as Rotation),
  toggleOverlay,
  toggleRemove: () => setTool(tool?.kind === "remove" ? null : { kind: "remove" }),
  cancel: () => {
    // A briefing or a challenge's result is in front of any window, and has only the one button.
    const read = document.querySelector<HTMLButtonElement>("#briefing:not([hidden]) #briefing-close, #challenge-result:not([hidden]) #challenge-result-close");
    const does = escDoes([], { window: read !== null || toolbar.isOpen(), tool: tool !== null, selection: selectedId !== null, asked: asked() });
    if (does === "close window") {
      if (read) read.click();
      else toolbar.close();
    } else if (does === "put down") {
      setTool(null);
      selectedId = null;
    } else openPause();
  },
  selectModule: (step) => {
    const order = [...station.modules].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
    if (order.length === 0) return;
    setTool(null);
    const at = order.findIndex((m) => m.id === selectedId);
    selectedId = order[at < 0 ? (step > 0 ? 0 : order.length - 1) : (at + step + order.length) % order.length]!.id;
  },
  pickModule: (id) => setTool({ kind: "place", module: id }),
  pan: (dx, dy) => camera.pan(dx, dy),
  zoom: (step) => camera.zoomStep(step),
  fit: () => camera.fit(station.modules.flatMap((m) => footprintOf(m))),
  changed: () => (dirty = true),
});

const tour = createTour();

if (DEMO) document.title += " Demo";

time.setSpeed(1);
// Before the graphics start, which takes a moment: a choice made as soon as the title shows counts (#363).
bindButtons();
{
  const { message } = bringInFormerGames();
  menus.open("title");
  if (message) sayTrouble(message);
}
(document.getElementById("icon") as HTMLLinkElement).href = `data:image/svg+xml,${encodeURIComponent(iconSvg())}`;
start().catch(trouble.noGraphics);
