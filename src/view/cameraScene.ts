// What Camera mode's picture is set in: which place on Earth is under the station (#344), where the sun is
// (#345), how the stars look (#346) and who is outside (#347). It starts as things really are, and the player can change it for the picture only: it's never saved. Pure: each change gives
// a new scene, and the drawing (cameraView.ts) only reads it.
import { dayTicks, TICKS_PER_ORBIT, type OrbitType, type Station } from "../sim";
import { backdropOf, GEO_LONGITUDE, GEO_STARLIGHT, orbitFrame, skyAngle, SWEEP, type Vec3 } from "./backdrop";
import type { Astronaut } from "./cameraAstronauts";
import type { Viewpoint } from "./viewpoint";

/**
 * Earth's radius and how far below its surface is, against the room the camera has under the station. In low
 * Earth orbit, big enough that the horizon curves gently; in geostationary orbit, as small as it really looks.
 */
export const EARTH: Record<OrbitType, { radius: number; down: number }> = { LEO: { radius: 9, down: 1 }, GEO: { radius: 4, down: 4 * 5.61 } };

export interface CameraScene {
  orbit: OrbitType;
  /**
   * The way up from the place below, and the way across the grid to the right there, both in Earth's own
   * directions: z is its north pole, and x leaves it at longitude 0 on the equator.
   */
  earth: { up: Vec3; along: Vec3 };
  /** A named place, "here" for the station's real one, or null for anywhere else it's been turned to. */
  place: PlaceId | "here" | null;
  sun: Sun;
  stars: Stars;
  /** How far Earth has turned against the stars, in radians: the stars are where they'd really be over the place below. */
  sky: number;
  astronauts: Astronaut[];
  /** The dark line round everything, as in the game: off for a more realistic look. */
  outlines: boolean;
  /** The astronaut the controls are for, marked in the picture. */
  chosen: number | null;
}

export interface Stars {
  /** How bright, 0 to 2, or null for as bright as they'd really be in this light. */
  brightness: number | null;
  /** How strong the nebula is, 0 to 1: there's none in the real sky. */
  nebula: number;
  /** The nebula's colour, 0 to 1 round the colours. */
  hue: number;
}
/** The stars as they really are. */
export const REAL_STARS: Stars = { brightness: null, nebula: 0, hue: 0.62 };
/** And far more of them than there really is. */
export const VIVID_STARS: Stars = { brightness: 1.5, nebula: 0.75, hue: 0.62 };

export interface Sun {
  /** How high it is over the station's horizon, in radians: below 0, it's low enough to set behind Earth. */
  height: number;
  /** Which way round it is, in radians, as the camera's is measured: 0 is down the grid, and a quarter turn is to its right. */
  round: number;
}

export type PlaceId = keyof typeof PLACES;
/** Named places to jump to, each with the middle of what's worth seeing there, in degrees. North is up the grid. */
export const PLACES = {
  amazon: { name: "Amazon", latitude: -3, longitude: -60 },
  "british-isles": { name: "British Isles", latitude: 53.5, longitude: -4 },
  "cape-town": { name: "Cape of Good Hope", latitude: -33.5, longitude: 20 },
  florida: { name: "Florida", latitude: 27, longitude: -81 },
  "great-barrier-reef": { name: "Great Barrier Reef", latitude: -18, longitude: 147 },
  himalaya: { name: "Himalaya", latitude: 29, longitude: 86 },
  italy: { name: "Italy", latitude: 41, longitude: 14 },
  japan: { name: "Japan", latitude: 36, longitude: 138 },
  "new-york": { name: "New York", latitude: 41, longitude: -74 },
  nile: { name: "Nile delta", latitude: 29.5, longitude: 31 },
  patagonia: { name: "Patagonia", latitude: -48, longitude: -71 },
  sahara: { name: "Sahara", latitude: 23, longitude: 8 },
} as const;

const { cos, sin } = Math;
export const crossOf = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: Vec3, b: Vec3, p: number, q: number): Vec3 => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];

