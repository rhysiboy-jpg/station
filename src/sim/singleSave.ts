// A Hard campaign's single save (#248, rule R26): one autosave, overwritten as it plays, and nothing to go back to.
import { DIFFICULTIES, type Difficulty } from "./content";

/** A station, or what's listed of one (#355). */
interface Game {
  difficulty: Difficulty;
  campaign: { complete?: unknown } | null;
}

/** Whether this station is a campaign on a single save: no chapter-start saves, backups or going back. Free play keeps it. */
export function keepsOneSave(game: Game): boolean {
  return game.campaign !== null && DIFFICULTIES[game.difficulty].singleSave;
}

/** Whether the station can be exported: always, but a single-save campaign only once it is complete. */
export function canExport(game: Game): boolean {
  return !keepsOneSave(game) || Boolean(game.campaign?.complete);
}
