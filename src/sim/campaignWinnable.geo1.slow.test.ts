// The campaign played in geostationary orbit on Standard, seed 1 (#245): see campaignWinnable.testkit.ts. Not won:
// it runs out of time in chapter 6, with no Workshop and no spare parts left to patch its holed Greenhouse.
// Geostationary is won on seeds 2 and 3; this file records how far seed 1 gets.
import { playthroughOn } from "./campaignWinnable.testkit";

playthroughOn(1, "standard", false, "GEO");
