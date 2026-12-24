// What's behind the station in the Illustrated look (#267): Earth, the sun's
// light and the stars, from the orbit and the clock alone. Pure: no Pixi, so
// it's tested directly, and the drawing (backdropView.ts) only reads it.
//
// In low Earth orbit Earth fills the view, its limb near the top with stars
// beyond, and its surface drifts past once an orbit. Day turns to Eclipse as
// the line between day and night sweeps across the view, and the night side
// shows city lights. In geostationary orbit Earth is a whole, smaller disc
// that never moves; only the sunlit part of it turns with the day.
import { dayTicks, TICKS_PER_ORBIT, type OrbitType } from "../sim";

/** How much of an orbit the line between day and night takes to cross the view: at the start and the end of Eclipse. */
export const SWEEP = 0.05;

export interface Backdrop {
  orbit: OrbitType;
  earth:
    | {
        kind: "fills";
        /** Where the limb (Earth's edge) is, as a share of the view's height from the top. */
        limb: number;
        /** How far the surface has drifted, as a share of one turn (0 to 1), once an orbit. */
        drift: number;
      }
    | {
        kind: "disc";
        /** The disc's centre, as shares of the view's width and height, and its radius as a share of the shorter side. */
        x: number;
        y: number;
        radius: number;
        /** The angle (radians) the sun lights the disc from: half of it is lit. */
        sunAngle: number;
      };
  /**
   * The line between day and night across the view, as a share of its width
   * from the left, while it sweeps: night lies to its left. Null when the
   * whole view is day or night.
   */
  terminator: number | null;
  /** How much of the view is night (0 to 1). */
  night: number;
  /** City lights show on the night side. */
  cityLights: boolean;
  /** How far everything behind the station is dimmed (0 none, 1 black): always some, more in Eclipse. */
  dim: number;
  /** Orbits flown, with the share of this one: Earth turns about 23 degrees under the orbit each one, and the cloud drifts. */
  orbits: number;
  /** Thunderstorms over launch sites (#286): where, in degrees, and how built up, 0 to 1. */
  storms: SiteStorm[];
  /**
   * How much the stars show (#290), 0 to 1: none by day, when sunlit Earth
   * and the station outshine them; coming out over the first part of Eclipse,
   * as eyes adjust to the dark; and in geostationary orbit, always in
   * sunlight, only a little.
   */
  starlight: number;
}

export interface SiteStorm {
  latitude: number;
  longitude: number;
  strength: number;
}

/** Behind the station is always dimmed this much, so the station and its warnings stand out. */
export const DAY_DIM = 0.45;
/** And this much at the depth of Eclipse. */
export const ECLIPSE_DIM = 0.8;

/** How long into Eclipse the stars take to come out, as a share of an orbit: about 7 minutes. */
export const STARS_COME_OUT = 0.08;
/** In geostationary orbit's constant sunlight, only the brightest stars show, faintly. */
export const GEO_STARLIGHT = 0.3;

/** What's behind the station at this tick in this orbit, with any storms over launch sites. */
export function backdropOf(orbit: OrbitType, tick: number, storms: SiteStorm[] = []): Backdrop {
  const orbits = tick / TICKS_PER_ORBIT;
  const progress = (((tick % TICKS_PER_ORBIT) + TICKS_PER_ORBIT) % TICKS_PER_ORBIT) / TICKS_PER_ORBIT;
  // The day ends where the simulation says Eclipse begins.
  const day = dayTicks({ orbit }) / TICKS_PER_ORBIT;
  if (day >= 1) {
    return {
      orbit,
      earth: { kind: "disc", x: 0.66, y: 0.68, radius: 0.16, sunAngle: progress * Math.PI * 2 },
      terminator: null,
      night: 0,
      cityLights: false,
      dim: DAY_DIM,
      orbits,
      storms,
      starlight: GEO_STARLIGHT,
    };
  }
  // Night comes in from the left as Eclipse begins, and leaves by the left before the day does:
  // the view is wholly lit all through the day, and some of it is dark all through Eclipse.
  const night = nightShare(progress, day);
  const terminator = night > 0 && night < 1 ? night : null;
  return {
    orbit,
    earth: { kind: "fills", limb: 0.12, drift: progress },
    terminator,
    night,
    cityLights: night > 0,
    dim: DAY_DIM + (ECLIPSE_DIM - DAY_DIM) * night,
    orbits,
    storms,
    // At dawn they go with the dark itself, as the day sweeps back across the view.
    starlight: progress < day ? 0 : Math.min(1, (progress - day) / STARS_COME_OUT),
  };
}

