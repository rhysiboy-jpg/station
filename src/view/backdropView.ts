// The Illustrated look's backdrop drawn (#267): what backdropOf says, in
// screen space under the grid and the station.
//
// It must cost a frame next to nothing, on slow machines too: no masks, and
// each pixel of the screen drawn about once. What doesn't change is drawn once
// per screen size and kept as a texture: the surface by day, and the same
// surface by night, shaded, with its city lights. The clock only moves them
// and crops each at the terminator, day to its right and night to its left.
// The limb's curve is made by drawing the sky over the surface, and the
// dimming is a tint, not a layer.
import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from "pixi.js";
import { ECLIPSE_DIM, type Backdrop } from "./backdrop";
import { backdropColours as colours } from "./palette";

export interface BackdropView {
  layer: Container;
  /** Shows the backdrop for this moment on a screen this size. */
  update(backdrop: Backdrop, width: number, height: number): void;
}

/** A small seeded random source, so the same screen always gets the same Earth and stars. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A rough, rounded blob (land or cloud), never more than 1.35 times its radii from its centre. */
function blob(g: Graphics, x: number, y: number, rx: number, ry: number, random: () => number): Graphics {
  // A smooth wobble round an ellipse: a few waves of random size and phase.
  const waves = [2, 3, 5].map((k) => ({ k, size: 0.04 + random() * 0.08, phase: random() * Math.PI * 2 }));
  const points: number[] = [];
  const steps = 36;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = waves.reduce((sum, w) => sum + w.size * Math.sin(w.k * a + w.phase), 1);
    points.push(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r);
  }
  return g.poly(points);
}

function stars(g: Graphics, width: number, height: number, hidden: (x: number, y: number) => boolean, random: () => number): void {
  const count = Math.round((width * height) / 3500);
  for (let i = 0; i < count; i++) {
    const x = random() * width;
    const y = random() * height;
    if (hidden(x, y)) continue;
    g.circle(x, y, random() < 0.1 ? 1.4 : 0.8).fill({ color: colours.star, alpha: 0.4 + random() * 0.6 });
  }
}

/** Kept as a texture: drawn once, then shown as one picture each frame. */
function still<T extends Container>(c: T): T {
  c.cacheAsTexture({ resolution: 1 });
  return c;
}

/**
 * One tile of the surface (ocean, land, ice and clouds) and the cities on its
 * land: the same tile every time for a screen size. The ocean is in the tile,
 * not a layer of its own, so the surface is one picture deep.
 */
function surfaceTile(tileWidth: number, top: number, bottom: number, seed: number): { ground: Graphics; cities: Graphics } {
  const random = seeded(seed);
  const span = bottom - top;
  // The ocean, from a little above the limb (the sky covers it there), deeper further down, shading in by degrees.
  const ground = new Graphics().rect(0, top - span * 0.2, tileWidth, span * 1.2).fill(colours.ocean);
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    ground.rect(0, top + (span * (i + 1)) / (bands + 1), tileWidth, span / (bands + 1) + 1).fill({ color: colours.oceanDeep, alpha: (0.6 * (i + 1)) / bands });
  }
  const cities = new Graphics();
  const lands = Math.max(3, Math.round(tileWidth / 300));
  for (let i = 0; i < lands; i++) {
    const x = ((i + 0.2 + random() * 0.6) / lands) * tileWidth;
    const y = top + span * (0.25 + random() * 0.6);
    const rx = 60 + random() * 130;
    const ry = 40 + random() * 90;
    blob(ground, x, y, rx, ry, random).fill(random() < 0.3 ? colours.desert : colours.land);
    // Cities on each piece of land, in clusters, most of them small.
    const clusters = 3 + Math.floor(random() * 4);
    for (let c = 0; c < clusters; c++) {
      const a = random() * Math.PI * 2;
      const d = random() * 0.6;
      const tx = x + Math.cos(a) * rx * d;
      const ty = y + Math.sin(a) * ry * d;
      const towns = 4 + Math.floor(random() * 10);
      for (let t = 0; t < towns; t++) {
        const spread = 4 + random() * 22;
        cities.circle(tx + (random() - 0.5) * spread * 2, ty + (random() - 0.5) * spread, random() < 0.15 ? 1.8 : 0.9).fill({ color: colours.city, alpha: 0.5 + random() * 0.5 });
      }
    }
  }
  // Ice near the bottom of the view, towards a pole.
  blob(ground, tileWidth * (0.2 + random() * 0.6), bottom - span * 0.04, 180, 36, random).fill({ color: colours.ice, alpha: 0.8 });
  const clouds = Math.round(tileWidth / 110);
  for (let i = 0; i < clouds; i++) {
    // Kept inside the tile, so the tiles meet without a seam.
    const rx = 40 + random() * 110;
    blob(ground, rx * 1.4 + random() * (tileWidth - rx * 2.8), top + random() * span, rx, 10 + random() * 25, random).fill({ color: colours.cloud, alpha: 0.18 + random() * 0.2 });
  }
  return { ground, cities };
}

