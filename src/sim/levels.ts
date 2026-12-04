// How each Resource is judged: ok, yellow or red (#105). These are game rules,
// so they live here once; the warnings, the status lines, the overlays and the
// inspector all ask them, so a reading can't count as low in one place and
// fine in another. How a level looks (colour, words) is the view's business.
import { AIR_LIMITS, SMOKE, PRESSURE_LIMITS, FOOD_LOW_ORBITS, TEMPERATURE_LIMITS, WATER_LOW_FRACTION } from "./content";

export type Level = "ok" | "yellow" | "red";

const RANK: Record<Level, number> = { ok: 0, yellow: 1, red: 2 };

/** The warning level of a reading where going above the limits is the danger. */
export function levelAbove(value: number, limits: { yellow: number; red: number }): Level {
  return value >= limits.red ? "red" : value >= limits.yellow ? "yellow" : "ok";
}

/** The warning level of a reading where falling below the limits is the danger. */
export function levelBelow(value: number, limits: { yellow: number; red: number }): Level {
  return value < limits.red ? "red" : value < limits.yellow ? "yellow" : "ok";
}

export const worseLevel = (a: Level, b: Level): Level => (RANK[b] > RANK[a] ? b : a);

/** Sorts levels most serious first. */
export const moreSeriousFirst = (a: Level, b: Level): number => RANK[b] - RANK[a];

/** A module's temperature, in °C: too hot is the danger. */
export const temperatureLevel = (celsius: number): Level => levelAbove(celsius, TEMPERATURE_LIMITS);

/** Oxygen, in kPa: too little is the danger. */
export const o2Level = (kPa: number): Level => levelBelow(kPa, AIR_LIMITS.o2);

/** Carbon dioxide, in kPa: too much is the danger. */
export const co2Level = (kPa: number): Level => levelAbove(kPa, AIR_LIMITS.co2);

/** Smoke, in g per m³ (#165): too much is the danger. */
export const smokeLevel = (gPerM3: number): Level => levelAbove(gPerM3, SMOKE);

/** Air pressure, in kPa (#155): too little is the danger. */
export const pressureLevel = (kPa: number): Level => levelBelow(kPa, PRESSURE_LIMITS);

/** A module's air: the worst of its two gases and, where known, its pressure. */
export const airLevel = (air: { o2: number; co2: number; pressure?: number; smoke?: number }): Level =>
  worseLevel(
    worseLevel(worseLevel(o2Level(air.o2), co2Level(air.co2)), air.pressure === undefined ? "ok" : pressureLevel(air.pressure)),
    air.smoke === undefined ? "ok" : smokeLevel(air.smoke),
  );

/** Water in a network's tanks, in kg: red when empty, yellow when low. */
export const waterLevel = (stored: number, capacity: number): Level =>
  stored <= 0 ? "red" : stored < capacity * WATER_LOW_FRACTION ? "yellow" : "ok";

/** Food in the cargo hold, in kg, against what the crew eat in an orbit: red when gone, yellow when it runs short. */
export const foodLevel = (food: number, perOrbit: number): Level => (food <= 0 ? "red" : food < perOrbit * FOOD_LOW_ORBITS ? "yellow" : "ok");

/** A module's power: red without it, yellow while some of what it needs is shed. */
export const powerLevel = (power: { powered: boolean; draw: number; demand: number }): Level =>
  !power.powered ? "red" : power.draw < power.demand ? "yellow" : "ok";
