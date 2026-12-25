// Saving the game being played as it goes (#355), and stations as files: exported to one, and imported from one as
// another saved game. What's kept, and where, is savedGames.ts's.
import { canExport, keepsOneSave, loadStation, orbitOf, saveStation, type LoadResult, type Station } from "../sim";
import { exportName } from "./missionPatch";
import { keepGame, newGameId, type Kept } from "./savedGames";

/** Downloads the station as a file. */
export function exportStation(station: Station): void {
  download(new Blob([saveStation(station)], { type: "application/json" }), exportName(station.mission, orbitOf(station).orbit));
}

/** Gives the player a file, by this name. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reads a chosen file as a station. */
export async function importStation(file: File): Promise<LoadResult> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, message: "That file couldn't be read." };
  }
  return loadStation(text);
}

/** Why Export is off in a single-save campaign (#248). */
export const ONE_SAVE = "A Hard campaign keeps one save: Export opens once the campaign is complete.";

const EXPORT_TITLE = "Download this station as a file to keep or share";

/** Turns Export off while a single-save campaign runs (#248), saying why, and back on otherwise. */
export function showSaveControls(station: Station): void {
  const button = document.getElementById("export-station") as HTMLButtonElement | null;
  if (!button) return;
  const open = canExport(station);
  if (button.disabled === !open) return;
  button.disabled = !open;
  button.title = open ? EXPORT_TITLE : ONE_SAVE;
}

/** How the game being played is being saved: a line that's always there, and what to say out loud when it isn't going well. */
export function saveWords(kept: Kept, station: Station): { line: string; trouble: string } {
  const orExport = canExport(station);
  switch (kept) {
    case "kept":
      return { line: keepsOneSave(station) ? "One save, overwritten as you play." : "Saves itself in this browser.", trouble: "" };
    case "no earlier points":
      return {
        line: "Saves itself, but there's no room for all its Earlier points.",
        trouble: "This browser is running out of room for saved games, so this one keeps fewer Earlier points. Deleting a game you don't need makes room.",
      };
    case "full":
      return {
        line: "Not being saved: this browser has no room left.",
        trouble: `This browser has no room left, so your game isn't being saved. Delete a game you don't need${orExport ? ", or export this one to keep it" : ""}.`,
      };
    case "blocked":
      return {
        line: "Not being saved: this browser won't keep anything.",
        trouble: `This browser won't let the game save${orExport ? ". Export your station to keep it" : ", so it's lost when you close the page"}.`,
      };
  }
}

export interface SaveControlActions {
  current(): Station;
  /** The saved game being played; none before one is started. */
  game(): string | null;
  /** Leave the game being played, and play this station as another saved game. */
  open(station: Station, id: string): void;
  say(text: string, bad?: boolean): void;
  /** Say that something is wrong with the game itself, for longer. */
  sayTrouble(text: string): void;
}

/**
 * Wires the Export and Import buttons, and saves the game being played every
 * few seconds while the station changes and whenever the tab is hidden or closed.
 */
export function bindSaveControls(actions: SaveControlActions): { saveNow(): Kept } {
  let saved: { station: Station; id: string; kept: Kept } | undefined;
  let toldFewer = false;
  const saveNow = (): Kept => {
    const [station, id] = [actions.current(), actions.game()];
    if (id === null) return "kept";
    if (saved?.station === station && saved.id === id && saved.kept !== "full") return saved.kept;
    const before = saved?.kept ?? "kept";
    const kept = keepGame(id, station);
    saved = { station, id, kept };
    const { line, trouble } = saveWords(kept, station);
    const note = document.getElementById("save-state");
    if (note) note.textContent = line;
    // Said when it starts going wrong, not at every save; and once a visit that there are fewer Earlier points, as they
    // come and go when there's only just room.
    if (kept !== before && trouble && !(kept === "no earlier points" && toldFewer)) actions.sayTrouble(trouble);
    if (kept === "no earlier points") toldFewer = true;
    return kept;
  };

  document.getElementById("export-station")?.addEventListener("click", () => {
    if (!canExport(actions.current())) return actions.say(ONE_SAVE, true);
    exportStation(actions.current());
    actions.say("Station exported.");
  });
  const file = document.getElementById("import-file") as HTMLInputElement;
  document.getElementById("import-station")?.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (!chosen) return;
    const result = await importStation(chosen);
    if (!result.ok) {
      actions.say(`Couldn't import ${chosen.name}: ${result.message}`, true);
      return;
    }
    actions.open(result.station, newGameId());
    actions.say(`Imported ${chosen.name}.`);
  });

  setInterval(saveNow, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });
  window.addEventListener("pagehide", saveNow);
  return { saveNow };
}
