// Draws simulation state with PixiJS. Reads state only; never changes it.
import { Bounds, Container, Graphics, GraphicsContext, GraphicsPath, Text } from "pixi.js";
import {
  outward,
  type ApproachCell,
  connectionsOf,
  DOCKING_TICKS,
  hatchKey,
  EQUIPMENT_TYPES,
  footprintOf,
  hardpointsOf,
  isDamaged,
  isSpacecraft,
  MODULE_TYPES,
  portsOf,
  lengthOnHardpoint,
  type PieceCell,
  pieceProblem,
  spanPartner,
  type EquipmentType,
  type EquipmentTypeId,
  type ModuleWait,
  type ModuleTypeId, type PlacedModule,
  type PlacedModulePort,
  type PlacedPort,
  type Placement,
  type Side,
  type Station,
} from "../sim";
import { type Berth, berthOf, dockingProgress, flightFade, flightOut, NAME_AT, spacecraftLook, wayIn } from "./spacecraftLook";
import { drawCarrier, drawSpacecraft } from "./spacecraftView";
import type { ConnectionOverlay, Overlay } from "./overlays";
import type { Detail } from "./detail";
import { blinkOn, equipmentLook, type EquipmentState } from "./equipmentLook";
import { drawCrew, type CrewDrawing } from "./crewView";
import { crowdedModules, type CrewScene } from "./crewLook";
import { settledCrew, type CrewBody } from "./crewMotion";
import { mountId } from "./equipmentState";
import { bounds, CELL, edgeFrame, outwardRect, hullInset, MODULE_INSET, type Point } from "./geometry";
import { moduleLook } from "./moduleLook";
import { BADGES } from "./badges";
import { airlockMarkSpot, BADGE_SIZE, badgeSpot, roofBadge, toGrid } from "./interior";
import { drawHardware } from "./hardwareView";
import { drawIllustratedModule, nightTint, type Doorway } from "./moduleView";
import { picture } from "./pictures";
import { hardware, levelColour, palette } from "./palette";
import { damageLook, flicker, hullId, type DamageNow } from "./damageLook";
import { drawFireGlow, drawFlash, drawHaze, drawScorch, drawVent } from "./damageView";

export { CELL };

const PORT_LENGTH = 16;
const PORT_DEPTH = 5;
/** Radius of a docking port's ring, which stands just out from the edge. */
const DOCKING_RING = 6;
const MAJOR_EVERY = 4;
/** The panels' lettering (#373). The page loads it before the station is first drawn: letters drawn earlier would keep another font. */
const FONT = '"Chakra Petch", "Segoe UI", system-ui, sans-serif';

/** Grid lines across the screen, given where grid cell (0, 0)'s corner is on screen. */
export function drawGrid(width: number, height: number, originX: number, originY: number, zoom = 1): Graphics {
  const g = new Graphics();
  const cell = CELL * zoom;
  const firstX = Math.floor(-originX / cell);
  const firstY = Math.floor(-originY / cell);

  // One path per colour, each stroked once (#228): minor lines, then major on top.
  for (const major of [false, true]) {
    let lines = 0;
    for (let cx = firstX; cx * cell + originX <= width; cx++) {
      if (isMajor(cx) !== major) continue;
      const x = Math.round(cx * cell + originX) + 0.5;
      g.moveTo(x, 0).lineTo(x, height);
      lines++;
    }
    for (let cy = firstY; cy * cell + originY <= height; cy++) {
      if (isMajor(cy) !== major) continue;
      const y = Math.round(cy * cell + originY) + 0.5;
      g.moveTo(0, y).lineTo(width, y);
      lines++;
    }
    if (lines > 0) g.stroke({ width: 1, color: major ? palette.gridMajor : palette.gridMinor });
  }
  return g;
}

const isMajor = (index: number): boolean => ((index % MAJOR_EVERY) + MAJOR_EVERY) % MAJOR_EVERY === 0;

/** Each module's warning level, and whether it's Offline. */
export type ModuleStatus = Record<number, { level: "ok" | "yellow" | "red"; offline: boolean }>;

export interface StationDrawOptions {
  /** Module drawn as about to be removed. */
  removing?: number;
  selected?: number;
  /** A module pointed out from elsewhere (a contract's hold): ringed in the warning colour (#120). */
  pointedOut?: number;
  /** The external equipment about to be fitted: the hardpoints it could go on are highlighted. */
  fitting?: EquipmentTypeId;
  /** Mark ports and hardpoints in their colours in the Illustrated look (#334): while building, or choosing a docking port. Otherwise they're plain hatches and brackets. The schematic always marks them. */
  markPorts?: boolean;
  /** A network overlay: a tint and figure per module; modules off the network are drawn dimmed. */
  overlay?: Overlay;
  /** Timed waits on modules (docking, hook-up, unloading, handover): each fills its module from its docking side. */
  waits?: ModuleWait[];
  /** Whether labels and figures are drawn at all: not when zoomed right out. How visible they are is set with `fadeLabels`. */
  labels?: boolean;
  /** Every module's full name on show in the Illustrated look (#330), rather than only what's pointed at or selected. The schematic always has its codes. */
  names?: boolean;
  /** How much the Illustrated look draws, by zoom (#273). The schematic is the same at any zoom. */
  detail?: Detail;
  /** Warning level and offline state per module, drawn as a ring whatever the overlay. Only going Offline or coming back needs a redraw: a warning's ring is set with `showWarnings`. */
  status?: ModuleStatus;
  /** Air pressure below nominal (#155), per module: its share of nominal and its level, drawn as a thin gauge. */
  pressure?: Record<number, { share: number; level: "ok" | "yellow" | "red" }>;
  /** The direction of travel (#157): a faint arrow beyond the station on that side. Campaign only. */
  travel?: "north" | "east" | "south" | "west";
  /** The Illustrated look (#268): modules drawn as hardware, with label plates. An overlay always shows the schematic. */
  look?: "illustrated" | "schematic";
  /** A picture to look at, not to play by (#356): the Illustrated look without its badges, or how many are inside. */
  portrait?: boolean;
}

/** Whether a drawing with these options shows modules as hardware: the Illustrated look, with no overlay on. */
export const drawsIllustrated = (options: StationDrawOptions): boolean => options.look === "illustrated" && !options.overlay;

/** What moves every frame on a drawn station (#186): set without drawing it again. */
export interface Animation {
  /** 0 to 1: modules in red pulse with it (#155), while any is red. */
  redPulse?: number;
  /** 0 to 1 while a spacecraft waits in orbit: free docking ports pulse. */
  pulse?: number;
  /**
   * The Illustrated look's equipment (#269): each piece's state by mountId,
   * the tick (lab racks blink by it), and whether motion is reduced (they're
   * steadily lit instead). `night` is how much of the view is in Eclipse, 0 to
   * 1: hulls dim and rooms light up (#270). `moment` is the tick with the part
   * of the next one gone by, so what flies in to dock moves smoothly (#271).
   * `damage` is the smoke, venting air and strike to show (#272), and `clock`
   * what flames and mist move by: tenths of a second, stopped while paused.
   */
  equipment?: { states: Record<string, EquipmentState>; tick: number; moment: number; steady: boolean; night: number; damage: DamageNow; clock: number };
}

export interface StationDrawing {
  layer: Container;
  /** Whether something moves every frame while the clock runs: flying in to dock (#271), burning or venting (#272). */
  moving: boolean;
  animate(animation: Animation): void;
  /** Rings modules by their warning level now, without a redraw (#273). */
  showWarnings(status: ModuleStatus): void;
  /** Sets how visible labels and figures are, 0 to 1: they fade as the view zooms out, without a redraw (#273). */
  fadeLabels(alpha: number): void;
  /** Shows the crew as they are now (#384), but for those off the screen: how many are on it. Nothing in the schematic, or far out. */
  showCrew(bodies: readonly CrewBody[]): number;
  /** Leaves out what's wholly off the screen, which shows this much of grid space (#307): it cost as much to draw as the rest. Gives how many pieces that is. */
  showWithin(screen: { left: number; top: number; right: number; bottom: number }): number;
}

