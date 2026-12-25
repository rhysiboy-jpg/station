// Saving the game being played as it goes (#355), and stations as files, to export and import. What's kept, and where,
// is savedGames.ts's.
import { canExport, loadStation, orbitOf, saveStation, type LoadResult, type Station } from "../sim";
import { exportName } from "./missionPatch";
import { keepGame, type Kept } from "./savedGames";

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

/** How saving the game being played went: a line for the Pause screen, and what to say out loud when it isn't going well. */
export function saveWords(kept: Kept, station: Station): { line: string; trouble: string } {
  const orExport = canExport(station);
  switch (kept) {
    case "kept":
      return { line: "Saved just now.", trouble: "" };
    case "no earlier points":
      return {
        line: "Saved just now, but there's no room for all its Earlier points.",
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

/**
 * Saves the game being played every few seconds while the station changes, and whenever the tab is hidden or closed.
 * `game` is the saved game being played, or null before one is started; `sayTrouble` says that something is wrong with
 * the game itself. Returns how to save it now, which says how that went.
 */
export function keepSaving(current: () => Station, game: () => string | null, sayTrouble: (text: string) => void): () => Kept {
  let saved: { station: Station; id: string; kept: Kept } | undefined;
  let toldFewer = false;
  const saveNow = (): Kept => {
    const [station, id] = [current(), game()];
    if (id === null) return "kept";
    if (saved?.station === station && saved.id === id && saved.kept !== "full") return saved.kept;
    const before = saved?.kept ?? "kept";
    const kept = keepGame(id, station);
    saved = { station, id, kept };
    const { trouble } = saveWords(kept, station);
    // Said when it starts going wrong, not at every save; and once a visit that there are fewer Earlier points, as they
    // come and go when there's only just room.
    if (kept !== before && trouble && !(kept === "no earlier points" && toldFewer)) sayTrouble(trouble);
    if (kept === "no earlier points") toldFewer = true;
    return kept;
  };

  setInterval(saveNow, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });
  window.addEventListener("pagehide", saveNow);
  return saveNow;
}
