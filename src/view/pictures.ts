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
