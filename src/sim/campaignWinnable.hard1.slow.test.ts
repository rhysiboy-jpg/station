// The campaign played on Hard, seed 1 (#244): see campaignWinnable.testkit.ts. Won, but its Free play (#258) doesn't
// last: about 75 orbits in, a debris season's leaks outrun its spare parts and money, and it is abandoned for air pressure.
import { playthroughOn } from "./campaignWinnable.testkit";

playthroughOn(1, "hard", true, "LEO", false);