/**
 * Everything a station drawing shows, as text (#186): when it's the same, the
 * drawing already made still stands. Readings are rounded as finely as they're
 * drawn.
 */
export function stationDrawKey(station: Station, options: StationDrawOptions = {}): string {
  const round = (v: number) => Math.round(v * 100);
  const detail = drawsIllustrated(options) ? (options.detail ?? "near") : null;
  // Far out nothing inside a module shows, nor its crew (#273): changes there draw nothing again.
  const far = detail === "far";
  return JSON.stringify([
    station.modules.map((m) => [m.id, m.type, m.position.x, m.position.y, m.rotation, m.formerPorts, far ? null : m.slots, m.hardpoints, m.shortened, m.attachment?.stage ?? null]),
    station.closedHatches,
    far ? station.damaged.filter((k) => !k.includes("s")) : station.damaged,
    station.burntOut,
    station.fires.map((f) => [f.moduleId, f.size]),
    options.removing ?? null,
    options.selected ?? null,
    options.pointedOut ?? null,
    options.fitting ?? null,
    drawsIllustrated(options) && options.markPorts === true,
    options.travel ?? null,
    detail,
    // How many are in each module with no room to show them all (#270). The crew themselves are set on the drawing already made (#384).
    detail && !far ? crowdedModules(station) : null,
    // Its spacecraft (#271): their kinds, the patch they carry, and which are about to leave.
    drawsIllustrated(options) ? station.modules.map((m) => spacecraftLook(station, m) ?? null) : null,
    // Its damage and wear (#272).
    drawsIllustrated(options) ? damageLook(station) : null,
    options.labels !== false,
    drawsIllustrated(options) && options.names === true,
    // Only which modules are Offline: a warning's readings move every tick (#228), and its ring is set on the drawing already made (#273).
    Object.entries(options.status ?? {}).flatMap(([id, st]) => (st.offline ? [id] : [])),
    Object.entries(options.pressure ?? {}).map(([id, p]) => [id, round(p.share), p.level]),
    (options.waits ?? []).map((w) => [w.moduleId, w.kind, Math.floor(w.progress * 100)]),
    options.overlay ? [options.overlay.modules, options.overlay.connections.map((c) => [c.port, round(c.load), c.bottleneck, c.label ?? null])] : null,
  ]);
}

/** Everything one drawing of the station is made of: its layers, and what's set on them later without drawing again. */
interface Scene {
  station: Station;
  options: StationDrawOptions;
  illustrated: boolean;
  detail: Detail;
  far: boolean;
  layer: Container;
  /** Spacecraft lie over the station's edges, so they're drawn after its modules (#271). */
  spacecraft: Container;
  /** What's flying in to dock passes over the station. */
  flying: Container;
  /** What goes over everything else, once the rest is drawn. */
  last: (() => void)[];
  /** Each joined port, and what its connection is. */
  joints: Map<string, Joint>;
  /** Ports that what's flying in is coming to: not joined yet. */
  awaited: Set<string>;
  rings: { id: number; g: Graphics; box: Box; pad: number; shown: number | undefined }[];
  redRings: Graphics[];
  pulses: { port: PlacedModulePort; g: Graphics }[];
  labels: Container[];
  flights: ((moment: number, still: boolean) => void)[];
  blinkers: ((on: boolean) => void)[];
  /** What dims in Eclipse (#270). */
  nights: ((n: number) => void)[];
  /** Hardware that shows its state (#269): set each frame from the readings, not drawn again. */
  live: { id: string; show(state: EquipmentState | undefined, blink: boolean): void }[];
  /** Crew as figures (#270, #384): inside, over every room and under each module's label and warnings, which must stay readable; and out on spacewalks. */
  crew: { inside: CrewDrawing; outside: CrewDrawing } | undefined;
  crowded: CrewScene["crowded"];
  /** What goes over the crew inside: smoke, flames, badges and labels. */
  over: Container;
  /** What's on the screen now, in grid space. */
  screen?: { left: number; top: number; right: number; bottom: number };
  /** Damage and wear (#272): what's drawn once, and what follows the readings and the clock. */
  look: ReturnType<typeof damageLook> | undefined;
  hazes: { id: number; g: Graphics }[];
  flames: { id: number; g: Graphics; glow?: Graphics }[];
  vents: { id: number; drawing: ReturnType<typeof drawVent> }[];
  flash: Graphics;
  /** How much room each piece takes, measured when it's first needed. */
  extents?: { piece: Container; box: Bounds }[];
}

/** One module as it's being drawn: the parts that go on after its hull need these. */
interface Hull {
  module: PlacedModule;
  status: ModuleStatus[number] | undefined;
  box: Box;
  /** Where its body and its warnings go: under the spacecraft, or among them. */
  on: Container;
  /** Where what moves with it goes: its own container while it flies in. */
  craftOn: Container;
  /** Drawn as hardware (#268), or as a spacecraft (#271): neither in the schematic. */
  drawing: ReturnType<typeof drawIllustratedModule> | undefined;
  ship: ReturnType<typeof drawSpacecraft> | undefined;
  craft: ReturnType<typeof spacecraftLook>;
  berth: Berth | undefined;
  docking: Extract<NonNullable<PlacedModule["attachment"]>, { stage: "docking" }> | undefined;
  flies: Container | undefined;
  wait: ModuleWait | undefined;
  /** The side it's joined on, while it waits or flies in. */
  from: Side | undefined;
  dims(night: (n: number) => void): void;
}

/** The station in grid space: (0, 0) is the corner of grid cell (0, 0). */
export function drawStation(station: Station, options: StationDrawOptions = {}): StationDrawing {
  const scene = newScene(station, options);
  if (options.travel) scene.layer.addChild(drawTravelArrow(station, options.travel));
  for (const module of station.modules) {
    const hull = drawHull(scene, module);
    drawPorts(scene, hull);
    drawHardpoints(scene, hull);
    if (!hull.drawing && !hull.ship) scene.layer.addChild(drawSlots(station, module));
    drawBurning(scene, hull);
    drawName(scene, hull);
    drawFlyingIn(scene, hull);
  }
  drawOver(scene);
  showWarnings(scene, options.status ?? {});
  // A picture to look at has everyone where they belong, holding still.
  if (options.portrait) showCrew(scene, settledCrew(station));
  return {
    layer: scene.layer,
    showCrew: (bodies) => showCrew(scene, bodies),
    showWithin: (screen) => showWithin(scene, screen),
    showWarnings: (status) => showWarnings(scene, status),
    moving: scene.flights.length > 0 || scene.flames.length > 0 || scene.vents.length > 0,
    fadeLabels: (alpha) => scene.labels.forEach((l) => (l.alpha = alpha)),
    animate: (animation) => animateScene(scene, animation),
  };
}

/** An empty scene, with what every module's drawing reads worked out once. */
function newScene(station: Station, options: StationDrawOptions): Scene {
  const illustrated = drawsIllustrated(options);
  const detail: Detail = options.detail ?? "near";
  const far = illustrated && detail === "far";
  const look = illustrated ? damageLook(station) : undefined;
  return {
    station,
    options,
    illustrated,
    detail,
    far,
    layer: new Container(),
    spacecraft: new Container(),
    flying: new Container(),
    last: [],
    ...jointsOf(station, illustrated),
    rings: [],
    redRings: [],
    pulses: [],
    labels: [],
    flights: [],
    blinkers: [],
    nights: [],
    live: [],
    crew: illustrated && !far ? { inside: drawCrew(), outside: drawCrew() } : undefined,
    crowded: illustrated && !far ? crowdedModules(station) : [],
    over: new Container(),
    look,
    hazes: [],
    flames: [],
    vents: (look?.vents ?? []).map((v) => ({ id: v.moduleId, drawing: drawVent(v) })),
    flash: new Graphics(),
  };
}

/**
 * Each joined port, and what its connection is: a hatch between two pressurised
 * modules (crew and air pass), or a truss joint (power, heat and data only).
 */
