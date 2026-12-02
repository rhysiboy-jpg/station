// The Power chip's charge bar and the shedding floors' labels (#119). The
// chip's number (the net gain or draw) stays clear; the batteries' charge is a
// thin bar under it, coloured by how much the low charge has shed. The floors
// themselves are labelled in the power detail. Pure: no DOM, so it's tested directly.
import { BATTERY_FLOORS, type Priority } from "../sim";
import { TIER_NAMES } from "./statusLines";

export interface PowerGauge {
  /** Stored over capacity, 0 to 1; null without batteries. */
  charge: number | null;
  /** Yellow while science, comms or cooling are shed; red once water or more are. */
  level: "good" | "warn" | "bad";
  /** How many tiers the charge has fallen below. */
  shed: number;
  title: string;
}

/** The floors above empty, highest first. */
const FLOORS = (Object.entries(BATTERY_FLOORS) as [string, number][])
  .filter(([, at]) => at > 0)
  .map(([tier, at]) => ({ tier: Number(tier) as Priority, at }))
  .sort((a, b) => b.at - a.at);

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function powerGauge(battery: { stored: number; capacity: number }): PowerGauge {
  if (battery.capacity <= 0) return { charge: null, level: "good", shed: 0, title: "No batteries." };
  const charge = battery.stored / battery.capacity;
  const off = FLOORS.filter((f) => charge < f.at);
  const worst = off.at(-1)?.tier;
  const level = worst === undefined ? "good" : worst <= 2 ? "bad" : "warn";
  const percent = Math.round(charge * 100);
  const title = off.length === 0 ? `Batteries at ${percent}%: nothing shed.` : `Batteries at ${percent}%: ${off.map((f) => lower(TIER_NAMES[f.tier])).join(", ")} off.`;
  return { charge, level, shed: off.length, title };
}

/** Each shedding floor, highest first, with what goes off below it. */
export function floorLabels(): { at: number; text: string }[] {
  return FLOORS.map((f) => ({ at: f.at, text: `Below ${Math.round(f.at * 100)}%: ${lower(TIER_NAMES[f.tier])} off` }));
}
