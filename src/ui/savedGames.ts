// Saved games in this browser's storage (#355): several side by side, each with its latest save, its Earlier points
// and its line in the list kept apart. So the list is read without loading a station, and when there's no room left
// it's Earlier points that give way. No game is ever removed but by the player.
import { type LoadResult, type MissionPatch, type Station, type StationSummary, TICKS_PER_ORBIT, createStation, keepsOneSave, loadStation, orbitOf, readSummary, saveStation, summaryOf, withMission } from "../sim";
import { hostWords } from "./hostWords";
import { forgetStored, readList, readStored, store, storedKeys, type Stored, writeStored } from "./browserStore";

/** One saved game, as the list shows it. */
export interface SavedGame extends StationSummary {
  id: string;
  /** When it was last played, in milliseconds since 1970; 0 if that isn't known. */
  playedAt: number;
  /** Its latest save couldn't be read when it was last opened. */
  unreadable?: true;
}

/** A moment a campaign can go back to: the start of a chapter, or one of its last few orbits. */
export interface EarlierPoint {
  kind: "chapter" | "orbit";
  number: number;
}

/** Orbits kept as Earlier points. */
export const ORBITS_KEPT = 3;

/** Everything kept in the browser is under the game's first name (#422). Players never see it, and a new one would lose their games and settings. */
const LIST_KEY = "orbitwright.games";
const GAME_KEY = "orbitwright.game.";
const saveKey = (id: string) => `${GAME_KEY}${id}`;
const pointKey = (id: string, point: EarlierPoint) => `${saveKey(id)}.${point.kind}.${point.number}`;
/** Where a latest save that can't be read is kept, once its game is carried on without it. */
const setAsideKey = (id: string) => `${saveKey(id)}.unreadable`;

/** A new game's own name in storage: nothing to do with its campaign's seed. */
export const newGameId = (): string => `${Date.now().toString(36)}-${Math.floor(Math.random() * 2 ** 32).toString(36)}`;

/** A line of the list, or null if it isn't one the game can show. */
function readLine(value: unknown): SavedGame | null {
  try {
    const { id, playedAt, unreadable } = value as Partial<SavedGame>;
    if (typeof id !== "string" || typeof playedAt !== "number" || !Number.isFinite(playedAt)) return null;
    return { id, ...readSummary(value, "game"), playedAt, ...(unreadable === true ? { unreadable } : {}) };
  } catch {
    return null;
  }
}

/** The line for a save that has none: the list was lost, or the page closed before it was written. */
function lineFor(id: string): SavedGame {
  const read = loadStation(readStored(saveKey(id)) ?? "");
  return read.ok ? { id, ...summaryOf(read.station), playedAt: 0 } : { id, ...summaryOf(createStation()), playedAt: 0, unreadable: true };
}

/** Every saved game, the latest played first. */
export function savedGames(): SavedGame[] {
  const lines = new Map(readList(LIST_KEY).flatMap((value) => readLine(value) ?? []).map((game) => [game.id, game]));
  // The saves say which games there are, and the list only what they are.
  const ids = storedKeys().flatMap((key) => (key.startsWith(GAME_KEY) && !key.slice(GAME_KEY.length).includes(".") ? key.slice(GAME_KEY.length) : []));
  return ids.map((id) => lines.get(id) ?? lineFor(id)).sort((a, b) => b.playedAt - a.playedAt);
}

/** The list with this game's line changed. */
const listWith = (game: SavedGame): string => JSON.stringify([game, ...savedGames().filter((other) => other.id !== game.id)]);

/** A game's Earlier points: its chapters from the first, then its last orbits from the earliest. */
export function earlierPoints(id: string): EarlierPoint[] {
  const start = `${saveKey(id)}.`;
  return storedKeys()
    .flatMap((key) => {
      const [, kind, number] = (key.startsWith(start) && /^(chapter|orbit)\.(\d+)$/.exec(key.slice(start.length))) || [];
      return kind ? { kind: kind as EarlierPoint["kind"], number: Number(number) } : [];
    })
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.number - b.number);
}

/** A save from a newer version is refused with how to get that version, which depends on where the game is running. */
export const sayingHowToUpdate = (read: LoadResult): LoadResult => (!read.ok && read.newer ? { ...read, message: `${read.message} ${hostWords().update}` } : read);

/**
 * Opens a game as it was left, or at an Earlier point, under the name and patch it has now (#296). The list then says
 * whether its latest save can be read; nothing else changes until the game is kept again.
 */
export function openGame(id: string, point?: EarlierPoint): LoadResult {
  const save = readStored(point ? pointKey(id, point) : saveKey(id));
  if (save === null) return { ok: false, message: hostWords().gone };
  const read = sayingHowToUpdate(loadStation(save));
  const game = savedGames().find((g) => g.id === id);
  if (!game) return read;
  if (point) return read.ok ? { ok: true, station: { ...read.station, mission: game.mission } } : read;
  if (read.ok === (game.unreadable ?? false)) {
    const { unreadable: _was, ...line } = game;
    writeStored(LIST_KEY, listWith(read.ok ? line : { ...line, unreadable: true }));
  }
  return read;
}

