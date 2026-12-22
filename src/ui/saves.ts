// Saves in the browser: autosave to local storage, and export/import as files.
// Storage can be missing or blocked (private windows, cleared site data), so
// every access is wrapped and the game carries on without it.
import { canExport, keepsOneSave, loadStation, orbitOf, saveStation, type LoadResult, type Station } from "../sim";
import { exportName } from "./missionPatch";

const AUTOSAVE_KEY = "orbitwright.autosave";
const BROKEN_KEY = "orbitwright.autosave.unreadable";

export type Restored = { station: Station; message: string } | { station: undefined; message: string };

/** The autosaved station, if there is one that loads. An unreadable one is set aside, not deleted. */
export function readAutosave(): Restored {
  let text: string | null = null;
  try {
    text = localStorage.getItem(AUTOSAVE_KEY);
  } catch {
    return { station: undefined, message: "" };
  }
  if (text === null) return { station: undefined, message: "" };
  const result = loadStation(text);
  if (result.ok) return { station: result.station, message: "Welcome back: your station was restored from autosave." };
  try {
    localStorage.setItem(BROKEN_KEY, text);
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // Nothing more we can do; start fresh.
  }
  return { station: undefined, message: `Your autosave couldn't be loaded (${result.message}) Starting a new station.` };
}

const BACKUPS_KEY = "orbitwright.campaign.backups";
/** Orbits of campaign backups kept. */
const BACKUPS_KEPT = 3;

export interface Backup {
  /** The campaign's seed (#225): another campaign's backups aren't offered. */
  seed: number;
  orbit: number;
  save: string;
}

/** This campaign's backups, oldest first: one per orbit, from before anything went wrong for good. */
export function readBackups(seed: number): Backup[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(BACKUPS_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed)
      ? (parsed as Backup[]).filter((b) => b?.seed === seed && typeof b.orbit === "number" && typeof b.save === "string")
      : [];
  } catch {
    return [];
  }
}

const CHAPTER_SAVES_KEY = "orbitwright.campaign.chapters";

export interface ChapterSave {
  seed: number;
  chapter: number;
  save: string;
}

/** Saves from the start of each chapter of the current campaign, earliest first. */
export function readChapterSaves(seed: number): ChapterSave[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CHAPTER_SAVES_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as ChapterSave[]).filter((s) => s?.seed === seed && typeof s.save === "string") : [];
  } catch {
    return [];
  }
}

/** Keeps a save from the first moment of each chapter of this campaign; a new campaign replaces them. */
function writeChapterSave(station: Station): void {
  const c = station.campaign;
  if (!c || station.abandoned) return;
  const saves = readChapterSaves(c.seed);
  if (saves.some((s) => s.chapter === c.chapter)) return;
  try {
    localStorage.setItem(CHAPTER_SAVES_KEY, JSON.stringify([...saves, { seed: c.seed, chapter: c.chapter, save: saveStation(station) }]));
  } catch {
    // Storage full or blocked.
  }
}

/** Keeps a backup of a running campaign once per orbit; a new campaign clears them. A single-save campaign (#248) keeps none. */
function writeBackup(station: Station): void {
  if (keepsOneSave(station)) {
    // Its one save is the autosave: an earlier campaign's chapter saves and backups go too.
    try {
      localStorage.removeItem(CHAPTER_SAVES_KEY);
      localStorage.removeItem(BACKUPS_KEY);
    } catch {
      // Storage blocked: there's nothing kept to clear.
    }
    return;
  }
  writeChapterSave(station);
  if (!station.campaign || station.abandoned) return;
  const orbit = orbitOf(station).orbit;
  const seed = station.campaign.seed;
  const backups = station.tick === 0 ? [] : readBackups(seed);
  if (backups.at(-1)?.orbit === orbit) return;
  // Gone back to an earlier orbit (#225): the backups after it are of a past that didn't happen.
  const before = backups.filter((b) => b.orbit < orbit);
  try {
    localStorage.setItem(BACKUPS_KEY, JSON.stringify([...before, { seed, orbit, save: saveStation(station) }].slice(-BACKUPS_KEPT)));
  } catch {
    // Storage full or blocked: no backups, as with autosave.
  }
}

/** Returns false if storage is unavailable or full. */
export function writeAutosave(station: Station): boolean {
  writeBackup(station);
  try {
    localStorage.setItem(AUTOSAVE_KEY, saveStation(station));
    return true;
  } catch {
    return false;
  }
}

/** Downloads the station as a file. */
export function exportStation(station: Station): void {
  const blob = new Blob([saveStation(station)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = exportName(station.mission, orbitOf(station).orbit);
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
  const note = document.getElementById("save-state");
  if (note && keepsOneSave(station)) note.textContent = "One save, overwritten as you play.";
}

export interface SaveControlActions {
  current(): Station;
  /** Swap in an imported station. */
  replace(station: Station): void;
  say(text: string, bad?: boolean): void;
}

/**
 * Wires the Export and Import buttons, and autosaves every few seconds while
 * the station changes and whenever the tab is hidden or closed.
 */
export function bindSaveControls(actions: SaveControlActions): { saveNow(): void } {
  let autosaved: Station | undefined;
  const saveNow = () => {
    const station = actions.current();
    if (station === autosaved) return;
    const ok = writeAutosave(station);
    autosaved = station;
    const note = document.getElementById("save-state");
    if (note) note.textContent = !ok ? "Can't autosave here (browser storage is off). Export to keep your station." : keepsOneSave(station) ? "One save, overwritten as you play." : "Autosaves in this browser.";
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
    // A single-save campaign (#248) is gone for good once something else is loaded over it.
    if (keepsOneSave(actions.current()) && !actions.current().abandoned && !window.confirm(`Importing ${chosen.name} replaces this Hard campaign, and it keeps one save: it can't be got back. Import anyway?`)) return;
    const result = await importStation(chosen);
    if (!result.ok) {
      actions.say(`Couldn't import ${chosen.name}: ${result.message}`, true);
      return;
    }
    actions.replace(result.station);
    actions.say(`Imported ${chosen.name}.`);
  });

  setInterval(saveNow, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });
  window.addEventListener("pagehide", saveNow);
  return { saveNow };
}
