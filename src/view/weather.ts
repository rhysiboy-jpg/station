// Earth's weather behind the station (#285): the prevailing winds that drift
// the cloud. Pure, so it's tested directly, and the globe's shader
// (backdropView.ts) only draws it. It's for the look alone: nothing in the
// game reads it.

/**
 * The prevailing wind at a latitude (degrees), in degrees of longitude an orbit:
 * negative westward. The trade winds blow west in the tropics, the westerlies
 * east at mid-latitudes, faster, and the polar easterlies west again. An orbit
 * is 92 minutes, so 0.35 degrees an orbit is about 6 m/s at the equator.
 */
export const WIND = { trades: -0.35, westerlies: 0.7, polar: -0.15 } as const;

export function windAt(latitude: number): number {
  const l = Math.abs(latitude);
  return WIND.trades * Math.exp(-((latitude / 18) ** 2)) + WIND.westerlies * Math.exp(-(((l - 48) / 12) ** 2)) + WIND.polar * Math.exp(-(((l - 75) / 8) ** 2));
}

/**
 * The cloud map is drawn twice, each copy drifting for this many orbits while
 * it fades in and out, and back home when it shows most: so clouds move with
 * the wind but the world's cloud patterns stay where they are.
 */
export const DRIFT_ORBITS = 8;
