// The Illustrated look's backdrop drawn (#267): what backdropOf says, in
// screen space under the grid and the station. The slow parts (space, stars,
// Earth's shape and surface) are drawn once for each screen size and orbit;
// the clock only moves the surface and redraws the night side when its edge
// has moved a pixel, so a frame mostly draws nothing new.
import { Container, Graphics } from "pixi.js";
import type { Backdrop } from "./backdrop";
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

/** A rough, rounded blob: land or cloud. */
function blob(g: Graphics, x: number, y: number, rx: number, ry: number, random: () => number): Graphics {
  // A smooth wobble round an ellipse: a few waves of random size and phase.
  const waves = [2, 3, 5].map((k) => ({ k, size: 0.06 + random() * 0.14, phase: random() * Math.PI * 2 }));
  const points: number[] = [];
  const steps = 36;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = waves.reduce((sum, w) => sum + w.size * Math.sin(w.k * a + w.phase), 1);
    points.push(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r);
  }
  return g.poly(points);
}

function stars(g: Graphics, width: number, height: number, below: (x: number, y: number) => boolean, random: () => number): void {
  const count = Math.round((width * height) / 3500);
  for (let i = 0; i < count; i++) {
    const x = random() * width;
    const y = random() * height;
    if (below(x, y)) continue;
    g.circle(x, y, random() < 0.1 ? 1.4 : 0.8).fill({ color: colours.star, alpha: 0.4 + random() * 0.6 });
  }
}

/** Land, ice and clouds across one tile of the surface, and the cities on its land. */
function surface(tileWidth: number, top: number, bottom: number, random: () => number): { ground: Graphics; cities: Graphics } {
  const ground = new Graphics();
  const cities = new Graphics();
  const span = bottom - top;
  const lands = Math.max(4, Math.round(tileWidth / 260));
  for (let i = 0; i < lands; i++) {
    const x = ((i + random() * 0.6) / lands) * tileWidth;
    const y = top + span * (0.25 + random() * 0.6);
    const rx = 60 + random() * 140;
    const ry = 40 + random() * 90;
    blob(ground, x, y, rx, ry, random).fill(random() < 0.3 ? colours.desert : colours.land);
    // A few cities on each piece of land.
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
        const r = random() < 0.15 ? 1.8 : 0.9;
        cities.circle(tx + (random() - 0.5) * spread * 2, ty + (random() - 0.5) * spread, r).fill({ color: colours.city, alpha: 0.5 + random() * 0.5 });
      }
    }
  }
  // Ice near the bottom of the view, towards a pole.
  blob(ground, random() * tileWidth, bottom - span * 0.05, 200, 40, random).fill({ color: colours.ice, alpha: 0.8 });
  const clouds = Math.round(tileWidth / 90);
  for (let i = 0; i < clouds; i++) {
    blob(ground, random() * tileWidth, top + random() * span, 40 + random() * 120, 10 + random() * 25, random).fill({ color: colours.cloud, alpha: 0.18 + random() * 0.2 });
  }
  return { ground, cities };
}

