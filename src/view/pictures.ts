// Pictures of what the station shows over and over (#341): each badge, person, piece of equipment and room's
// fittings is drawn once, kept, and put on screen as a picture from then on. The graphics card shows hundreds
// of small pictures in a few goes, where it needs one each for as many drawings.
import { Container, Rectangle, Sprite, Texture, type Renderer } from "pixi.js";

let renderer: Renderer | undefined;
const made = new Map<string, { texture: Texture; frame: Rectangle }>();

/** Pictures are made with this from now on. Without one, as in tests, `picture` gives the drawing itself. */
export const makePicturesWith = (r: Renderer): void => void (renderer = r);

/**
 * What `draw` draws, as a picture kept under `key`: the same key must always mean the same drawing, and there
 * must be only so many of them. `sharp` is how many pixels each unit of the drawing gets on a screen of
 * ordinary density at the closest zoom. It stands where the drawing would, about the same (0, 0).
 */
export function picture(key: string, sharp: number, draw: () => Container): Container {
  if (!renderer) return draw();
  let p = made.get(key);
  if (!p) {
    const drawing = draw();
    const b = drawing.getLocalBounds();
    const [x, y] = [Math.floor(b.minX) - 1, Math.floor(b.minY) - 1];
    const frame = new Rectangle(x, y, Math.ceil(b.maxX) + 1 - x, Math.ceil(b.maxY) + 1 - y);
    const whole = new Container();
    whole.addChild(drawing);
    // Kept on a canvas, so it's still there if the graphics card is lost and comes back.
    const canvas = renderer.extract.canvas({ target: whole, frame, resolution: sharp * Math.min(2, renderer.resolution), antialias: true }) as HTMLCanvasElement;
    whole.destroy({ children: true });
    const texture = Texture.from(canvas);
    // It's shrunk at most zooms: mipmaps keep its edges clean.
    texture.source.autoGenerateMipmaps = true;
    texture.source.style.mipmapFilter = "linear";
    texture.source.updateMipmaps();
    p = { texture, frame };
    made.set(key, p);
  }
  // Placed by its anchor, inside a holder whose scale is its own.
  const sprite = new Sprite(p.texture);
  sprite.anchor.set(-p.frame.x / p.frame.width, -p.frame.y / p.frame.height);
  sprite.setSize(p.frame.width, p.frame.height);
  const holder = new Container();
  holder.addChild(sprite);
  return holder;
}

/** One drawing of a sheet: put on a sprite as its texture, about the same (0, 0), at `scale` for its own size. */
export interface Cut {
  texture: Texture;
  anchor: { x: number; y: number };
  scale: number;
}
const sheets = new Map<string, Cut[]>();

/**
 * Several drawings side by side in one picture, kept under `key` (as in `picture`), and each cut out of it. A
 * sprite can go from one to another without the graphics card noticing (#395). Each `frame` is as much room as
 * its drawing takes.
 */
export function sheet(key: string, sharp: number, drawings: readonly { frame: Rectangle; draw: Container }[]): Cut[] {
  if (!renderer) return drawings.map(() => ({ texture: Texture.EMPTY, anchor: { x: 0, y: 0 }, scale: 1 }));
  let cuts = sheets.get(key);
  if (!cuts) {
    // In rows, with a gap so that nothing shows of the one beside it when it's shrunk.
    const GAP = 6;
    const wide = Math.max(...drawings.map((d) => d.frame.width), Math.sqrt(drawings.reduce((n, d) => n + (d.frame.width + GAP) * (d.frame.height + GAP), 0)) * 1.1);
    const whole = new Container();
    let [x, y, row, across] = [GAP, GAP, 0, 0];
    const spots = drawings.map(({ frame, draw }) => {
      if (x > GAP && x + frame.width > wide) [x, y, row] = [GAP, y + row + GAP, 0];
      const spot = { x, y };
      draw.position.set(x - frame.x, y - frame.y);
      whole.addChild(draw);
      [x, row] = [x + frame.width + GAP, Math.max(row, frame.height)];
      across = Math.max(across, x);
      return spot;
    });
    const resolution = sharp * Math.min(2, renderer.resolution);
    const canvas = renderer.extract.canvas({ target: whole, frame: new Rectangle(0, 0, Math.ceil(across), Math.ceil(y + row + GAP)), resolution, antialias: true }) as HTMLCanvasElement;
    whole.destroy({ children: true });
    const { source } = Texture.from(canvas);
    source.autoGenerateMipmaps = true;
    source.style.mipmapFilter = "linear";
    source.updateMipmaps();
    cuts = drawings.map(({ frame }, i) => ({
      texture: new Texture({ source, frame: new Rectangle(spots[i]!.x * resolution, spots[i]!.y * resolution, frame.width * resolution, frame.height * resolution) }),
      anchor: { x: -frame.x / frame.width, y: -frame.y / frame.height },
      scale: 1 / resolution,
    }));
    sheets.set(key, cuts);
  }
  return cuts;
}
