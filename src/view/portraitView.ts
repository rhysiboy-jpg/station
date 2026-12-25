// The picture behind the Title screen drawn (#356): the station over Earth, as portrait.ts says. It shares the game's
// backdrop, as the two are never on screen at once. And still pictures like it for the screens' cards (#357).
import { Container, Rectangle, RenderTexture, Sprite, Texture, type Renderer } from "pixi.js";
import type { Station } from "../sim";
import type { BackdropView } from "./backdropView";
import { NEAR_ZOOM } from "./detail";
import type { EarthDetail } from "./earthPictures";
import { equipmentStates } from "./equipmentState";
import { type Area, cropped, framed, type Framed, portraitBackdrop, portraitOf } from "./portrait";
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
  /** Whether Earth is there behind it: its pictures have loaded. */
  ready(): boolean;
  /** Lets go of the picture: the game is being played, or the graphics card has lost it. */
  clear(): void;
  /**
   * Draws a still picture of a station on a canvas, the size it has on the page. The backdrop is left as it was for that
   * picture, so what's on screen must be drawn again. False if Earth's pictures haven't loaded yet: ask again.
   */
  still(canvas: HTMLCanvasElement, station: Station, earthDetail: EarthDetail): boolean;
}

/** The station's own drawing, with everything on it as it is in the light and nothing moving. */
function draw(station: Station, detail: "middle" | "near"): StationDrawing {
  const drawing = drawStation(station, { look: "illustrated", portrait: true, detail, labels: false });
  drawing.animate({
    equipment: { states: equipmentStates(station, 0), tick: 0, moment: station.tick, steady: true, night: 0, damage: { haze: {}, venting: {}, strike: undefined }, clock: 0 },
  });
  return drawing;
}

/** Draws the station at its best, as big and where `frame` says for what's drawn. */
function placed(station: Station, frame: (drawn: Area) => Framed): { whole: Container; at: Framed; area: Area } {
  const best = portraitOf(station);
  let drawing = draw(best, "near");
  const areaOf = ({ layer }: StationDrawing): Area => {
    const { minX, minY, maxX, maxY } = layer.getLocalBounds();
    return { left: minX, top: minY, right: maxX, bottom: maxY };
  };
  // Too far out to see the smallest things: they're left off, as they are in the game, and never more than those.
  if (frame(areaOf(drawing)).zoom < NEAR_ZOOM) {
    drawing.layer.destroy({ children: true });
    drawing = draw(best, "middle");
  }
  const area = areaOf(drawing);
  const at = frame(area);
  drawing.layer.scale.set(at.zoom);
  drawing.layer.position.set(at.x, at.y);
  return { whole: new Container({ children: [drawing.layer] }), at, area };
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

  /** Draws the station as big as its room allows, and puts it there. */
  const place = (station: Station, room: Area): RenderTexture => {
    const { whole, at, area } = placed(station, (drawn) => framed(drawn, room));
    const [left, top] = [Math.floor(area.left * at.zoom + at.x), Math.floor(area.top * at.zoom + at.y)];
    const picture = RenderTexture.create({
      width: Math.ceil(area.right * at.zoom + at.x) - left,
      height: Math.ceil(area.bottom * at.zoom + at.y) - top,
      resolution: renderer.resolution,
      antialias: true,
    });
    whole.position.set(-left, -top);
    const page = new Container({ children: [whole] });
    renderer.render({ container: page, target: picture, clear: true, clearColor: [0, 0, 0, 0] });
    page.destroy({ children: true });
    layer.texture = picture;
    layer.position.set(left, top);
    return picture;
  };

  return {
    layer,
    clear,
    ready: () => backdrop.ready(),
    show({ station, width, height, room, drifted, earthDetail }) {
      backdrop.layer.visible = true;
      const moved = backdrop.update(portraitBackdrop(station.orbit, station.tick, drifted), width, height, true, earthDetail);
      const where = `${room.left},${room.top},${room.right},${room.bottom}`;
      if (shown?.station === station && shown.place === where) return moved;
      clear();
      shown = { station, place: where, picture: place(station, room) };
      return true;
    },
    still(canvas, station, earthDetail) {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (width === 0 || height === 0) return true;
      backdrop.layer.visible = true;
      backdrop.update(portraitBackdrop(station.orbit, station.tick, 0), width, height, true, earthDetail);
      if (!backdrop.ready()) return false;
      const { whole } = placed(station, (drawn) => cropped(drawn, width, height));
      const { resolution } = renderer;
      canvas.width = Math.round(width * resolution);
      canvas.height = Math.round(height * resolution);
      const page = canvas.getContext("2d");
      for (const target of [backdrop.layer, whole]) {
        page?.drawImage(renderer.extract.canvas({ target, frame: new Rectangle(0, 0, width, height), resolution, antialias: true }) as HTMLCanvasElement, 0, 0);
      }
      whole.destroy({ children: true });
      return true;
    },
  };
}