/** A picture kept as a texture, and where its top-left corner sits in the tile. */
interface Picture {
  texture: Texture;
  x: number;
  y: number;
}

function picture(renderer: Renderer, target: Container): Picture {
  const bounds = target.getLocalBounds();
  const texture = renderer.generateTexture({ target, resolution: 1 });
  target.destroy({ children: true });
  return { texture, x: bounds.x, y: bounds.y };
}

/** Shows the part of a picture, placed with its left edge at `left`, that lies between screen x `from` and `to`. */
function crop(sprite: Sprite, p: Picture, left: number, from: number, to: number): void {
  const start = Math.max(left, from);
  const end = Math.min(left + p.texture.width, to);
  sprite.visible = end - start >= 1;
  if (!sprite.visible) return;
  const fx = Math.round(start - left);
  const fw = Math.max(1, Math.min(p.texture.width - fx, Math.round(end - start)));
  const key = `${fx},${fw}`;
  if (sprite.label !== key || sprite.texture.source !== p.texture.source) {
    if (sprite.texture !== Texture.EMPTY) sprite.texture.destroy(false);
    sprite.texture = new Texture({ source: p.texture.source, frame: new Rectangle(p.texture.frame.x + fx, p.texture.frame.y, fw, p.texture.frame.height) });
    sprite.label = key;
  }
  sprite.position.set(left + fx, p.y);
}

