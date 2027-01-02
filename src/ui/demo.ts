// The free demo (#414): the same game, built with `--mode demo`, that stops after the chapters the simulation says it
// has (sim/demo.ts). In the full game none of it happens. Pure: demoOver.ts puts the demo's end on the page.
import { outsideDemo, type DemoAsks, type Station } from "../sim";

/** Whether this build is the demo. */
export const DEMO = import.meta.env.MODE === "demo";

/** The full game's page on Steam, for the demo's end to lead to. Until there is one the demo only says it's coming. */
export const STORE_PAGE: string | null = null;

const WHY = {
  sandbox: "The Sandbox is in the full game.",
  orbit: "Geostationary orbit is in the full game.",
  end: "This game is past the end of the demo. It carries on in the full game.",
};

/** Why this build doesn't play a game, in words; null if it does, as the full game always does. */
export function notInDemo(game: DemoAsks, demo = DEMO): string | null {
  const why = demo ? outsideDemo(game) : null;
  return why && WHY[why];
}

/** Whether the demo has nothing more of this station to play: no time passes on it. */
export const demoOver = (station: Station, demo = DEMO): boolean => demo && outsideDemo({ campaign: station.campaign, orbitType: station.orbit }) !== null;