function jointsOf(station: Station, illustrated: boolean): { joints: Map<string, Joint>; awaited: Set<string> } {
  const pressurised = new Map(station.modules.map((m) => [m.id, MODULE_TYPES[m.type].pressurised]));
  const joints = new Map<string, Joint>();
  const closed = new Set(station.closedHatches);
  // What is still flying in to dock isn't joined yet (#271): the hatches it's coming to are shut.
  const arriving = new Set(illustrated ? station.modules.filter((m) => m.attachment?.stage === "docking").map((m) => m.id) : []);
  const awaited = new Set<string>();
  for (const c of connectionsOf(station)) {
    if (arriving.has(c.a.moduleId) || arriving.has(c.b.moduleId)) {
      for (const end of [c.a, c.b]) awaited.add(portKey(end.port));
      continue;
    }
    const joint: Joint = pressurised.get(c.a.moduleId) && pressurised.get(c.b.moduleId) ? (closed.has(hatchKey(c)) ? "closed-hatch" : "hatch") : "truss";
    joints.set(portKey(c.a.port), joint);
    joints.set(portKey(c.b.port), joint);
  }
  return { joints, awaited };
}

/** A module's body, its crew and what rings it. */
function drawHull(scene: Scene, module: PlacedModule): Hull {
  const { station, options, illustrated, detail, far, layer, spacecraft, joints, look, rings, live, nights, blinkers } = scene;
  let tint: number | undefined;
  if (options.removing === module.id) tint = palette.invalid;
  else if (options.overlay) tint = options.overlay.modules[module.id]?.tint;

  // As hardware in the Illustrated look (#268), its rooms open to view (#270); a module about to be removed keeps its warning tint.
  const status = options.status?.[module.id];
  const craft = illustrated && tint === undefined ? spacecraftLook(station, module) : undefined;
  const berth = craft && berthOf(module);
  const box: Box = berth ?? bounds(module);
  const on = berth ? spacecraft : layer;
  const drawing =
    illustrated && tint === undefined && !craft
      ? drawIllustratedModule(module, moduleLook(module.type), {
          detail,
          doorways: portsOf(module).map((p) => DOORWAY[joints.get(portKey(p)) ?? "none"]),
          slots: module.slots,
          damagedSlot: (i) => isDamaged(station, module.id, i, "slot"),
          offline: status?.offline === true,
          burnt: look?.burnt.includes(module.id) ?? false,
          grime: look?.grime[hullId(module.id)] ?? 0,
          slotGrime: (i) => look?.grime[mountId(module.id, "slot", i)] ?? 0,
        })
      : undefined;
  // An Offline module's hull is as dim as in Eclipse, whatever the light (#272).
  const dims = (night: (n: number) => void) => void nights.push(status?.offline ? (n) => night(Math.max(n, OFFLINE_DIM)) : night);
  if (drawing) {
    dims(drawing.night);
    for (const [i, show] of drawing.lamps) live.push({ id: mountId(module.id, "slot", i), show });
  }
  const ship = craft && berth && drawSpacecraft(craft, berth);
  if (ship) {
    dims(ship.night);
    const flying = module.attachment !== undefined;
    if (craft.leaving || flying) blinkers.push((blink) => ship.lights(flying || blink));
  }
  // What flies in to dock (#271): it moves on its own, over its berth. The robotic arm carries what it re-berths.
  const docking = module.attachment?.stage === "docking" ? module.attachment : undefined;
  const flies = docking && docking.ticks === undefined && (drawing || ship) ? new Container() : undefined;
  const craftOn = flies ?? on;
  const body = ship?.g ?? drawing?.g ?? drawModuleBody(module, tint, options.overlay !== undefined && tint !== undefined && tint !== palette.invalid);
  if ((options.overlay && !options.overlay.modules[module.id]) || (status?.offline && !drawing && !ship)) body.alpha = 0.35;
  if (module.attachment && !flies) body.alpha = module.attachment.stage === "docking" ? 0.3 : 0.6;
  // Its rings stand just off the hull as drawn.
  const grow = drawing ? MODULE_INSET - hullInset(module.type) : 0;
  // Under the module, so its place is kept whether it has a warning now or not.
  const ring = new Graphics();
  ring.visible = false;
  rings.push({ id: module.id, g: ring, box, pad: 3 + grow, shown: undefined });
  on.addChild(ring);
  craftOn.addChild(body);
  const pressure = options.pressure?.[module.id];
  if (pressure) on.addChild(drawPressureGauge(box, pressure.share, levelColour(pressure.level, palette.portJoined)));
  const wait = options.waits?.find((w) => w.moduleId === module.id);
  const from = wait || flies ? sideJoined(station, module) : undefined;
  // The place it's coming to, filling as it comes.
  if (flies) on.addChild(drawBerth(box));
  if (wait) on.addChild(drawFill(box, wait.progress, from ?? "west"));
  if (options.selected === module.id) on.addChild(drawStatusRing(box, palette.selected, far, 7 + grow));
  if (options.pointedOut === module.id) on.addChild(drawStatusRing(box, palette.warning, far, 11 + grow));
  return { module, status, box, on, craftOn, drawing, ship, craft, berth, docking, flies, wait, from, dims };
}

/** Its ports, by what they're joined to, and its airlock's mark. */
function drawPorts(scene: Scene, hull: Hull): void {
  const { options, illustrated, joints, awaited, pulses, layer, far } = scene;
  const { module, drawing, craftOn } = hull;
  for (const port of portsOf(module)) {
    const joint = joints.get(portKey(port));
    // As hardware, a joined port is part of the module: a doorway or a collar. Its rings, bars and shut hatches still show.
    if (drawing && port.kind !== "docking" && (joint === "hatch" || joint === "truss")) continue;
    // Until they're needed its ports are plain hatches (#334), part of its hull. A closed hatch always shows.
    if (!illustrated || options.markPorts) craftOn.addChild(drawPort(port, port.kind === "docking" ? palette.dockingPort : joint ? palette.portJoined : palette.portFree, joint));
    else if (joint === "closed-hatch") craftOn.addChild(drawShutHatch(port));
    if (port.kind === "docking" && !joint && !awaited.has(portKey(port))) {
      const g = new Graphics();
      g.visible = false;
      pulses.push({ port, g });
      layer.addChild(g);
    }
  }
  if (MODULE_TYPES[module.type].airlock && !far) craftOn.addChild(drawAirlockMark(module, drawing !== undefined));
}

/** What's mounted on its hardpoints, and the empty ones. */
function drawHardpoints(scene: Scene, hull: Hull): void {
  const { station, options, illustrated, far, look, live, layer } = scene;
  const { module, drawing, craftOn, dims } = hull;
  for (const hardpoint of hardpointsOf(station, module)) {
    if (hardpoint.equipment) {
      let piece: Graphics;
      if (illustrated) {
        const type: EquipmentType = EQUIPMENT_TYPES[hardpoint.equipment];
        const other = type.spans === 2 ? spanPartner(module, hardpoint.index) : undefined;
        const hw = drawHardware(hardpoint, hardpoint.equipment, far, other === undefined ? undefined : hardpointsOf(station, module)[other], look?.grime[mountId(module.id, "hardpoint", hardpoint.index)], lengthOnHardpoint(module, hardpoint.index, hardpoint.equipment));
        piece = hw.g;
        dims(hw.night);
        live.push({ id: mountId(module.id, "hardpoint", hardpoint.index), show: hw.show });
      } else piece = drawExternal(hardpoint, hardpoint.equipment, lengthOnHardpoint(module, hardpoint.index, hardpoint.equipment));
      craftOn.addChild(piece);
      // Damaged by debris (#158): dimmed, with a red cross until repaired.
      if (isDamaged(station, module.id, hardpoint.index)) {
        piece.alpha = 0.45;
        layer.addChild(drawDamage(hardpoint));
      }
    }
    // The second hardpoint of a piece across two holds that piece's other half: not blocked, taken.
    else if (drawing && module.hardpoints.some((e, i) => e !== null && (EQUIPMENT_TYPES[e] as EquipmentType).spans === 2 && spanPartner(module, i) === hardpoint.index)) continue;
    else if (far && !options.fitting) continue;
    else if (drawing && !options.markPorts && !options.fitting) craftOn.addChild(drawBracket(hardpoint));
    else if (hardpoint.blocked || hardpoint.taken || (options.fitting && pieceProblem(station, module, hardpoint.index, options.fitting, true))) craftOn.addChild(drawBlocked(hardpoint));
    else craftOn.addChild(drawEmptyHardpoint(hardpoint, options.fitting !== undefined));
  }
}

