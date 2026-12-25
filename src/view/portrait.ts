// The picture behind the Title screen (#356): the player's own station at its best, with Earth in daylight below.
// What it shows and where it goes. Pure: no Pixi, so it's tested directly; portraitView.ts draws it.
import { TICKS_PER_ORBIT, type OrbitType, type Station } from "../sim";
import { DAY_DIM, type Backdrop, backdropOf } from "./backdrop";

/** A part of the screen, or of what's drawn, in pixels. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The station as its portrait shows it: whole, in good order and in the light, its panels to the sun. What's on its way
 * in has docked, and nothing burns, leaks or lies damaged. The game itself is untouched, and goes on as it was left.
 */
export const portraitOf = (station: Station): Station => ({
  ...station,
  tick: station.tick - (station.tick % TICKS_PER_ORBIT),
  modules: station.modules.map(({ attachment: _onItsWay, ...module }) => module),
  damaged: [],
  fires: [],
  leaks: [],
});

/** Orbits that Earth turns by behind the portrait each second: a quarter of what it does during play at 1×. */
export const DRIFT = 1 / 480;

/** Earth in broad day, as it is where the station was left and however far it has drifted since. */
export function portraitBackdrop(orbit: OrbitType, tick: number, drifted: number): Backdrop {
  const now = backdropOf(orbit, tick + drifted * TICKS_PER_ORBIT);
  return { ...now, night: 0, terminator: null, cityLights: false, dim: DAY_DIM, starlight: now.earth.kind === "disc" ? now.starlight : 0 };
}

/** The closest a small station is shown: any closer and it would look like a drawing of parts, not a station in space. */
export const PORTRAIT_ZOOM_MAX = 1.6;

/** How big a drawing is shown, and where its own (0, 0) goes. */
export interface Framed {
  zoom: number;
  x: number;
  y: number;
}

/** Puts the middle of what's drawn at the middle of its room, at this zoom. */
const centred = (drawn: Area, room: Area, zoom: number): Framed => ({
  zoom,
  x: Math.round((room.left + room.right) / 2 - ((drawn.left + drawn.right) / 2) * zoom),
  y: Math.round((room.top + room.bottom) / 2 - ((drawn.top + drawn.bottom) / 2) * zoom),
});

/** The zoom that just fits it all in this much room. */
const fits = (drawn: Area, width: number, height: number): number =>
  Math.min(Math.max(1, width) / Math.max(1, drawn.right - drawn.left), Math.max(1, height) / Math.max(1, drawn.bottom - drawn.top));

/** Fits what's drawn into its room on the screen, in the middle of it. */
export const framed = (drawn: Area, room: Area): Framed => centred(drawn, room, Math.min(PORTRAIT_ZOOM_MAX, fits(drawn, room.right - room.left, room.bottom - room.top)));

/** On a card's picture a station is never shown smaller than this, so that it can be made out: the edges cut off the rest. */
export const STILL_ZOOM_MIN = 0.5;

/** Frames what's drawn for a card's picture, this many pixels across and down, with a little room round it. */
export function cropped(drawn: Area, width: number, height: number): Framed {
  const zoom = Math.max(STILL_ZOOM_MIN, Math.min(PORTRAIT_ZOOM_MAX, fits(drawn, width * 0.92, height * 0.88)));
  return centred(drawn, { left: 0, top: 0, right: width, bottom: height }, zoom);
}
