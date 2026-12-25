// A saved game in words (#355): what it is, how far it has got, and when it was last played.
import { DIFFICULTIES, keepsOneSave, ORBITS, type Station, type StationSummary } from "../sim";
import type { EarlierPoint } from "./savedGames";
import { upper } from "./words";

/** "Campaign · Standard · Chapter 3 · Orbit 45", with its orbit type when it isn't the usual one, and anything else to know. */
export function gameWords(game: StationSummary & { unreadable?: true }): string {
  const c = game.campaign;
  return [
    c ? "Campaign" : "Sandbox",
    DIFFICULTIES[game.difficulty].name,
    ...(game.orbitType === "LEO" ? [] : [upper(ORBITS[game.orbitType].name)]),
    ...(c ? [c.complete ? "Free play" : `Chapter ${c.chapter}`] : []),
    `Orbit ${game.orbit}`,
    ...(keepsOneSave(game) ? ["One save"] : []),
    ...(game.abandoned ? ["Abandoned"] : []),
    ...(game.unreadable ? ["Can't be read"] : []),
  ].join(" · ");
}

/** The kind of game being played, for the corner of the screen: "Campaign · low Earth orbit · Hard · one save". A line never starts with a dot. */
export const kindWords = (station: Station): string =>
  [
    station.campaign ? "Campaign" : "Sandbox",
    ...(station.campaign ? [ORBITS[station.orbit].name] : []),
    ...(station.difficulty === "standard" ? [] : [DIFFICULTIES[station.difficulty].name]),
    ...(keepsOneSave(station) ? ["one save"] : []),
  ].join("\u00a0· ");

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/** When a game was last played, as people say it; nothing if it isn't known. */
export function playedWords(playedAt: number, now = Date.now()): string {
  if (playedAt <= 0) return "";
  const ago = now - playedAt;
  if (ago < MINUTE) return "Just now";
  if (ago < HOUR) return some(Math.floor(ago / MINUTE), "minute");
  if (ago < DAY) return some(Math.floor(ago / HOUR), "hour");
  if (ago < 7 * DAY) return some(Math.floor(ago / DAY), "day");
  return new Date(playedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** An Earlier point, as a choice to go back to. */
export const pointWords = (point: EarlierPoint): string => (point.kind === "chapter" ? `Start of chapter ${point.number}` : `Back to orbit ${point.number}`);