/** A fire (#165): flames on the module, bigger when large, and its smoke. */
function drawBurning(scene: Scene, hull: Hull): void {
  const { station, illustrated, hazes, flames } = scene;
  const { module, drawing } = hull;
  const on = overOf(scene, hull);
  const fire = station.fires.find((f) => f.moduleId === module.id);
  if (drawing && MODULE_TYPES[module.type].pressurised) {
    // Its smoke hangs over the room and everyone in it; the flames show through (#272).
    const haze = drawHaze(module);
    hazes.push({ id: module.id, g: haze });
    on.addChild(haze);
  }
  if (fire) {
    const g = drawFire(module, fire.size);
    const glow = drawing ? drawFireGlow(module, fire.size) : undefined;
    if (glow) on.addChild(glow);
    on.addChild(g);
    if (illustrated) flames.push({ id: module.id, g, ...(glow ? { glow } : {}) });
  }
}

/** Its badge or its code, its figure, and how many are inside when there's no room for them all. */
function drawName(scene: Scene, hull: Hull): void {
  const { station, options, illustrated, crowded, layer, labels, last } = scene;
  const on = overOf(scene, hull);
  const { module, status, box, craftOn, craft, berth, flies, wait } = hull;
  const joining =
    (wait && { figure: `${WAIT_LABEL[wait.kind]} ${Math.floor(wait.progress * 100)}%`, figureColour: palette.label }) ||
    (module.attachment && { figure: module.attachment.stage === "docking" ? "DOCKING" : "HOOK-UP", figureColour: palette.label });
  // The Illustrated look has a badge instead of a code (#330). It goes with what's flying in.
  if (illustrated && !options.portrait) {
    const spot = badgeSpot(module);
    const roof = roofBadge(module);
    const at = craft && berth ? along(berth, NAME_AT[craft.kind]) : scene.far ? roof : { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 };
    const badge = drawBadge(module.type);
    // Bigger on a roof from far out, where there's nothing for it to cover (#339).
    if (scene.far) badge.scale.set((craft ? 24 : roof.size) / BADGE_SIZE);
    badge.position.set(at.x, at.y);
    if (flies) craftOn.addChild(badge);
    else on.addChild(badge);
  }
  // Zoomed right out, no labels: none made, rather than made and dropped (#228).
  if (options.labels !== false) {
    const figure = moduleFigure(station, module, status, joining || undefined, options.overlay?.modules[module.id]);
    const label = !illustrated || figure ? drawLabel(module, figure, illustrated, craft && berth) : undefined;
    if (label) {
      label.label = "Name";
      labels.push(label);
      // What's flying in passes under its berth's label.
      if (flies) last.push(() => layer.addChild(label));
      else on.addChild(label);
    }
    if (illustrated && options.names) {
      const name = drawFullName(module.type, box);
      labels.push(name);
      last.push(() => layer.addChild(name));
    }
  }
  const people = crowded.find((c) => c.moduleId === module.id)?.people;
  if (people !== undefined && !options.portrait) last.push(() => craftOn.addChild(drawCrowd(people, craft && berth ? countSpot(berth, NAME_AT[craft.kind]) : undefined, box)));
}

/** What flies in to dock (#271), and how it moves. */
function drawFlyingIn(scene: Scene, hull: Hull): void {
  const { nights, flying, flights } = scene;
  const { box, berth, docking, flies, from } = hull;
  if (!flies || !docking) return;
  const out = berth?.out ?? wayIn(from ?? "west");
  // A module comes on a carrier, which pushes it from behind and goes once it's docked.
  if (!berth) {
    const far = { x: box.left + box.width / 2 + (out[0] * box.width) / 2, y: box.top + box.height / 2 + (out[1] * box.height) / 2 };
    const bus = drawCarrier(far, out);
    nights.push((n) => void (bus.tint = nightTint(n)));
    flies.addChildAt(bus, 0);
  }
  flying.addChild(flies);
  flights.push((moment, still) => {
    const progress = dockingProgress(docking, DOCKING_TICKS, moment);
    // With motion reduced it appears at its berth, more solid as it docks.
    const off = still ? 0 : flightOut(progress);
    flies.position.set(out[0] * off, out[1] * off);
    flies.alpha = still ? 0.3 + 0.7 * progress : flightFade(progress);
  });
}

/** What lies over every module: spacecraft, what's flying in, damage, crew outside and an overlay's connections. */
function drawOver(scene: Scene): void {
  const { options, layer, spacecraft, flying, last, look, vents, crew, flash, over } = scene;
  layer.addChild(spacecraft);
  // The crew inside, over every room, so that a doorway hides nobody going through it (#386).
  if (crew) layer.addChild(crew.inside.g);
  layer.addChild(over);
  // Whatever is flying in passes over the station.
  layer.addChild(flying);
  for (const draw of last) draw();
  // Scorch marks and venting holes, on the hull's edge and out from it.
  for (const at of look?.scorches ?? []) layer.addChild(drawScorch(at, 9));
  for (const v of vents) layer.addChild(v.drawing.g);
  // Crew out on spacewalks, over the hull and what's mounted on it.
  if (crew) layer.addChild(crew.outside.g);
  for (const connection of options.overlay?.connections ?? []) layer.addChild(drawConnection(connection));
  layer.addChild(flash);
}

/** Where what's drawn over a room and its crew goes: with its spacecraft, which nobody is seen inside, or over everyone. */
const overOf = (scene: Scene, { berth, on }: Hull): Container => (berth ? on : scene.over);

/** Shows the crew as they are now, and says how many are on the screen. */
function showCrew({ crew, screen }: Scene, bodies: readonly CrewBody[]): number {
  if (!crew) return 0;
  return crew.inside.show(bodies.filter((b) => !b.outside), screen) + crew.outside.show(bodies.filter((b) => b.outside), screen);
}

/** Rings each module by its warning level now, drawing only the rings that change (#273). */
function showWarnings(scene: Scene, status: ModuleStatus): void {
  scene.redRings = [];
  for (const ring of scene.rings) {
    const st = status[ring.id];
    const colour = !st ? undefined : st.offline ? palette.offline : st.level === "ok" ? undefined : levelColour(st.level, palette.warning);
    // A module in red pulses while it counts down to offline (#155).
    if (colour === palette.danger) scene.redRings.push(ring.g);
    else ring.g.alpha = 1;
    if (colour === ring.shown) continue;
    ring.shown = colour;
    ring.g.visible = colour !== undefined;
    ring.g.clear();
    if (colour !== undefined) drawStatusRing(ring.box, colour, scene.far, ring.pad, ring.g);
  }
}

/** Leaves out what's wholly off the screen (#307), and says how many pieces that is. */
function showWithin(scene: Scene, screen: { left: number; top: number; right: number; bottom: number }): number {
  const { left, top, right, bottom } = (scene.screen = screen);
  // Measured once: nothing here moves but what flies in, and what has no size yet is drawn as it happens (pulses, a strike).
  const apart = [scene.flying, scene.over, scene.crew?.inside.g, scene.crew?.outside.g];
  scene.extents ??= [...scene.layer.children, ...scene.over.children].flatMap((piece) => {
    if (apart.includes(piece)) return [];
    piece.updateLocalTransform();
    const box = new Bounds();
    box.addBounds(piece.getLocalBounds(), piece.localTransform);
    return box.isPositive ? [{ piece, box }] : [];
  });
  let away = 0;
  for (const { piece, box } of scene.extents) {
    piece.culled = box.maxX < left - SPILL || box.minX > right + SPILL || box.maxY < top - SPILL || box.minY > bottom + SPILL;
    if (piece.culled) away++;
  }
  return away;
}

