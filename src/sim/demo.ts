// What the free demo has of the game (#414): a campaign's first chapters, in low Earth orbit. Chapters run from one into
// the next, so the demo ends at the first tick of the chapter after its last: a game saved there is already where the
// full game goes on. Nothing in the simulation runs differently; the demo only stops there (ui/demo.ts).
import { CHAPTERS, type OrbitType } from "./content";

/** How many chapters the demo plays. */
export const DEMO_CHAPTERS = 2;

/** The chapters that are only in the full game, in order. */
export const chaptersAfterDemo = () => CHAPTERS.slice(DEMO_CHAPTERS);

/** What of a game decides whether the demo plays it: a station and its summary can both say. */
export interface DemoAsks {
  campaign: { chapter: number; complete?: unknown } | null;
  orbitType: OrbitType;
}

/** Why the demo doesn't play a game: it's a Sandbox, in another orbit, or past the demo's end. Null if it does. */
export function outsideDemo({ campaign, orbitType }: DemoAsks): "sandbox" | "orbit" | "end" | null {
  if (!campaign) return "sandbox";
  if (campaign.chapter > DEMO_CHAPTERS || campaign.complete) return "end";
  return orbitType === "LEO" ? null : "orbit";
}