export function createBackdropView(renderer: Renderer): BackdropView {
  const layer = new Container();
  layer.label = "backdrop";
  // The day side and the sky, dimmed together by a tint; the night side has its darkness, and its lights, drawn in.
  const day = new Container();
  const night = new Container();
  const sky = new Container();
  layer.addChild(day, night, sky);
  let shapeKey = "";
  let twilightKey = "";
  // Set for each screen size and orbit.
  let tileWidth = 0;
  let surface: { day: Picture; night: Picture } | null = null;
  const daySprites = [new Sprite(), new Sprite()];
  const nightSprites = [new Sprite(), new Sprite()];
  const twilight = new Graphics();
  let discNight: Graphics | null = null;

  const clearAll = (): void => {
    for (const holder of [day, night, sky]) for (const child of holder.removeChildren()) if (!daySprites.includes(child as Sprite) && !nightSprites.includes(child as Sprite) && child !== twilight) child.destroy({ children: true });
    if (surface) {
      surface.day.texture.destroy(true);
      surface.night.texture.destroy(true);
    }
    for (const sprite of [...daySprites, ...nightSprites]) {
      if (sprite.texture !== Texture.EMPTY) sprite.texture.destroy(false);
      sprite.texture = Texture.EMPTY;
      sprite.label = "";
    }
    surface = null;
    discNight = null;
  };

  const build = (b: Backdrop, width: number, height: number): void => {
    clearAll();
    const random = seeded(Math.round(width) * 31 + Math.round(height) * 17 + (b.earth.kind === "disc" ? 7 : 0));

    if (b.earth.kind === "disc") {
      const { x, y, radius } = b.earth;
      const cx = x * width;
      const cy = y * height;
      const r = radius * Math.min(width, height);
      const space = new Graphics().rect(0, 0, width, height).fill(colours.space);
      stars(space, width, height, (sx, sy) => Math.hypot(sx - cx, sy - cy) < r + 2, random);
      space.circle(cx, cy, r).fill(colours.ocean);
      // Land kept inside the disc, so it needs no mask.
      for (let i = 0; i < 7; i++) {
        const a = random() * Math.PI * 2;
        const rx = r * (0.1 + random() * 0.14);
        const ry = r * (0.08 + random() * 0.12);
        const d = random() * Math.max(0, r * 0.95 - Math.max(rx, ry) * 1.35);
        blob(space, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rx, ry, random).fill(random() < 0.3 ? colours.desert : colours.land);
      }
      discNight = new Graphics();
      const limb = new Graphics().circle(cx, cy, r).stroke({ width: 2, color: colours.limb, alpha: 0.7 });
      sky.addChild(still(space), discNight, limb);
      return;
    }

    // Earth fills the view below a gently curved limb.
    const limbY = b.earth.limb * height;
    const R = Math.max(width, height) * 2.5;
    const cx = width / 2;
    const cy = limbY + R;
    const earthEdge = (px: number) => cy - Math.sqrt(Math.max(0, R * R - (px - cx) * (px - cx)));

    // The surface, by day and by night: two copies of one tile each, side by side, moved as it drifts.
    tileWidth = Math.max(Math.ceil(width), 600);
    const tile = surfaceTile(tileWidth, limbY, height, Math.round(width) * 13 + 5);
    const area = tile.ground.getLocalBounds();
    const dark = new Container({
      children: [
        tile.ground.clone(),
        // Shaded by night, and dimmed as in the depth of Eclipse; then the lights, which aren't dimmed.
        new Graphics()
          .rect(area.x, area.y, area.width, area.height)
          .fill({ color: colours.night, alpha: 0.85 })
          .rect(area.x, area.y, area.width, area.height)
          .fill({ color: 0x000000, alpha: ECLIPSE_DIM }),
        tile.cities,
      ],
    });
    surface = { day: picture(renderer, tile.ground), night: picture(renderer, dark) };
    day.addChild(...daySprites, twilight);
    night.addChild(...nightSprites);

    // The sky over the top of it all, its lower edge the limb: space, stars, and the thin line of air.
    const space = new Graphics();
    const steps = 48;
    const edge: number[] = [0, 0, width, 0];
    for (let i = steps; i >= 0; i--) edge.push((width * i) / steps, earthEdge((width * i) / steps));
    space.poly(edge).fill(colours.space);
    stars(space, width, height, (sx, sy) => sy > earthEdge(sx) - 2, random);
    const limbLine: number[] = [];
    for (let i = 0; i <= steps; i++) limbLine.push((width * i) / steps, earthEdge((width * i) / steps));
    space.poly(limbLine, false).stroke({ width: 3, color: colours.limb, alpha: 0.55 });
    sky.addChild(still(space));
    twilightKey = "";
  };

  return {
    layer,
    update(b, width, height) {
      const nextShape = `${width}x${height}@${b.earth.kind}`;
      if (nextShape !== shapeKey) {
        build(b, width, height);
        shapeKey = nextShape;
      }
      if (surface && b.earth.kind === "fills") {
        // The surface drifts right to left, a whole tile an orbit; day shows right of the terminator, night left of it.
        const x = -Math.round(b.earth.drift * tileWidth);
        const right = Math.round(b.night * width);
        for (const i of [0, 1]) {
          const left = x + i * tileWidth;
          crop(daySprites[i]!, surface.day, left + surface.day.x, right, width);
          crop(nightSprites[i]!, surface.night, left + surface.night.x, 0, right);
        }
        if (`${right}` !== twilightKey) {
          // A soft edge where day turns to night: twilight fading out over a few narrow steps.
          twilight.clear();
          for (let i = 0; i < 4 && right > 0 && right < width; i++) twilight.rect(right + i * 10, 0, 10, height).fill({ color: colours.night, alpha: 0.12 * (4 - i) });
          twilightKey = `${right}`;
        }
      }
      if (discNight && b.earth.kind === "disc") {
        // The night half, away from the sun.
        const { x, y, radius, sunAngle } = b.earth;
        const cx = x * width;
        const cy = y * height;
        const r = radius * Math.min(width, height) + 0.5;
        discNight
          .clear()
          .moveTo(cx, cy)
          .arc(cx, cy, r, sunAngle + Math.PI / 2, sunAngle + (Math.PI * 3) / 2)
          .closePath()
          .fill({ color: colours.night, alpha: 0.9 });
      }
      // Dimmed by a tint, which costs nothing to draw.
      const light = Math.round(255 * (1 - b.dim));
      day.tint = sky.tint = (light << 16) | (light << 8) | light;
    },
  };
}