/** Sets what moves every frame, on what's already drawn. */
function animateScene(scene: Scene, { redPulse, pulse, equipment }: Animation): void {
  const { nights, live, blinkers, flights, hazes, flames, vents, flash, redRings, pulses } = scene;
  if (equipment) {
    for (const n of nights) n(equipment.night);
    const blink = equipment.steady || blinkOn(equipment.tick);
    for (const { id, show } of live) show(equipment.states[id], blink);
    for (const lights of blinkers) lights(blink);
    for (const fly of flights) fly(equipment.moment, equipment.steady);
    const { haze, venting, strike } = equipment.damage;
    for (const { id, g } of hazes) {
      g.visible = (haze[id] ?? 0) > 0;
      g.alpha = haze[id] ?? 0;
    }
    for (const { id, g, glow } of flames) {
      const height = flicker(equipment.clock, id, equipment.steady);
      g.scale.y = height;
      if (glow) glow.alpha = height * 0.85;
    }
    for (const v of vents) v.drawing.show(equipment.clock, equipment.steady, venting[v.id] ?? 0);
    flash.clear();
    if (strike) drawFlash(flash, strike, equipment.moment, equipment.steady);
  }
  for (const ring of redRings) ring.alpha = redPulse === undefined ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(redPulse * Math.PI));
  for (const { port, g } of pulses) {
    g.visible = pulse !== undefined;
    if (pulse !== undefined) drawPulse(g.clear(), port, pulse);
  }
}

/** How far flames and venting mist reach past where they were measured, at most. */
const SPILL = CELL;

/** How far into the dark of Eclipse an Offline module's hull is dimmed. */
const OFFLINE_DIM = 0.7;

/** The space something covers, in grid space. */
type Box = Pick<Berth, "left" | "top" | "width" | "height">;

/** A point along a spacecraft from its docking end. */
const along = (berth: Berth, d: number): Point => ({ x: berth.at.x + berth.out[0] * d, y: berth.at.y + berth.out[1] * d });

/** Where a spacecraft's count of people goes: under its name, or past it when it stands upright. */
const countSpot = (berth: Berth, nameAt: number): Point => {
  const upright = berth.out[0] === 0;
  const { x, y } = along(berth, upright ? nameAt + 12 : nameAt);
  return upright ? { x, y } : { x, y: y + 13 };
};

/** The outline of the place something is flying in to (#271). */
const drawBerth = ({ left, top, width, height }: Box): Graphics =>
  new Graphics().roundRect(left, top, width, height, 4).fill({ color: palette.background, alpha: 0.35 }).stroke({ width: 1, color: palette.progressFill, alpha: 0.9 });

/** A ring just outside a module: yellow or red for warnings, grey when offline, white (further out) when selected. Thicker from far out, so it's as plain at every zoom (#338). */
function drawStatusRing({ left, top, width, height }: Box, colour: number, far: boolean, pad = 3, g = new Graphics()): Graphics {
  return g
    .roundRect(left - pad, top - pad, width + pad * 2, height + pad * 2, 8)
    .stroke({ width: far ? 6 : 2, color: colour, alpha: far ? 1 : 0.9 });
}

/** A translucent preview of a module that is about to be placed. */
export function drawGhost(placement: Placement, valid: boolean): Container {
  const colour = valid ? palette.valid : palette.invalid;
  const layer = new Container();
  layer.alpha = 0.75;
  layer.addChild(drawModuleBody(placement, colour, false));
  for (const port of portsOf(placement)) layer.addChild(drawPort(port, colour));
  return layer;
}

/** The Centrifuge's spin envelope (#255, R31), shown while placing: cells where nothing but the ring may go. */
export function drawSpinEnvelope(cells: readonly { x: number; y: number }[]): Graphics {
  const g = new Graphics();
  for (const c of cells) g.rect(c.x * CELL + 4, c.y * CELL + 4, CELL - 8, CELL - 8);
  return g.fill({ color: palette.invalid, alpha: 0.08 }).stroke({ width: 1, color: palette.invalid, alpha: 0.35 });
}

/** The approaches docking ports need clear (#298): pink, with chevrons pointing in to the port; red and crossed out where something is in the way. */
export function drawApproaches(cells: readonly ApproachCell[]): Graphics {
  const g = new Graphics();
  for (const { x, y, side, obstructed, taken } of cells) {
    const colour = obstructed ? palette.invalid : palette.dockingPort;
    const [left, top] = [x * CELL + 4, y * CELL + 4];
    const size = CELL - 8;
    g.rect(left, top, size, size)
      .fill({ color: colour, alpha: obstructed ? 0.28 : 0.1 })
      .stroke({ width: obstructed ? 2 : 1, color: colour, alpha: obstructed ? 0.95 : 0.6 });
    if (obstructed) {
      g.moveTo(left + 8, top + 8).lineTo(left + size - 8, top + size - 8).moveTo(left + size - 8, top + 8).lineTo(left + 8, top + size - 8);
      g.stroke({ width: 2.5, color: colour });
      continue;
    }
    // The spacecraft docked there says it already.
    if (taken) continue;
    const { out, along } = edgeFrame({ x, y, side });
    const [cx, cy] = [(x + 0.5) * CELL, (y + 0.5) * CELL];
    const at = (o: number, a: number) => [cx + out[0] * o + along[0] * a, cy + out[1] * o + along[1] * a] as const;
    g.moveTo(...at(4, -7)).lineTo(...at(-4, 0)).lineTo(...at(4, 7));
    g.stroke({ width: 1.5, color: colour, alpha: 0.7, join: "round" });
  }
  return g;
}

/**
 * A preview of external equipment about to go on a hardpoint. For a piece longer than a cell (#352) the cells it needs
 * show too: green where they're clear, red and crossed out where something is in the way.
 */
export function drawEquipmentGhost(hardpoint: PlacedPort, equipment: EquipmentTypeId, cells: readonly PieceCell[] = []): Container {
  const layer = new Container();
  const piece = drawExternal(hardpoint, equipment);
  piece.alpha = 0.6;
  layer.addChild(piece);
  if (cells.length > 1) {
    const g = new Graphics();
    for (const { x, y, inTheWay } of cells) {
      const colour = inTheWay ? palette.invalid : palette.valid;
      const [left, top, size] = [x * CELL + 3, y * CELL + 3, CELL - 6];
      g.rect(left, top, size, size).fill({ color: colour, alpha: inTheWay ? 0.28 : 0.1 }).stroke({ width: 2, color: colour, alpha: 0.95 });
      if (inTheWay) g.moveTo(left + 8, top + 8).lineTo(left + size - 8, top + size - 8).moveTo(left + size - 8, top + 8).lineTo(left + 8, top + size - 8).stroke({ width: 2.5, color: colour });
    }
    layer.addChild(g);
  }
  return layer;
}

/** An outline around a module, for previews of internal equipment. */
export function drawModuleOutline(placement: Placement, colour: number): Graphics {
  const { left, top, width, height } = bounds(placement);
  return new Graphics().roundRect(left - 3, top - 3, width + 6, height + 6, 8).stroke({ width: 2, color: colour });
}