/** Over a place, with east to the right of the grid. */
function over(latitude: number, longitude: number): CameraScene["earth"] {
  return { up: [cos(latitude) * cos(longitude), cos(latitude) * sin(longitude), sin(latitude)], along: [-sin(longitude), cos(longitude), 0] };
}

/** Where the station really is, facing the way it really does: along its orbit to the right of the grid, as in the game's view. */
function here(station: Pick<Station, "orbit" | "tick">): CameraScene["earth"] {
  if (station.orbit === "GEO") return over(0, GEO_LONGITUDE);
  const { up, along } = orbitFrame(station.tick / TICKS_PER_ORBIT);
  return { up, along };
}

/** The scene camera mode opens on: the station's real place and light. */
export const firstScene = (station: Pick<Station, "orbit" | "tick">): CameraScene => ({ orbit: station.orbit, earth: here(station), place: "here", sun: sunNow(station), stars: REAL_STARS, sky: skyAngle(station.orbit, station.tick / TICKS_PER_ORBIT), astronauts: [], outlines: true, chosen: null });

const DEGREE = Math.PI / 180;
const between = (from: number, to: number, share: number) => from + (to - from) * share;
/** 0 below `from`, 1 above `to`, and smoothly between. */
const rising = (from: number, to: number, n: number): number => {
  const t = Math.min(1, Math.max(0, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Over the camera's first shoulder, so that shadows show the station's shape. */
const SHOULDER = 0.91;

/** The sun as the game's own view has it now: high at the middle of the day, and set all through Eclipse. */
export function sunNow({ orbit, tick }: Pick<Station, "orbit" | "tick">): Sun {
  const { earth, night } = backdropOf(orbit, tick);
  // In geostationary orbit it goes round Earth's disc once a day, lighting half of it.
  if (earth.kind === "disc") return { height: Math.asin(0.12), round: wholeTurn(Math.atan2(cos(earth.sunAngle), sin(earth.sunAngle))) };
  const progress = (tick % TICKS_PER_ORBIT) / TICKS_PER_ORBIT;
  const day = dayTicks({ orbit }) / TICKS_PER_ORBIT;
  // By the time the view is all night, it's well behind Earth.
  const [low, set] = [8 * DEGREE, -36 * DEGREE];
  if (progress < day) return { height: low + 52 * DEGREE * sin((Math.PI * progress) / day), round: SHOULDER };
  if (night < 1) return { height: between(low, set, night), round: SHOULDER };
  return { height: set - 20 * DEGREE * sin((Math.PI * (progress - day - SWEEP)) / (1 - day - 2 * SWEEP)), round: SHOULDER };
}

/** How far below level Earth's edge is, seen from the station: where the sun sets. */
export const dipOf = (orbit: OrbitType): number => Math.acos(EARTH[orbit].radius / (EARTH[orbit].radius + EARTH[orbit].down));

export type Mood = "now" | "midday" | "sunrise" | "night";
/** The sun for a mood, for a camera looking from `round`. */
export function litFor(mood: Mood, station: Pick<Station, "orbit" | "tick">, round: number): Sun {
  if (mood === "now") return sunNow(station);
  if (mood === "midday") return { height: 55 * DEGREE, round: SHOULDER };
  const far = station.orbit === "GEO";
  // Coming up from behind Earth: to the left, so that it lights the station from the side.
  if (mood === "sunrise") return { height: far ? 5 * DEGREE - dipOf("GEO") : -12 * DEGREE, round: wholeTurn(round + Math.PI + (far ? -0.5 : 1.2)) };
  return { height: far ? -Math.PI / 2 : -52 * DEGREE, round: SHOULDER };
}
const wholeTurn = (angle: number): number => ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/** The way to the sun: x across the grid, y up, z down it. */
export const sunward = ({ height, round }: Sun): Vec3 => [cos(height) * sin(round), sin(height), cos(height) * cos(round)];

/** The light at the station: how much of the sun gets past Earth, how warm its air makes it, and how dark the ground below is; each 0 to 1. */
export function lightAt({ orbit, sun }: Pick<CameraScene, "orbit" | "sun">): { sunlight: number; warmth: number; dark: number } {
  const clear = sun.height + dipOf(orbit);
  return { sunlight: rising(-1 * DEGREE, 6 * DEGREE, clear), warmth: 1 - rising(0, 50 * DEGREE, clear), dark: 1 - rising(-5 * DEGREE, 25 * DEGREE, orbit === "GEO" ? clear : sun.height) };
}

/** How far down the picture a named place comes, from its middle, in radians: under the station, not behind it. */
const UNDER = 0.2;

/** How far round Earth the ground the camera looks at is from the place right below, in radians. */
export function aheadOf(orbit: OrbitType, above: number): number {
  const { radius, down } = EARTH[orbit];
  const far = (radius + down) / radius;
  // No nearer the horizon than still shows it well.
  const steep = Math.min(Math.PI / 2, Math.max(above + UNDER, Math.acos(1 / far) + 0.12));
  const fromDown = Math.PI / 2 - steep;
  return Math.asin(Math.min(1, Math.sin(fromDown) * far)) - fromDown;
}

/** Goes to a named place, putting it where the camera looks down on it, or back to the station's real one. */
export function wentTo(scene: CameraScene, place: PlaceId | "here", station: Pick<Station, "orbit" | "tick">, from: Pick<Viewpoint, "round" | "above">): CameraScene {
  if (place === "here") return { ...scene, earth: here(station), place };
  const { latitude, longitude } = PLACES[place];
  // All of a far-off Earth can be seen at once.
  const back = scene.orbit === "GEO" ? 0 : aheadOf(scene.orbit, from.above);
  return { ...scene, earth: stepped(over((latitude * Math.PI) / 180, (longitude * Math.PI) / 180), back * sin(from.round), -back * cos(from.round)), place };
}

/** How far across Earth a drag over the whole height of the picture goes, in radians: a far-off Earth turns faster. */
const ACROSS = { LEO: 0.16, GEO: 1.8 };

/**
 * Turns Earth under the station, so that its surface moves right and up in the picture by these shares of its
 * height, for a camera looking from `round`.
 */
export function earthTurned(scene: CameraScene, right: number, up: number, round: number): CameraScene {
  const reach = ACROSS[scene.orbit];
  // The surface going one way is the station going the other: across the grid, then up it.
  const x = -(right * cos(round) - up * sin(round)) * reach;
  const y = -(right * sin(round) + up * cos(round)) * reach;
  return { ...scene, earth: stepped(scene.earth, x, y), place: null };
}

/** Moves the station over Earth, along the grid and then up it, in radians. */
function stepped({ up: away, along }: CameraScene["earth"], x: number, y: number): CameraScene["earth"] {
  const north = crossOf(away, along);
  // Each turns two of the three ways and leaves the third.
  const up1 = mix(away, along, cos(x), sin(x));
  const along1 = mix(along, away, cos(x), -sin(x));
  const up2 = mix(up1, north, cos(y), sin(y));
  return { up: tidy(up2), along: tidy(along1) };
}
/** Keeps a direction's length at 1, however many turns it's been through. */
const tidy = (v: Vec3): Vec3 => mix(v, v, 1 / Math.hypot(...v), 0);

/** The place below, in degrees. */
export const placeBelow = ({ earth: { up } }: Pick<CameraScene, "earth">): { latitude: number; longitude: number } => ({
  latitude: (Math.asin(Math.max(-1, Math.min(1, up[2]))) * 180) / Math.PI,
  longitude: (Math.atan2(up[1], up[0]) * 180) / Math.PI,
});

/** How brightly the stars show, 0 to 2: as the player set them, or by day hardly at all, when the sunlit station outshines them. */
export function starlight(scene: Pick<CameraScene, "orbit" | "sun" | "stars">): number {
  if (scene.stars.brightness !== null) return Math.min(2, Math.max(0, scene.stars.brightness));
  const least = scene.orbit === "GEO" ? GEO_STARLIGHT : 0;
  return least + (1 - least) * (1 - lightAt(scene).sunlight);
}
