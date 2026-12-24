// The campaign played in geostationary orbit on Standard, seed 1 (#245): see campaignWinnable.testkit.ts. Not won:
// it leaves chapter 4 short of money and interest, and is abandoned in chapter 6 when debris holes its Greenhouse and CO2 builds up.
// Geostationary is won on seeds 2 and 3; this file records how far seed 1 gets.
import { playthroughOn } from "./campaignWinnable.testkit";

playthroughOn(1, "standard", false, "GEO");