function drawModuleBody(placement: Placement, tint: number | undefined, outlineOnly: boolean): Graphics {
  const { left, top, width, height } = bounds(placement);
  const type = MODULE_TYPES[placement.type];
  const g = new Graphics();
  const stroke = tint ?? palette.moduleOutline;

  if (isSpacecraft(placement.type)) {
    // A crew spacecraft: a cone, broad at its docking port and tapering away from it.
    const fill = outlineOnly || tint === undefined ? palette.moduleFill : tint;
    const side = portsOf(placement)[0]?.side ?? "east";
    const narrow = 0.22;
    const corners: Record<typeof side, number[]> = {
      east: [left + width, top, left + width, top + height, left, top + height * (1 - narrow), left, top + height * narrow],
      west: [left, top, left, top + height, left + width, top + height * (1 - narrow), left + width, top + height * narrow],
      north: [left, top, left + width, top, left + width * (1 - narrow), top + height, left + width * narrow, top + height],
      south: [left, top + height, left + width, top + height, left + width * (1 - narrow), top, left + width * narrow, top],
    };
    g.poly(corners[side])
      .fill({ color: fill, alpha: outlineOnly || tint === undefined ? 1 : 0.25 })
      .stroke({ width: 2, color: stroke, join: "round" });
  } else if (type.pressurised) {
    const fill = outlineOnly || tint === undefined ? palette.moduleFill : tint;
    g.roundRect(left, top, width, height, 6)
      .fill({ color: fill, alpha: outlineOnly || tint === undefined ? 1 : 0.25 })
      .stroke({ width: 2, color: stroke });
  } else {
    // Unpressurised truss: an open lattice rather than a solid hull.
    const lattice = tint ?? palette.trussOutline;
    g.rect(left, top, width, height).stroke({ width: 1.5, color: lattice });
    const step = 12;
    for (let d = step; d < width + height; d += step) {
      const x1 = left + Math.min(d, width);
      const y1 = top + Math.max(0, d - width);
      const x2 = left + Math.max(0, d - height);
      const y2 = top + Math.min(d, height);
      g.moveTo(x1, y1).lineTo(x2, y2);
    }
    g.stroke({ width: 1, color: lattice, alpha: 0.5 });
  }
  return g;
}

/** Each kind's badge, drawn once and shared by every module of it. */
const badgeContexts = new Map<ModuleTypeId, GraphicsContext>();

/** A Module badge (#330): its picture on a pale plate, always upright, centred on (0, 0). */
export function drawBadge(id: ModuleTypeId): Container {
  let context = badgeContexts.get(id);
  if (!context) {
    const half = BADGE_SIZE / 2;
    context = new GraphicsContext()
      .roundRect(-half + 0.8, -half + 1.6, BADGE_SIZE, BADGE_SIZE, 3)
      .fill({ color: hardware.ink, alpha: 0.45 })
      .roundRect(-half, -half, BADGE_SIZE, BADGE_SIZE, 3)
      .fill(hardware.badge)
      .stroke({ width: 0.8, color: hardware.ink });
    // Scaling moves a path's points, not how wide its lines are.
    const scale = BADGE_SIZE / 27;
    context.scale(scale);
    for (const { d, line, light } of BADGES[id]) {
      const color = light ? hardware.badge : hardware.ink;
      context.beginPath().path(new GraphicsPath(d));
      if (line) context.stroke({ width: line * scale, color, cap: "round", join: "round" });
      else context.fill(color);
    }
    badgeContexts.set(id, context);
  }
  const drawn = context;
  const g = picture(`badge:${id}`, 4, () => new Graphics(drawn));
  g.label = "Badge";
  return g;
}

/** A module's full name on a plate, a word or two to a line so it's no wider than it needs to be, over the foot of its hull (#330). */
function drawFullName(id: ModuleTypeId, box: Box): Container {
  const group = namePlate(MODULE_TYPES[id].name, 8, Math.max(box.width - 6, 40));
  group.position.set(box.left + box.width / 2, box.top + box.height + 5 - group.height / 2);
  return group;
}

/** The name of a module that's pointed at or selected (#330), above it and the same size at any zoom. */
export function drawPointedName(placement: Placement, zoom: number): Container {
  const { left, top, width } = bounds(placement);
  const group = namePlate(MODULE_TYPES[placement.type].name, 12);
  group.scale.set(1 / zoom);
  group.position.set(left + width / 2, top - 8 - group.height / 2);
  return group;
}

/** Words on a dark plate, centred on (0, 0), wrapped to a width if one is given. */
function namePlate(text: string, fontSize: number, wrap?: number): Container {
  const words = new Text({
    text,
    style: { fontFamily: FONT, fontSize, fill: hardware.plateText, align: "center", ...(wrap ? { wordWrap: true, wordWrapWidth: wrap } : {}) },
  });
  words.anchor.set(0.5);
  const [w, h] = [words.width + 8, words.height + 4];
  const group = new Container();
  group.label = "Name";
  group.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, 3).fill({ color: hardware.plate, alpha: 0.9 }), words);
  return group;
}

/** A module's code and its figure: in the Illustrated look the figure alone, since its badge says what it is (#330). */
function drawLabel(placement: Placement, overlay?: { figure?: string; figureColour?: number }, illustrated = false, berth?: Berth): Container {
  const { left, top, width, height } = berth ?? bounds(placement);
  // In an illustrated room a figure lies along the foot of its hull, where it covers nobody (#338).
  const foot = illustrated && !berth;
  const vertical = height > width && !foot;
  const group = new Container();
  group.position.set(left + width / 2, foot ? top + height + 1 : top + height / 2);
  if (vertical) group.rotation = -Math.PI / 2;

  const code = illustrated ? undefined : new Text({ text: MODULE_TYPES[placement.type].short, style: { fontFamily: FONT, fontSize: 10, fill: palette.label, letterSpacing: 1 } });
  if (code) {
    code.anchor.set(0.5);
    code.alpha = 0.8;
    group.addChild(code);
  }

  if (overlay?.figure) {
    const figure = new Text({
      text: overlay.figure,
      style: { fontFamily: FONT, fontSize: 9, fill: overlay.figureColour ?? palette.label },
    });
    // Room inside the outline, along the text and across it (#195).
    const along = foot ? width + 4 : (vertical ? height : width) - FIGURE_INSET * 2;
    const across = (vertical ? width : height) - FIGURE_INSET * 2;
    // A module too small for its code and figure both (a hub) shows the figure alone, shrunk to fit.
    const alone = !code || figure.width > along || across < code.height + figure.height - 2;
    figure.scale.set(Math.min(1, along / figure.width));
    figure.anchor.set(0.5, alone ? 0.5 : 0);
    figure.position.set(0, alone ? 0 : 7);
    if (code && alone) code.visible = false;
    else code?.position.set(0, -4);
    // On a plate, so it reads over whatever the module draws beneath it.
    const w = figure.width + 4;
    const h = figure.height + 2;
    const plate = new Graphics()
      .roundRect(-w / 2, figure.y - figure.anchor.y * figure.height - 1, w, h, 2)
      .fill({ color: palette.background, alpha: 0.85 });
    group.addChild(plate, figure);
  }
  return group;
}

/** How far a module's overlay figure keeps inside its outline. */
const FIGURE_INSET = 5;

/**
 * The figure a module's label shows: OFFLINE, or BURNT OUT for a module a fire
 * burnt out (#166, #225); else a timed wait's, or the overlay's.
 */
export function moduleFigure(
  station: Station,
  module: PlacedModule,
  status: { level?: string; offline: boolean } | undefined,
  joining?: { figure?: string; figureColour?: number },
  overlay?: { figure?: string; figureColour?: number },
): { figure?: string; figureColour?: number } | undefined {
  if (station.burntOut.includes(module.id)) return { figure: "BURNT OUT", figureColour: palette.danger };
  if (status?.offline) return { figure: "OFFLINE", figureColour: palette.danger };
  return joining ?? overlay;
}

/** Internal slots as a row of small pips along the module's top-left edge; a damaged one (#158, #225) in red, crossed. */
function drawSlots(station: Station, module: PlacedModule): Graphics {
  const g = new Graphics();
  module.slots.forEach((equipment, i) => {
    const { left, top } = bounds(module);
    const x = left + 5 + i * 9;
    const y = top + 5;
    if (equipment && isDamaged(station, module.id, i, "slot")) {
      g.rect(x, y, 6, 6).fill({ color: palette.danger });
      g.moveTo(x - 1, y - 1).lineTo(x + 7, y + 7).moveTo(x + 7, y - 1).lineTo(x - 1, y + 7).stroke({ width: 1.5, color: palette.danger });
    } else if (equipment) g.rect(x, y, 6, 6).fill({ color: equipmentLook(equipment).colour });
    else g.rect(x + 0.5, y + 0.5, 5, 5).stroke({ width: 1, color: palette.hardpointFree });
  });
  return g;
}

