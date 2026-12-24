// Wording shared by the panels: counts, and lengths of time in orbits.
import { TICKS_PER_ORBIT } from "../sim";

/** "1 module", "3 modules". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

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
