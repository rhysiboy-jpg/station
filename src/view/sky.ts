// The night sky beyond Earth (#290): the real stars, from the Yale Bright
// Star Catalogue, where they'd be seen from the station now. Pure, like
// backdrop.ts: it says where each star is in the view and how bright, and
// backdropView.ts only draws them.
//
// By day there are none: sunlit Earth and the station outshine them, as in
// photos from the ISS. At night they come out, fixed to the sky, so they turn
// past the view once an orbit with the ground below; towards the limb they
// dim and redden, setting into the air. In geostationary orbit, always in
// sunlight, only the brightest show, faintly.
import catalogue from "../assets/earth/stars.json";
import { ALTITUDE, geoSkyFrame, pitchFor, skyFrame, TAN_HALF, type Backdrop, type Vec3 } from "./backdrop";

/** A star of the catalogue: its direction against the sky, magnitude, and colour. */
export interface CatalogueStar {
  at: Vec3;
  magnitude: number;
  colour: Vec3;
}

/** A star in the view, in pixels from its top left. */
export interface ViewStar {
  x: number;
  y: number;
  /** How bright, 0 to 1 or a little more for the brightest. */
  brightness: number;
  colour: Vec3;
}

/** The faintest stars shown at night: the catalogue's file stops here too. */
export const FAINTEST = 6;
/** The faintest shown in geostationary orbit's sunlight: a handful of the brightest. */
export const FAINTEST_IN_SUNLIGHT = 1;
/** How bright a star of magnitude 0 is drawn; each magnitude fainter is drawn 1.8 times dimmer: gentler than the 2.5 times in light, as the eye sees them. */
const ZERO_MAGNITUDE = 1.1;

/**
 * A star's colour from its temperature (kelvin): red below about 4,000,
 * white near the sun's 5,800, blue-white above. Softened, as the eye sees
 * them: stars are pale colours, not saturated ones.
 */
export function starColour(kelvin: number): Vec3 {
  const t = kelvin / 100;
  const r = t <= 66 ? 1 : Math.min(1, 1.293 * Math.pow(t - 60, -0.1332));
  const g = t <= 66 ? Math.min(1, Math.max(0, 0.3901 * Math.log(t) - 0.6318)) : Math.min(1, 1.1298 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 1 : t <= 19 ? 0 : Math.min(1, Math.max(0, 0.5432 * Math.log(t - 10) - 1.1963));
  const soften = (c: number) => 0.35 + 0.65 * c;
  return [soften(r), soften(g), soften(b)];
}

let stars: CatalogueStar[] | null = null;

/** The catalogue, brightest first: right ascension and declination in hundredths of a degree, magnitude in tenths, temperature in hundreds of kelvin. */
export function catalogueStars(): CatalogueStar[] {
  if (stars) return stars;
  const raw = catalogue as number[];
  stars = [];
  for (let i = 0; i < raw.length; i += 4) {
    const ra = (raw[i]! / 100) * (Math.PI / 180);
    const dec = (raw[i + 1]! / 100) * (Math.PI / 180);
    stars.push({
      at: [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)],
      magnitude: raw[i + 2]! / 10,
      colour: starColour(raw[i + 3]! * 100),
    });
  }
  return stars;
}

/** How bright a star of this magnitude is drawn, before the night and the air dim it. */
export const brightnessOf = (magnitude: number): number => ZERO_MAGNITUDE * Math.pow(10, -0.25 * magnitude);

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The line between day and night across the low Earth orbit view: the shader's litAt, at a point given as shares of the view. */
export function litAt(night: number, x: number, y: number): number {
  if (night <= 0) return 1;
  if (night >= 1) return 0;
  const twilight = 0.12;
  const edge = night * (1 + 2 * twilight) - twilight;
  const t = Math.min(1, Math.max(0, (x + (y - 0.5) * 0.08 - (edge - twilight)) / (2 * twilight)));
  return t * t * (3 - 2 * t);
}

