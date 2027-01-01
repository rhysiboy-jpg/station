// What the Load game screen says of a saved game (#357): where it can start from, what to know before it does, and what
// starting there would lose; and what This game says of the one being played (#360). Pure: tested directly;
// loadScreen.ts and pauseScreens.ts put it on the page.
import { canExport, keepsOneSave, type StationSummary } from "../sim";
import { type EarlierPoint, ORBITS_KEPT, type SavedGame } from "./savedGames";
import type { Question } from "./dialogs";

const ONE_SAVE = "One save, overwritten as you play: there's nothing earlier to go back to.";
const EXPORT_LATER = "Export opens once the campaign is complete.";

/** Where a saved game starts from to begin with: its latest save, or if that can't be read, the last Earlier point. */
export function firstPoint(game: SavedGame, points: EarlierPoint[]): EarlierPoint | "latest" | null {
  if (!game.unreadable) return "latest";
  return points.at(-1) ?? null;
}

/** What to know about a game before opening it, if there's anything. */
export function gameNote(game: SavedGame, points: EarlierPoint[]): string {
  if (game.unreadable) return `Its latest save can't be read by this version of the game. ${points.length > 0 ? "It can still start from an Earlier point." : "It's kept in case a later version can."}`;
  if (game.abandoned) return `The crew left on orbit ${game.orbit}. You can look at what went wrong${points.length > 0 ? ", or go back to an Earlier point" : ""}.`;
  if (keepsOneSave(game)) return canExport(game) ? ONE_SAVE : `${ONE_SAVE} ${EXPORT_LATER}`;
  return "";
}

/** What to ask before starting from an Earlier point, if anything is lost by it: a game that's over has nothing to lose. */
export function goingBack(game: StationSummary & { unreadable?: true }, point: EarlierPoint): Question | null {
  if (game.unreadable || game.abandoned) return null;
  return {
    title: `Go back to ${point.kind === "chapter" ? `the start of chapter ${point.number}` : `orbit ${point.number}`}?`,
    text: `${game.mission.name} plays on from there, and its latest save, on orbit ${game.orbit}, is replaced.`,
    yes: "Go back",
    no: "Cancel",
  };
}

/** What to ask before deleting a game. */
export const deleting = (game: SavedGame, points: EarlierPoint[]): Question => ({
  title: `Delete ${game.mission.name}?`,
  text: `This can't be undone. ${points.length > 0 ? "Its Earlier points go too. " : ""}${canExport(game) && !game.unreadable ? "To keep a copy, export it first." : ""}`.trim(),
  yes: "Delete",
  no: "Keep it",
});

/** What This game is for in the game being played, as the Pause screen says it: only what there is. */
export function thisGameHolds(game: StationSummary, points: readonly EarlierPoint[]): string {
  const uses = [
    game.campaign ? "Change the name or patch" : "Change the name, patch or difficulty",
    ...(canExport(game) ? ["export the game"] : []),
    ...(points.length > 0 ? ["go back to an earlier point"] : []),
    ...(game.campaign ? [] : ["restart the tour"]),
  ];
  return `${uses.length > 2 ? `${uses.slice(0, -1).join(", ")}, or ${uses.at(-1)}` : uses.join(" or ")}.`;
}

/** What to know about the Earlier points of the campaign being played. */
export const pointsNote = (game: StationSummary, points: readonly EarlierPoint[]): string =>
  keepsOneSave(game)
    ? ONE_SAVE
    : points.length > 0
      ? "Go back to one and the game plays on from there."
      : `The start of each chapter and the last ${ORBITS_KEPT} orbits are kept here as you play.`;

/** What Export does, or when it opens. */
export const exportNote = (game: StationSummary): string => (canExport(game) ? "Export downloads your station as a file, to keep or share." : EXPORT_LATER);
