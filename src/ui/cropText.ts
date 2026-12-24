// A Greenhouse's crop in words (#237), for the inspector.
import { type CropReading, crewFed } from "../sim";

const orbits = (n: number) => {
  const r = Math.max(0.1, Math.round(n * 10) / 10);
  return `${r} orbit${r === 1 ? "" : "s"}`;
};

/** The crop's state, its food, and why it's stopped if it is. */
export function cropLines(r: CropReading): { state: string; food: string; warn?: string } {
  const food = `${r.foodPerOrbit} kg of food an orbit, enough for about ${Math.round(crewFed(r.foodPerOrbit))} crew`;
  if (r.state === "stopped") {
    return {
      state: `Not growing: ${r.why}`,
      food,
      ...(r.orbitsToDie !== undefined ? { warn: `The crop dies in ${orbits(r.orbitsToDie)} unless it gets power and water.` } : {}),
    };
  }
  if (r.state === "growing") return { state: `Growing: ${Math.floor(r.progress * 100)}%, first food in ${orbits(r.orbitsToFood)}`, food };
  return { state: `Grown: next food in ${orbits(r.orbitsToFood)}`, food };
}
