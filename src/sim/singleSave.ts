// A Hard campaign's single save (#248, rule R26): one autosave, overwritten as it plays, and nothing to go back to.
import { DIFFICULTIES } from "./content";
import type { Station } from "./station";

/** Whether this station is a campaign on a single save: no chapter-start saves, backups or going back. Free play keeps it. */
export function keepsOneSave(station: Station): boolean {
  return station.campaign !== null && DIFFICULTIES[station.difficulty].singleSave;
}

/** Whether the station can be exported: always, but a single-save campaign only once it is complete. */
export function canExport(station: Station): boolean {
  return !keepsOneSave(station) || station.campaign?.complete !== undefined;
}