/** What became of a game being saved: kept; kept, but with no room for all its Earlier points; or not kept. */
export type Kept = "kept" | "no earlier points" | "full" | "blocked";

/**
 * Writes for a game. While there's no room its own Earlier points of these kinds give way, the oldest first; if that
 * doesn't make room enough, they stay.
 */
function writeMakingRoom(id: string, key: string, value: string, kinds: EarlierPoint["kind"][]): { stored: Stored; gaveWay: boolean } {
  let stored = store(key, value);
  const given: [string, string][] = [];
  for (const point of kinds.flatMap((kind) => (stored === "full" ? earlierPoints(id).filter((p) => p.kind === kind) : []))) {
    if (stored !== "full") break;
    const from = pointKey(id, point);
    given.push([from, readStored(from) ?? ""]);
    forgetStored(from);
    stored = store(key, value);
  }
  if (stored !== "kept") for (const [from, save] of given) writeStored(from, save);
  return { stored, gaveWay: stored === "kept" && given.length > 0 };
}

/** Saves a game: its latest state over the last one, then its line in the list and its Earlier points. */
export function keepGame(id: string, station: Station, playedAt = Date.now()): Kept {
  const before = savedGames().find((game) => game.id === id);
  // Carried on from an Earlier point: the save that couldn't be read is set aside, not written over.
  if (before?.unreadable && !writeStored(setAsideKey(id), readStored(saveKey(id)) ?? "")) return "full";
  const save = saveStation(station);
  // The latest save matters most: any Earlier point gives way to it, and the last orbits before the chapters.
  const latest = writeMakingRoom(id, saveKey(id), save, ["orbit", "chapter"]);
  if (latest.stored !== "kept") return latest.stored;
  const line = writeMakingRoom(id, LIST_KEY, listWith({ id, ...summaryOf(station), playedAt }), ["orbit", "chapter"]);
  const points = keepEarlierPoints(id, station, save, before);
  return points && !latest.gaveWay && !line.gaveWay ? "kept" : "no earlier points";
}

/** Keeps the start of each chapter, and the last few orbits, of a running campaign. False if there wasn't room for them all. */
function keepEarlierPoints(id: string, station: Station, save: string, before: SavedGame | undefined): boolean {
  const points = earlierPoints(id);
  const forget = (which: (point: EarlierPoint) => boolean) => points.filter(which).forEach((point) => forgetStored(pointKey(id, point)));
  // A single-save campaign (#248) has nothing to go back to.
  if (keepsOneSave(station)) forget(() => true);
  const c = station.campaign;
  if (!c || station.abandoned || keepsOneSave(station)) return true;

  let all = true;
  const keep = (point: EarlierPoint) => {
    const { stored, gaveWay } = writeMakingRoom(id, pointKey(id, point), save, ["orbit"]);
    if (stored !== "kept" || gaveWay) all = false;
  };

  // A chapter's start, unless the game came in part way through it. Reached again after going back, it starts anew, and
  // the later chapters never came; until then they stay, in case going back was a slip.
  const reached = (before?.campaign?.chapter ?? c.chapter) < c.chapter;
  if (reached) forget((p) => p.kind === "chapter" && p.number >= c.chapter);
  const known = !reached && points.some((p) => p.kind === "chapter" && p.number === c.chapter);
  if (!known && station.tick - c.chapterStartTick < TICKS_PER_ORBIT) keep({ kind: "chapter", number: c.chapter });

  // The last few orbits, each from its first save. Gone back to an earlier one (#225), those after it didn't happen.
  const { orbit } = orbitOf(station);
  const orbits = points.filter((p) => p.kind === "orbit" && p.number <= orbit).map((p) => p.number);
  const begun = orbits.at(-1) !== orbit;
  const last = orbits.slice(begun ? 1 - ORBITS_KEPT : -ORBITS_KEPT);
  forget((p) => p.kind === "orbit" && !last.includes(p.number));
  if (begun) keep({ kind: "orbit", number: orbit });
  return all;
}

/** Gives a game another name and patch. One that can't be read keeps what it has. */
export function renameGame(id: string, mission: MissionPatch): Kept {
  const playedAt = savedGames().find((game) => game.id === id)?.playedAt;
  const read = openGame(id);
  return read.ok ? keepGame(id, withMission(read.station, mission), playedAt) : "kept";
}

/** Forgets everything kept under a game's name. Its save goes first: without one it isn't a game, wherever this stops. */
function forgetGame(id: string): void {
  forgetStored(saveKey(id));
  for (const key of storedKeys().filter((k) => k.startsWith(`${saveKey(id)}.`))) forgetStored(key);
}

/** Deletes a game, its Earlier points and its line in the list. */
export function deleteGame(id: string): void {
  forgetGame(id);
  const left = savedGames();
  if (left.length === 0) forgetStored(LIST_KEY);
  else writeStored(LIST_KEY, JSON.stringify(left));
}