/**
 * A connection as a bridge across the gap between two modules, filled by how much
 * of its capacity is in use: dim when quiet, yellow when nearly full, red
 * and wider when it is the bottleneck.
 */
function drawConnection(connection: ConnectionOverlay): Container {
  const gap = MODULE_INSET * 2;
  const colour = connection.bottleneck ? palette.danger : connection.load >= 0.75 ? palette.warning : palette.label;
  const span = connection.bottleneck ? 20 : 14;
  const g = new Graphics();
  g.poly(outwardRect(connection.port, 0, gap, span)).fill({ color: palette.background }).stroke({ width: 1, color: colour, alpha: 0.8 });
  // The filled share, from the middle outwards.
  const filled = span * Math.max(0.08, connection.load);
  g.poly(outwardRect(connection.port, 1, gap - 2, filled)).fill({ color: colour, alpha: connection.bottleneck ? 1 : 0.85 });
  if (!connection.label) return g;
  // Name what the bottleneck limits, just beside it along the edge.
  const layer = new Container();
  layer.addChild(g);
  const f = edgeFrame(connection.port);
  const tag = new Text({ text: connection.label, style: { fontFamily: FONT, fontSize: 11, fill: palette.danger, fontWeight: "bold" } });
  tag.anchor.set(0.5);
  tag.position.set(f.x + f.out[0] * MODULE_INSET + f.along[0] * 18, f.y + f.out[1] * MODULE_INSET + f.along[1] * 18);
  layer.addChild(tag);
  return layer;
}

const WAIT_LABEL: Record<ModuleWait["kind"], string> = { docking: "DOCKING", "hook-up": "HOOK-UP", unloading: "UNLOAD", handover: "HANDOVER", "spin-up": "SPIN-UP" };

/** The side of a module that's joined to the station (its docking side), if any. */
function sideJoined(station: Station, module: PlacedModule): Side | undefined {
  const link = connectionsOf(station).find((c) => c.a.moduleId === module.id || c.b.moduleId === module.id);
  if (!link) return undefined;
  return (link.a.moduleId === module.id ? link.a : link.b).port.side;
}

/** A thin gauge along a module's bottom edge (#155): its air pressure as a share of nominal, draining as it falls. */
function drawPressureGauge({ left, top, width, height }: Box, share: number, colour: number): Graphics {
  const y = top + height - 6;
  const w = width - 8;
  return new Graphics()
    .rect(left + 4, y, w, 3)
    .fill({ color: palette.offline, alpha: 0.5 })
    .rect(left + 4, y, w * Math.max(0, Math.min(1, share)), 3)
    .fill({ color: colour });
}

/** A timed wait filling its module with colour, growing from its docking side. */
function drawFill({ left, top, width, height }: Box, progress: number, from: Side): Graphics {
  const p = Math.max(0, Math.min(1, progress));
  const across = from === "east" || from === "west";
  const w = across ? width * p : width;
  const h = across ? height : height * p;
  const x = from === "east" ? left + width - w : left;
  const y = from === "south" ? top + height - h : top;
  return new Graphics().roundRect(x, y, w, h, 4).fill({ color: palette.progressFill, alpha: 0.55 });
}

/** A ring widening and fading out of a free docking port while a spacecraft waits. */
function drawPulse(g: Graphics, port: PlacedModulePort, pulse: number): Graphics {
  const f = edgeFrame(port);
  return g
    .circle(f.x + f.out[0] * DOCKING_RING, f.y + f.out[1] * DOCKING_RING, DOCKING_RING + 7 * pulse)
    .stroke({ width: 2, color: palette.dockingPort, alpha: 1 - pulse });
}

/** What a joined port's connection carries: a hatch passes crew and air too; a truss joint doesn't. A closed hatch (#154) is drawn shut. */
type Joint = "hatch" | "closed-hatch" | "truss";

/** Each joint as the cutaway draws it. */
const DOORWAY: Record<Joint | "none", Doorway> = { hatch: "open", "closed-hatch": "closed", truss: "joint", none: undefined };

/**
 * A docking port, kept for spacecraft, is a pink ring (filled faintly once
 * something has docked). A free module port is a bar; joined, a hatch is two
 * thin lines either side of the gap and a truss joint one solid bar across it.
 */
function drawPort(port: PlacedModulePort, colour: number, joint?: Joint): Graphics {
  const g = new Graphics();
  if (port.kind === "docking") {
    const f = edgeFrame(port);
    const x = f.x + f.out[0] * DOCKING_RING;
    const y = f.y + f.out[1] * DOCKING_RING;
    if (joint) g.circle(x, y, DOCKING_RING).fill({ color: colour, alpha: 0.35 });
    g.circle(x, y, DOCKING_RING).stroke({ width: 3, color: colour });
    // Closed (#225): the same warning bar as a module hatch, across the ring's mouth.
    if (joint === "closed-hatch") g.addChild(drawShutHatch(port));
    return g;
  }
  if (joint === "closed-hatch") return drawShutHatch(port);
  if (joint === "hatch") return g.poly(outwardRect(port, 1, 2.5, PORT_LENGTH + 2)).fill({ color: colour });
  if (joint === "truss") return g.poly(outwardRect(port, 0, MODULE_INSET, PORT_LENGTH)).fill({ color: colour });
  return g.poly(outwardRect(port, 0, PORT_DEPTH, PORT_LENGTH)).fill({ color: colour });
}

/** An airlock's mark, top right (clear of slots and the label), or in the corner a cutaway's fittings leave clear: a hatch wheel. Spacewalks start from these modules. */
function drawAirlockMark(placement: Placement, cutaway: boolean): Graphics {
  const { left, top, width } = bounds(placement);
  const { x, y } = cutaway ? toGrid(placement, airlockMarkSpot(placement.type)) : { x: left + width - 9, y: top + 9 };
  return new Graphics()
    .circle(x, y, 4.5)
    .stroke({ width: 1.5, color: palette.label })
    .moveTo(x - 4.5, y)
    .lineTo(x + 4.5, y)
    .moveTo(x, y - 4.5)
    .lineTo(x, y + 4.5)
    .stroke({ width: 1, color: palette.label });
}

/** A closed hatch: a bar across the way through, in the warning colour. */
const drawShutHatch = (port: PlacedPort): Graphics => new Graphics().poly(outwardRect(port, 0, MODULE_INSET, PORT_LENGTH + 4)).fill({ color: palette.warning });

/** An empty hardpoint as hardware (#334): a bracket on the hull. */
function drawBracket(hardpoint: PlacedPort): Graphics {
  return new Graphics().poly(outwardRect(hardpoint, 0, 3.5, 11)).fill(hardware.grey).stroke({ width: 0.8, color: hardware.ink });
}

function drawEmptyHardpoint(hardpoint: PlacedPort, highlight: boolean): Graphics {
  const g = new Graphics().poly(outwardRect(hardpoint, 0, 3, 10));
  return highlight ? g.fill({ color: palette.valid }) : g.fill({ color: palette.hardpointFree });
}

/** Flames in a module's corner (#165): one when small, three when large. */
function drawFire(module: Placement, size: "small" | "large"): Graphics {
  const cells = footprintOf(module);
  const left = Math.min(...cells.map((c) => c.x)) * CELL + MODULE_INSET + 6;
  const bottom = (Math.max(...cells.map((c) => c.y)) + 1) * CELL - MODULE_INSET - 6;
  const g = new Graphics();
  // Smaller in a room one cell wide, so they don't fill it (#338).
  const small = Math.min(MODULE_TYPES[module.type].width, MODULE_TYPES[module.type].height) === 1 ? 0.7 : 1;
  const flame = (dx: number, tall: number) => {
    const [x, h] = [left + dx * small, tall * small];
    const w = h * 0.55;
    g.moveTo(x, bottom)
      .quadraticCurveTo(x - w, bottom - h * 0.45, x, bottom - h)
      .quadraticCurveTo(x + w, bottom - h * 0.45, x, bottom)
      .fill({ color: palette.danger })
      // A dark edge, so they stand out from a red or brown room (#338).
      .stroke({ width: 1.2, color: hardware.ink, join: "round" })
      .moveTo(x, bottom)
      .quadraticCurveTo(x - w * 0.5, bottom - h * 0.3, x, bottom - h * 0.6)
      .quadraticCurveTo(x + w * 0.5, bottom - h * 0.3, x, bottom)
      .fill({ color: palette.warning });
  };
  if (size === "large") {
    flame(4, 18);
    flame(24, 18);
    flame(14, 25);
  } else flame(6, 17);
  g.label = size === "large" ? "Large fire" : "Small fire";
  // They flicker from the foot of the flames.
  g.pivot.y = bottom;
  g.position.y = bottom;
  return g;
}