/** How much of the view is night, given how far through the orbit it is and where the day ends. */
function nightShare(progress: number, dayEnds: number): number {
  if (progress < dayEnds) return 0;
  // Dusk: night spreads from the left, from the first tick of Eclipse. Dawn: it shrinks back to the left by the orbit's end.
  if (progress < dayEnds + SWEEP) return Math.max(1 / (SWEEP * TICKS_PER_ORBIT), (progress - dayEnds) / SWEEP);
  if (progress > 1 - SWEEP) return (1 - progress) / SWEEP;
  return 1;
}

/** The orbit's tilt to the equator, the ISS's. */
const INCLINATION = (51.6 * Math.PI) / 180;
/** How far Earth turns under the orbit each orbit: 92 minutes of its 1,436. */
const EARTH_TURN = (2 * Math.PI * 92) / 1436;
/** Where the first orbit crosses the equator, so the first view crosses land. */
const START_NODE = -0.087;

export type Vec3 = [number, number, number];

/** How high the station looks down from, in Earth radii: higher than a real station's 400 km, so the pictures stay sharp enough. */
export const ALTITUDE = 0.2;
/** Half the view's height, as the tangent of its angle: a 60 degree view. */
export const TAN_HALF = Math.tan(Math.PI / 6);
/** The longitude a geostationary station hangs over: the Atlantic, with Africa, Europe and the Americas in view. */
export const GEO_LONGITUDE = (-25 * Math.PI) / 180;
/**
 * How far Earth had turned against the stars at the start, in radians: the
 * sidereal time at longitude 0. Chosen so the nights show the winter sky:
 * Capella, Aldebaran, Bellatrix in Orion, and Dubhe in the Plough. (The orbit
 * holds still against the stars, so every night shows the same stretch of
 * sky; the station looks towards the orbit's pole, at declination +38, so the
 * far southern sky never shows.)
 */
export const SKY_START = (210 * Math.PI) / 180;

/** How far down the low Earth orbit view looks, in radians, so the limb sits this far down it (a share of its height). */
export function pitchFor(limb: number): number {
  const dip = Math.acos(1 / (1 + ALTITUDE));
  return dip - Math.atan((2 * limb - 1) * TAN_HALF);
}

/** How far Earth has turned against the stars, in radians, after this many orbits. In geostationary orbit an orbit is a day. */
export const skyAngle = (orbit: OrbitType, orbits: number): number => SKY_START + (orbit === "GEO" ? 2 * Math.PI : EARTH_TURN) * orbits;

/** Turns a direction on the turning Earth into the same direction against the stars, after this many orbits. */
function againstStars(v: Vec3, angle: number): Vec3 {
  return [v[0] * Math.cos(angle) - v[1] * Math.sin(angle), v[0] * Math.sin(angle) + v[1] * Math.cos(angle), v[2]];
}

/**
 * Low Earth orbit's frame against the stars (#290), in the sky's own
 * directions: x towards the March equinox, z the celestial pole. The orbit
 * holds still against the stars while Earth turns under it, so the sky turns
 * past the view once an orbit.
 */
export function skyFrame(orbits: number): { up: Vec3; along: Vec3; cross: Vec3 } {
  const f = orbitFrame(orbits);
  const angle = skyAngle("LEO", orbits);
  return { up: againstStars(f.up, angle), along: againstStars(f.along, angle), cross: againstStars(f.cross, angle) };
}

/**
 * In geostationary orbit, the station's frame against the stars: the way to
 * Earth's centre it looks, east to its right and north up. It turns with
 * Earth, once an orbit, which there is a day.
 */
export function geoSkyFrame(orbits: number): { look: Vec3; east: Vec3; north: Vec3 } {
  const angle = skyAngle("GEO", orbits) + GEO_LONGITUDE;
  return { look: [-Math.cos(angle), -Math.sin(angle), 0], east: [-Math.sin(angle), Math.cos(angle), 0], north: [0, 0, 1] };
}

/**
 * Low Earth orbit's frame on Earth as it has turned, after this many orbits:
 * the point below, the way along the orbit, and the way across it that the
 * station looks.
 */
export function orbitFrame(orbits: number): { up: Vec3; along: Vec3; cross: Vec3 } {
  const a = 2 * Math.PI * (orbits - Math.floor(orbits));
  const node = START_NODE - EARTH_TURN * orbits;
  // Tilted by the inclination about the x axis, then turned to the node about the pole.
  const tilt = (x: number, y: number): Vec3 => {
    const [tx, ty, tz] = [x, y * Math.cos(INCLINATION), y * Math.sin(INCLINATION)];
    return [tx * Math.cos(node) - ty * Math.sin(node), tx * Math.sin(node) + ty * Math.cos(node), tz];
  };
  const up = tilt(Math.cos(a), Math.sin(a));
  const along = tilt(-Math.sin(a), Math.cos(a));
  const cross: Vec3 = [up[1] * along[2] - up[2] * along[1], up[2] * along[0] - up[0] * along[2], up[0] * along[1] - up[1] * along[0]];
  return { up, along, cross };
}
