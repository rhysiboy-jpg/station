// The picture behind the Title screen drawn (#356): the station over Earth, as portrait.ts says. It shares the game's
// backdrop, as the two are never on screen at once.
import { Container, RenderTexture, Sprite, Texture, type Renderer } from "pixi.js";
import type { Station } from "../sim";
import type { BackdropView } from "./backdropView";
import { NEAR_ZOOM } from "./detail";
import type { EarthDetail } from "./earthPictures";
import { equipmentStates } from "./equipmentState";
import { type Area, framed, portraitBackdrop, portraitOf } from "./portrait";
import { drawStation, type StationDrawing } from "./stationView";

export interface Portrait {
  station: Station;
  /** The screen's size, and the part of it that's the station's. */
  width: number;
  height: number;
  room: Area;
  /** Orbits that Earth has drifted since the picture came up. */
  drifted: number;
  earthDetail: EarthDetail;
}

export interface PortraitView {
  /** The station. The backdrop goes under it. */
  layer: Container;
  /** Says whether anything has changed since it last was. */
  show(portrait: Portrait): boolean;
  /** Lets go of the picture: the game is being played, or the graphics card has lost it. */
  clear(): void;
}

export function createPortraitView(renderer: Renderer, backdrop: BackdropView): PortraitView {
  // The station is drawn once, into a picture of its own: only Earth moves behind it, so a frame costs next to nothing.
  const layer = new Sprite();
  layer.label = "portrait";
  let shown: { station: Station; place: string; picture: RenderTexture } | null = null;

  const clear = (): void => {
    layer.texture = Texture.EMPTY;
    shown?.picture.destroy(true);
    shown = null;
  };

  /** The station's own drawing, with everything on it as it is in the light and nothing moving. */
  const draw = (station: Station, detail: "middle" | "near"): StationDrawing => {
    const drawing = drawStation(station, { look: "illustrated", portrait: true, detail, labels: false });
    drawing.animate({
      equipment: { states: equipmentStates(station, 0), tick: 0, moment: station.tick, steady: true, night: 0, damage: { haze: {}, venting: {}, strike: undefined }, clock: 0 },
    });
    return drawing;
  };

  /** Draws the station as big as its room allows, and puts it there. */
  const place = (station: Station, room: Area): RenderTexture => {
    const best = portraitOf(station);
    let drawing = draw(best, "near");
    const areaOf = ({ layer }: StationDrawing): Area => {
      const { minX, minY, maxX, maxY } = layer.getLocalBounds();
      return { left: minX, top: minY, right: maxX, bottom: maxY };
    };
    // Too far out to see the smallest things: they're left off, as they are in the game, and never more than those.
    if (framed(areaOf(drawing), room).zoom < NEAR_ZOOM) {
      drawing.layer.destroy({ children: true });
      drawing = draw(best, "middle");
    }
    const area = areaOf(drawing);
    const { zoom, x, y } = framed(area, room);
    const [left, top] = [Math.floor(area.left * zoom + x), Math.floor(area.top * zoom + y)];
    const picture = RenderTexture.create({
      width: Math.ceil(area.right * zoom + x) - left,
      height: Math.ceil(area.bottom * zoom + y) - top,
      resolution: renderer.resolution,
      antialias: true,
    });
    drawing.layer.position.set(x - left, y - top);
    drawing.layer.scale.set(zoom);
    const whole = new Container({ children: [drawing.layer] });
    renderer.render({ container: whole, target: picture, clear: true, clearColor: [0, 0, 0, 0] });
    whole.destroy({ children: true });
    layer.texture = picture;
    layer.position.set(left, top);
    return picture;
  };

  return {
    layer,
    clear,
    show({ station, width, height, room, drifted, earthDetail }) {
      backdrop.layer.visible = true;
      const moved = backdrop.update(portraitBackdrop(station.orbit, station.tick, drifted), width, height, true, earthDetail);
      const where = `${room.left},${room.top},${room.right},${room.bottom}`;
      if (shown?.station === station && shown.place === where) return moved;
      clear();
      shown = { station, place: where, picture: place(station, room) };
      return true;
    },
  };
}
