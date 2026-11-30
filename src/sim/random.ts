// Seeded random numbers for the campaign (ADR 0002: no unseeded randomness).
// The generator's whole state is one 32-bit number kept in the station, so
// saving it keeps a campaign deterministic across loads. Mulberry32.

/** The next number in [0, 1), and the state to draw the one after from. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}
