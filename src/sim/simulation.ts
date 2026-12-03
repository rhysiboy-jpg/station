// Advancing the simulation tick by tick.
import { settleCampaign } from "./campaign";
import { stepChallenge } from "./challenge";
import { stepData } from "./data";
import { stepFailure } from "./failure";
import { stepHeat } from "./heat";
import { stepLifeSupport } from "./lifeSupport";
import { stepPressure } from "./leaks";
import { powerReport, stepPower } from "./power";
import type { Station } from "./station";

/** Runs the simulation forward by a whole number of ticks. Never mutates. */
export function advance(station: Station, ticks: number): Station {
  let current = station;
  for (let i = 0; i < ticks; i++) current = step(current);
  return current;
}

/** Every system reads the same starting state and power verdict, so their order doesn't matter. The campaign then settles. */
function step(station: Station): Station {
  const power = powerReport(station, false);
  const next: Station = {
    ...station,
    ...stepPower(station),
    ...stepLifeSupport(station, power),
    ...stepPressure(station),
    ...stepHeat(station, power),
    ...stepData(station, power),
    ...stepFailure(station, power),
    ...stepChallenge(station, power),
    tick: station.tick + 1,
  };
  // The campaign settles last: it reacts to what this tick changed.
  return settleCampaign(station, next, power);
}
