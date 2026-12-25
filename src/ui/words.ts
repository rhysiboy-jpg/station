// Wording shared by the panels: counts, money, orbits, and lengths of time in orbits.
import { TICKS_PER_ORBIT } from "../sim";

/** "1 module", "3 modules". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Words with a capital to start. */
export const upper = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** Words without a capital to start, to follow others in a line. */
export const lower = (words: string): string => words.charAt(0).toLowerCase() + words.slice(1);

/** Money in $M: "$12.0M", "−$3.5M" for a debt. */
export const money = (m: number): string => `${m < 0 ? "−" : ""}$${Math.abs(m).toFixed(1)}M`;

/** Money gained or lost: "+$12.0M", "−$3.5M". */
export const moneyChange = (m: number): string => `${m < 0 ? "" : "+"}${money(m)}`;

/** The orbit a tick is in, as the player counts them: from 1. */
export const orbitAt = (tick: number): number => Math.floor(tick / TICKS_PER_ORBIT) + 1;

/** Orbits still to wait, to a tenth: "2.5 orbits". Never none, as it's still to come. */
export const orbitsLeft = (orbits: number): string => plural(Math.max(0.1, Math.round(orbits * 10) / 10), "orbit");

const SHARES: [number, string][] = [
  [0.1, "a tenth of an orbit"],
  [0.2, "a fifth of an orbit"],
  [0.25, "a quarter orbit"],
  [1 / 3, "a third of an orbit"],
  [0.5, "half an orbit"],
  [0.75, "three quarters of an orbit"],
];

/** A length of time as a share of an orbit: "a quarter orbit", "half an orbit", "2 orbits". */
export function orbitsLong(ticks: number): string {
  const orbits = ticks / TICKS_PER_ORBIT;
  const share = SHARES.find(([n]) => Math.abs(n - orbits) < 0.005);
  return share ? share[1] : plural(Math.round(orbits * 10) / 10, "orbit");
}