/** Damaged equipment (#158): a red cross over the cell it hangs in. */
function drawDamage(hardpoint: PlacedPort): Graphics {
  const f = edgeFrame(hardpoint);
  const s = CELL * 0.18;
  const cx = f.x + f.out[0] * CELL * 0.4;
  const cy = f.y + f.out[1] * CELL * 0.4;
  const g = new Graphics()
    .moveTo(cx - s, cy - s)
    .lineTo(cx + s, cy + s)
    .moveTo(cx + s, cy - s)
    .lineTo(cx - s, cy + s)
    .stroke({ width: 3, color: palette.danger });
  g.label = "Damaged";
  return g;
}

function drawBlocked(hardpoint: PlacedPort): Graphics {
  const f = edgeFrame(hardpoint);
  const s = 3;
  const cx = f.x - f.out[0] * 5;
  const cy = f.y - f.out[1] * 5;
  return new Graphics()
    .moveTo(cx - s, cy - s)
    .lineTo(cx + s, cy + s)
    .moveTo(cx + s, cy - s)
    .lineTo(cx - s, cy + s)
    .stroke({ width: 1.5, color: palette.invalid });
}

/**
 * The direction of travel (#157): a faint arrow just beyond the station on the
 * side that faces forward, as flavour until chapter 3 makes it matter.
 */
function drawTravelArrow(station: Station, side: "north" | "east" | "south" | "west"): Graphics {
  const cells = station.modules.flatMap((m) => footprintOf(m));
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const [minX, maxX, minY, maxY] = cells.length ? [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1] : [0, 1, 0, 1];
  const gap = CELL * 1.6;
  const length = CELL * 1.4;
  const head = CELL * 0.35;
  const dir = outward(side);
  const start =
    side === "north" ? { x: ((minX + maxX) / 2) * CELL, y: minY * CELL - gap }
    : side === "south" ? { x: ((minX + maxX) / 2) * CELL, y: maxY * CELL + gap }
    : side === "east" ? { x: maxX * CELL + gap, y: ((minY + maxY) / 2) * CELL }
    : { x: minX * CELL - gap, y: ((minY + maxY) / 2) * CELL };
  const tip = { x: start.x + dir[0] * length, y: start.y + dir[1] * length };
  // Perpendicular, for the arrowhead.
  const [px, py] = [-dir[1], dir[0]];
  const g = new Graphics()
    .moveTo(start.x, start.y)
    .lineTo(tip.x, tip.y)
    .moveTo(tip.x - dir[0] * head + px * head * 0.7, tip.y - dir[1] * head + py * head * 0.7)
    .lineTo(tip.x, tip.y)
    .lineTo(tip.x - dir[0] * head - px * head * 0.7, tip.y - dir[1] * head - py * head * 0.7)
    .stroke({ width: 2, color: palette.label, alpha: 0.3 });
  g.label = "Direction of travel";
  return g;
}

function drawExternal(hardpoint: PlacedPort, equipment: EquipmentTypeId, length = (EQUIPMENT_TYPES[equipment] as EquipmentType).length ?? 1): Graphics {
  const g = new Graphics();
  const { colour, shape } = equipmentLook(equipment);
  const f = edgeFrame(hardpoint);
  const mount = outwardRect(hardpoint, 0, 6, 4);
  g.poly(mount).fill({ color: palette.trussOutline });

  if (shape === "panel") {
    // A long one runs to just inside its last cell, so the room it takes can be seen.
    const deep = length > 1 ? CELL * length - 9 : CELL * 0.62;
    const panel = outwardRect(hardpoint, 6, deep, CELL * 0.8);
    g.poly(panel).fill({ color: colour }).stroke({ width: 1, color: 0x9cc3ff });
    const rows = 4 * length;
    for (let i = 1; i < rows; i++) {
      const a = outwardRect(hardpoint, 6 + (deep * i) / rows, 0, CELL * 0.8);
      g.moveTo(a[0] as number, a[1] as number).lineTo(a[6] as number, a[7] as number);
    }
    g.stroke({ width: 1, color: 0x9cc3ff, alpha: 0.6 });
  } else if (shape === "fins") {
    g.poly(outwardRect(hardpoint, 6, CELL * 0.62, CELL * 0.5)).fill({ color: colour, alpha: 0.85 });
    for (const a of [-0.15, 0, 0.15]) {
      const fin = outwardRect(hardpoint, 8, CELL * 0.55, 0);
      const ox = f.along[0] * CELL * a;
      const oy = f.along[1] * CELL * a;
      g.moveTo((fin[0] as number) + ox, (fin[1] as number) + oy).lineTo((fin[2] as number) + ox, (fin[3] as number) + oy);
    }
    g.stroke({ width: 1, color: palette.background, alpha: 0.5 });
  } else if (shape === "plate") {
    // Shielding (#157): a panel standing off the face, along its whole cell edge.
    g.poly(outwardRect(hardpoint, 3, 5, CELL * 0.96)).fill({ color: colour, alpha: 0.9 }).stroke({ width: 1, color: palette.trussOutline });
  } else {
    const tip = { x: f.x + f.out[0] * CELL * 0.45, y: f.y + f.out[1] * CELL * 0.45 };
    g.moveTo(f.x, f.y).lineTo(tip.x, tip.y).stroke({ width: 1.5, color: colour });
    g.circle(tip.x, tip.y, 7).stroke({ width: 1.5, color: colour });
  }
  g.label = EQUIPMENT_TYPES[equipment].name;
  return g;
}

function portKey(port: PlacedPort): string {
  return `${port.x},${port.y},${port.side}`;
}

/** How many people are in a module with no room to show them all (#270), over its top wall so that it covers nobody, or in a spacecraft (#271), centred `at` a spot on its hull: beside a head and shoulders. */
function drawCrowd(people: number, at: Point | undefined, { left, top, width }: Box): Container {
  const group = new Container();
  const count = new Text({ text: String(people), resolution: 4, style: { fontFamily: FONT, fontSize: 9, fontWeight: "bold", fill: hardware.badge } });
  const w = count.width + 14;
  const h = 11;
  const plate = new Graphics()
    .roundRect(0, 0, w, h, 2)
    .fill({ color: hardware.plate, alpha: 0.9 })
    .circle(6, 3.6, 2)
    .roundRect(3, 6, 6, 3.6, 1.5)
    .fill(hardware.plateText);
  count.anchor.set(0, 0.5);
  count.position.set(11, h / 2);
  group.addChild(plate, count);
  if (at) group.position.set(at.x - w / 2, at.y - h / 2);
  else group.position.set(left + width - w - 2, top - 7);
  group.label = "Crew count";
  return group;
}

/**
 * A crew member outside on a spacewalk, at the cell the hardpoint faces: a
 * small suited figure, drawn in the label colour (crew aren't a network). The
 * schematic's; the Illustrated look draws its own (#270).
 */
export function drawSpacewalker(cell: { x: number; y: number }): Graphics {
  const cx = cell.x * CELL + CELL / 2;
  const cy = cell.y * CELL + CELL / 2;
  return new Graphics()
    .circle(cx, cy - 7, 4)
    .fill(palette.label)
    .roundRect(cx - 5, cy - 2, 10, 12, 3)
    .fill(palette.label)
    .moveTo(cx, cy + 10)
    .lineTo(cx - 6, cy + 18)
    .stroke({ width: 1, color: palette.label, alpha: 0.6 });
}
