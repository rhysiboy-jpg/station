// Small pictures of parts for the build menu (#340), made by the station's own drawing, so the two can't drift apart.
import { Container, Graphics, Rectangle, type Renderer } from "pixi.js";
import { createStation, EQUIPMENT_TYPES, MODULE_TYPES, newModule, type EquipmentTypeId, type ModuleTypeId, type PlacedPort } from "../sim";
import { drawRack } from "./fittingsView";
import { drawHardware } from "./hardwareView";
import { BADGE_SIZE } from "./interior";
import { drawStation } from "./stationView";

/** How big a badge is in a picture, in screen px: big enough to read. */
const BADGE = 15;

const isModule = (id: ModuleTypeId | EquipmentTypeId): id is ModuleTypeId => id in MODULE_TYPES;

/** One part by itself, as it's drawn on the station by day. */
function drawPart(id: ModuleTypeId | EquipmentTypeId): Container {
  if (isModule(id)) {
    const station = { ...createStation(), modules: [newModule(1, { type: id, position: { x: 0, y: 0 }, rotation: 0 })] };
    const drawing = drawStation(station, { look: "illustrated", detail: "near", labels: false });
    // In daylight, at rest.
    drawing.animate({ equipment: { states: {}, tick: 0, moment: 0, steady: true, night: 0, damage: { haze: {}, venting: {}, strike: undefined }, clock: 0 } });
    return drawing.layer;
  }
  if (EQUIPMENT_TYPES[id].mount === "external") {
    const hardpoint: PlacedPort = { x: 0, y: 0, side: "north" };
    const wide = "spans" in EQUIPMENT_TYPES[id];
    return drawHardware(hardpoint, id, false, wide ? { x: 1, y: 0, side: "north" } : undefined).g;
  }
  const g = new Container();
  const rack = new Graphics();
  g.addChild(rack, drawRack(rack, { x: 0, y: 0, w: 20, h: 22 }, id, 0));
  return g;
}

/** The most the text size chosen makes a picture grow (#361), so it's still sharp then. */
const GROWS = 1.3;

/** A part's picture, `size` px square, as sharp as the screen. */
export function partPicture(renderer: Renderer, id: ModuleTypeId | EquipmentTypeId, size: number): HTMLImageElement {
  const part = drawPart(id);
  const bounds = part.getLocalBounds();
  const scale = Math.min((size - 2) / bounds.width, (size - 2) / bounds.height);
  const badge = part.getChildByLabel("Badge", true);
  // Its badge would be too small to make out at the scale of a big module.
  if (badge) {
    badge.scale.set(Math.max(1, BADGE / (BADGE_SIZE * scale)));
    // On a long thin part it would hide an end: in the middle, both ends show.
    const { width, height } = bounds;
    if (Math.max(width, height) / Math.min(width, height) > 2.5) badge.position.set(bounds.x + width / 2, bounds.y + height / 2);
  }
  const frame = new Container();
  const square = new Graphics().rect(0, 0, size, size).fill({ color: 0, alpha: 0 });
  frame.addChild(square, part);
  part.scale.set(scale);
  part.position.set(size / 2 - (bounds.x + bounds.width / 2) * scale, size / 2 - (bounds.y + bounds.height / 2) * scale);
  // The badge may stand a little out of the part's corner: nudged in, so it isn't cut off.
  if (badge) {
    const b = badge.getBounds();
    badge.x += Math.max(0, -b.x) / scale;
    badge.y += Math.max(0, -b.y) / scale;
  }
  const canvas = renderer.extract.canvas({ target: frame, frame: new Rectangle(0, 0, size, size), resolution: Math.max(2, (window.devicePixelRatio || 1) * GROWS), antialias: true }) as HTMLCanvasElement;
  frame.destroy({ children: true });
  // A plain image: a page full of canvases costs the browser a little every frame.
  const image = new Image(size, size);
  image.alt = "";
  image.src = canvas.toDataURL();
  return image;
}
