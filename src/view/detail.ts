// How much the Illustrated look draws at each zoom (#273). Pure: no Pixi.

/**
 * - `far`: silhouettes, colours, damage and warning rings.
 * - `middle`: what's in each module, equipment, crew and names.
 * - `near`: panel lines, the glow of windows, and the lights on racks too.
 */
export type Detail = "far" | "middle" | "near";

/** At this zoom and below, modules are too small for names or crew: labels are gone by here too. */
export const FAR_ZOOM = 0.5;
/** From this zoom, the scale the station is drawn at, lines a pixel wide show. */
export const NEAR_ZOOM = 1;

export const detailAt = (zoom: number): Detail => (zoom <= FAR_ZOOM ? "far" : zoom < NEAR_ZOOM ? "middle" : "near");