/** What the game kept before it could keep several: one autosave, and one campaign's Earlier points. */
const FORMER = {
  chapters: "orbitwright.campaign.chapters",
  orbits: "orbitwright.campaign.backups",
  autosave: "orbitwright.autosave",
  /** An autosave that couldn't be read. */
  setAside: "orbitwright.autosave.unreadable",
};
type FormerKey = (typeof FORMER)[keyof typeof FORMER];

/** A game from before, on its way to being a saved game. `from`: where its save was kept, if not among the Earlier points. */
interface FormerGame {
  from: FormerKey | null;
  save: string;
  station: Station;
}

function formerPoints(): { seed: number; point: EarlierPoint; save: string }[] {
  const read = (key: string, kind: EarlierPoint["kind"]) =>
    (readList(key) as (Record<string, unknown> | null)[]).flatMap((p) => {
      const [seed, number, save] = [p?.seed, p?.[kind], p?.save];
      return typeof seed === "number" && Number.isInteger(number) && typeof save === "string" ? { seed, point: { kind, number: number as number }, save } : [];
    });
  return [...read(FORMER.chapters, "chapter"), ...read(FORMER.orbits, "orbit")];
}

/** Where a game from before goes: the same place each time it's tried, unless another game has it. */
function formerId(save: string, seed: number | undefined): string {
  const name = seed === undefined ? "former" : `former-${seed}`;
  for (let n = 1; ; n++) {
    const id = n === 1 ? name : `${name}-${n}`;
    const there = readStored(saveKey(id));
    if (there === null || there === save) return id;
  }
}

/**
 * Makes saved games of what was kept before there could be several: the autosave with its Earlier points, a campaign
 * whose Earlier points outlived it, and an autosave set aside before that can be read now. What was kept is forgotten
 * only once all of it is safely written, so a page that closes half way does it again, to the same places. Returns
 * what to tell the player, if anything went wrong.
 */
export function bringInFormerGames(now = Date.now()): { message: string } {
  const kept = Object.values(FORMER).flatMap((key) => {
    const text = readStored(key);
    return text === null ? [] : [{ key, text }];
  });
  if (kept.length === 0) return { message: "" };
  const points = formerPoints();
  const from = (key: FormerKey) => {
    const text = kept.find((k) => k.key === key)?.text;
    return text === undefined ? null : { text, read: loadStation(text) };
  };
  const asGame = (key: FormerKey | null, save: string): FormerGame[] => {
    const read = loadStation(save);
    return read.ok ? [{ from: key, save, station: read.station }] : [];
  };
  const [autosave, setAside] = [from(FORMER.autosave), from(FORMER.setAside)];
  const own = autosave ? asGame(FORMER.autosave, autosave.text) : [];
  const recovered = setAside ? asGame(FORMER.setAside, setAside.text) : [];
  const seeds = [...own, ...recovered].map((g) => g.station.campaign?.seed);
  // The campaign whose Earlier points outlived it goes on from the last of them that can be read.
  const outlived = points.filter((p) => !seeds.includes(p.seed)).flatMap((p) => asGame(null, p.save)).slice(-1);
  const games = [...own, ...outlived, ...recovered];

  /** Writes them all, the latest first in the list. False if one won't go in, or with `points`, if an Earlier point won't. */
  const written: string[] = [];
  const write = (withPoints: boolean): boolean =>
    games.every(({ save, station }, i) => {
      const seed = station.campaign?.seed;
      const id = formerId(save, seed);
      written.push(id);
      if (!writeStored(saveKey(id), save)) return false;
      const theirs = keepsOneSave(station) ? [] : points.filter((p) => p.seed === seed);
      const all = theirs.filter((p) => !writeStored(pointKey(id, p.point), p.save)).length === 0;
      return writeStored(LIST_KEY, listWith({ id, ...summaryOf(station), playedAt: now - i })) && (all || !withPoints);
    });
  const listBefore = readStored(LIST_KEY);
  if (!write(true)) {
    // No room for two copies: what was kept, held here meanwhile, makes way for what replaces it.
    for (const { key } of kept) forgetStored(key);
    if (!write(false)) {
      // Not even then: everything goes back exactly as it was, so that it's sure to fit.
      written.forEach(forgetGame);
      forgetStored(LIST_KEY);
      for (const { key, text } of [...kept, ...(listBefore === null ? [] : [{ key: LIST_KEY, text: listBefore }])]) writeStored(key, text);
      return { message: hostWords().lastGameNotListed };
    }
  }
  // An autosave that can't be read is set aside, and forgotten only once it's kept there.
  const unreadable = autosave && !autosave.read.ok ? autosave : null;
  const safe = !unreadable || writeStored(FORMER.setAside, unreadable.text);
  for (const { key } of kept) {
    const stays = key === FORMER.setAside ? unreadable !== null || recovered.length === 0 : key === FORMER.autosave && !safe;
    if (!stays) forgetStored(key);
  }
  if (!unreadable || unreadable.read.ok) return { message: "" };
  const back = outlived[0] ? ` Your campaign goes back to orbit ${orbitOf(outlived[0].station).orbit}.` : "";
  return { message: `Your last save couldn't be read, so it's been set aside. ${unreadable.read.message}${back}` };
}