export function createBackdropView(): BackdropView {
  const layer = new Container();
  layer.label = "backdrop";
  let shapeKey = "";
  let nightKey = "";
  // Filled in for each screen size and orbit.
  let surfaceLayer: Container | null = null;
  let citiesLayer: Container | null = null;
  let tileWidth = 0;
  let nightShade: Graphics | null = null;
  let nightMask: Graphics | null = null;
  let earthEdge: (x: number) => number = () => 0;
  const dim = new Graphics();

  const build = (b: Backdrop, width: number, height: number): void => {
    layer.removeChildren().forEach((child) => child !== dim && child.destroy({ children: true }));
    earthEdge = () => 0;
    surfaceLayer = citiesLayer = nightShade = nightMask = null;
    const random = seeded(Math.round(width) * 31 + Math.round(height) * 17 + (b.orbit === "GEO" ? 7 : 0));
    const space = new Graphics().rect(0, 0, width, height).fill(colours.space);
    layer.addChild(space);

    if (b.earth.kind === "disc") {
      const { x, y, radius, sunAngle } = b.earth;
      const cx = x * width;
      const cy = y * height;
      const r = radius * Math.min(width, height);
      stars(space, width, height, (sx, sy) => Math.hypot(sx - cx, sy - cy) < r + 2, random);
      const disc = new Container();
      const earth = new Graphics().circle(cx, cy, r).fill(colours.ocean);
      for (let i = 0; i < 7; i++) {
        const a = random() * Math.PI * 2;
        const d = random() * r * 0.7;
        blob(earth, cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.12 + random() * 0.2), r * (0.1 + random() * 0.15), random).fill(random() < 0.3 ? colours.desert : colours.land);
      }
      const clip = new Graphics().circle(cx, cy, r).fill(0xffffff);
      earth.mask = clip;
      // The night half, away from the sun.
      const night = new Graphics()
        .moveTo(cx, cy)
        .arc(cx, cy, r + 0.5, sunAngle + Math.PI / 2, sunAngle + (Math.PI * 3) / 2)
        .closePath()
        .fill({ color: colours.night, alpha: 0.9 });
      const limb = new Graphics().circle(cx, cy, r).stroke({ width: 2, color: colours.limb, alpha: 0.7 });
      disc.addChild(earth, clip, night, limb);
      layer.addChild(disc);
    } else {
      // Earth fills the view below a gently curved limb.
      const limbY = b.earth.limb * height;
      const R = Math.max(width, height) * 2.5;
      const cx = width / 2;
      const cy = limbY + R;
      earthEdge = (x: number) => cy - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx)));
      stars(space, width, height, (sx, sy) => sy > earthEdge(sx) - 2, random);
      const earthShape = (g: Graphics): Graphics => g.circle(cx, cy, R);
      const ocean = earthShape(new Graphics()).fill(colours.ocean);
      // Deeper water further from the limb, shading in by degrees.
      const bands = 12;
      for (let i = 0; i < bands; i++) {
        const y = limbY + ((height - limbY) * (i + 1)) / (bands + 1);
        ocean.rect(0, y, width, (height - limbY) / (bands + 1) + 1).fill({ color: colours.oceanDeep, alpha: (0.6 * (i + 1)) / bands });
      }
      const clip = earthShape(new Graphics()).fill(0xffffff);
      tileWidth = Math.max(width, 600) * 2;
      surfaceLayer = new Container();
      citiesLayer = new Container();
      for (const copy of [0, 1]) {
        const tile = surface(tileWidth, limbY, height, seeded(Math.round(width) * 13 + 5));
        tile.ground.x = tile.cities.x = copy * tileWidth;
        surfaceLayer.addChild(tile.ground);
        citiesLayer.addChild(tile.cities);
      }
      surfaceLayer.mask = clip;
      nightShade = new Graphics();
      nightMask = new Graphics();
      citiesLayer.mask = nightMask;
      const limb = earthShape(new Graphics()).stroke({ width: 3, color: colours.limb, alpha: 0.55 });
      layer.addChild(ocean, clip, surfaceLayer, nightShade, nightMask, limb);
    }
    layer.addChild(dim);
    // City lights shine through the dimming: they're lights.
    if (citiesLayer) layer.addChild(citiesLayer);
    nightKey = "";
  };

  /** The night side: from the left edge to the terminator, below the limb. */
  const nightShape = (g: Graphics, right: number, height: number): Graphics => {
    const points: number[] = [0, height];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const x = (right * i) / steps;
      points.push(x, earthEdge(x));
    }
    points.push(right, height);
    return g.poly(points);
  };

  return {
    layer,
    update(b, width, height) {
      const nextShape = `${width}x${height}@${b.earth.kind}`;
      if (nextShape !== shapeKey) {
        build(b, width, height);
        shapeKey = nextShape;
      }
      if (surfaceLayer && citiesLayer && b.earth.kind === "fills") {
        // The surface drifts right to left, a whole tile an orbit.
        const x = -Math.round(b.earth.drift * tileWidth);
        surfaceLayer.x = citiesLayer.x = x;
      }
      if (nightShade && nightMask) {
        const right = Math.round(b.night * width);
        const nextNight = `${right}`;
        if (nextNight !== nightKey) {
          nightShade.clear();
          nightMask.clear();
          if (right > 0) {
            nightShape(nightShade, right, height).fill({ color: colours.night, alpha: 0.85 });
            // A soft edge where day turns to night: twilight fading out over a few steps.
            if (right < width) {
              for (let i = 1; i <= 4; i++) nightShape(nightShade, Math.min(width, right + i * 10), height).fill({ color: colours.night, alpha: 0.12 });
            }
            nightShape(nightMask, right, height).fill(0xffffff);
          }
          if (citiesLayer) citiesLayer.visible = b.cityLights;
          nightKey = nextNight;
        }
      }
      dim.clear().rect(0, 0, width, height).fill({ color: 0x000000, alpha: b.dim });
    },
  };
}