/**
 * A star setting into the air: how much of its light gets through, and the
 * tint the air gives it, when the line of sight to it passes this close to
 * the ground (in Earth radii). The lower, the dimmer and the redder.
 */
export function throughAir(closest: number): { light: number; tint: Vec3 } {
  const air = Math.exp(-Math.max(closest, 0) / 0.03);
  return { light: 1 - 0.9 * air, tint: [1, 1 - 0.35 * air, 1 - 0.65 * air] };
}

/** The stars in the view now, on a screen this size. */
export function starsInView(b: Backdrop, width: number, height: number): ViewStar[] {
  if (b.starlight <= 0) return [];
  return b.earth.kind === "fills" ? lowOrbitStars(b, b.earth.limb, width, height) : geoStars(b, width, height);
}

function lowOrbitStars(b: Backdrop, limb: number, width: number, height: number): ViewStar[] {
  const { up, along, cross } = skyFrame(b.orbits);
  const pitch = pitchFor(limb);
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const aspect = width / height;
  const eye = 1 + ALTITUDE;
  const shown: ViewStar[] = [];
  for (const star of catalogueStars()) {
    if (star.magnitude > FAINTEST) break;
    // The star's direction in the view's frame: along, across (where the station looks) and up.
    const x = dot(star.at, along);
    const y = dot(star.at, cross);
    const z = dot(star.at, up);
    const forward = y * cp - z * sp;
    if (forward <= 0) continue;
    const sx = (x / forward / TAN_HALF / aspect + 1) / 2;
    const sy = ((-y * sp - z * cp) / forward / TAN_HALF + 1) / 2;
    if (sx < 0 || sx > 1 || sy < 0 || sy > 1) continue;
    // Behind Earth, or how close to it the line of sight passes: the shader's air.
    const along0 = eye * z;
    if (along0 < 0 && along0 * along0 - (eye * eye - 1) > 0) continue;
    const closest = along0 < 0 ? Math.sqrt(eye * eye - along0 * along0) - 1 : eye - 1;
    const dark = 1 - litAt(b.night, sx, sy);
    const air = throughAir(closest);
    const brightness = brightnessOf(star.magnitude) * b.starlight * dark * air.light;
    if (brightness < 0.02) continue;
    const c = star.colour;
    shown.push({ x: sx * width, y: sy * height, brightness, colour: [c[0] * air.tint[0], c[1] * air.tint[1], c[2] * air.tint[2]] });
  }
  return shown;
}

function geoStars(b: Backdrop, width: number, height: number): ViewStar[] {
  if (b.earth.kind !== "disc") return [];
  const { look, east, north } = geoSkyFrame(b.orbits);
  const radius = b.earth.radius * Math.min(width, height);
  // Earth's disc is about 8.7 degrees in radius from geostationary orbit.
  const scale = radius / Math.tan(Math.asin(1 / 6.62));
  const [cx, cy] = [b.earth.x * width, b.earth.y * height];
  const shown: ViewStar[] = [];
  for (const star of catalogueStars()) {
    if (star.magnitude > FAINTEST_IN_SUNLIGHT) break;
    const forward = dot(star.at, look);
    if (forward <= 0) continue;
    const x = cx + (dot(star.at, east) / forward) * scale;
    const y = cy - (dot(star.at, north) / forward) * scale;
    if (x < 0 || x > width || y < 0 || y > height) continue;
    if (Math.hypot(x - cx, y - cy) < radius * 1.08) continue;
    shown.push({ x, y, brightness: brightnessOf(star.magnitude) * b.starlight, colour: star.colour });
  }
  return shown;
}

/**
 * The Milky Way's plane against the sky, for the shader: the galactic north
 * pole, and the way to the galaxy's centre, in the sky's directions.
 */
const towards = (raDegrees: number, decDegrees: number): Vec3 => {
  const [ra, dec] = [(raDegrees * Math.PI) / 180, (decDegrees * Math.PI) / 180];
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
};
export const GALACTIC_POLE = towards(192.86, 27.13);
export const GALACTIC_CENTRE = towards(266.4, -28.94);
