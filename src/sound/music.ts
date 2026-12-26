// Decides which piece of music plays and how loud (#378), and knows nothing about the browser: jukebox.ts plays it.
import { failureOf, type Station } from "../sim";

export type PieceId = "royal-palace" | "grassland" | "desert" | "oasis" | "volcanic-ascent" | "insistent";
/** When a piece is for: at the title, in play, or in a crisis. */
type For = "title" | "play" | "crisis";

export interface Piece {
  for: For;
  /** How loud to play it, so that all sound as loud as each other: their recordings differ by 10 decibels. */
  level: number;
}

/** The pieces (#377), all made to go round. */
export const PIECES: Record<PieceId, Piece> = {
  "royal-palace": { for: "title", level: 0.33 },
  grassland: { for: "play", level: 0.71 },
  desert: { for: "play", level: 0.29 },
  oasis: { for: "play", level: 0.68 },
  "volcanic-ascent": { for: "play", level: 0.94 },
  insistent: { for: "crisis", level: 0.68 },
};
/** How long the calm ones are, in seconds. */
const ROUND = 88;

/** What the player is doing, as far as music goes. */
export interface Scene {
  at: "title" | "play" | "camera";
  paused: boolean;
  /** A fire, a leak the crew know of, or a module in red. */
  crisis: boolean;
}

/** Whether something is badly wrong that the player has been told about: an undiscovered leak isn't. */
export const inCrisis = (station: Station): boolean =>
  !station.abandoned &&
  (station.fires.length > 0 || station.leaks.some((l) => l.found) || Object.values(failureOf(station).modules).some((m) => m.ticksToOffline !== null));

/** Each goes round twice: about three minutes. The crisis's goes on until things are calm. */
export const LASTS = 2 * ROUND;
/** Quiet between pieces, in seconds: this much, and up to as much again. */
export const QUIET = 60;
/** Quiet on arriving in a game, so the station is heard first. */
export const ARRIVING = 10;
/** Trouble has to last this long to change the music, and calm this long to change it back. */
export const CRISIS_AFTER = 2;
export const CALM_AFTER = 30;
/** How loud the music is while paused, and in a crisis whose own music can't be had. */
export const PAUSED = 0.5;
export const HUSHED = 0.35;

export interface Cue {
  /** What should be playing now. The player fetches it if need be, and says when it's playing. */
  piece: PieceId | null;
  /** How much of its usual loudness the music has. */
  loud: number;
}

export interface Conductor {
  /** What should be heard, `now` in seconds. Asked about once a second. */
  cue(now: number, scene: Scene): Cue;
  /** The piece asked for has started. */
  started(now: number): void;
  /** The piece can't be had: it isn't asked for again. */
  missing(piece: PieceId): void;
}

/** `random` gives 0 to 1. */
export function conductor(random: () => number): Conductor {
  const gone = new Set<PieceId>();
  let kind: For | null = null;
  let piece: PieceId | null = null;
  let last: PieceId | null = null;
  /** When the piece ends, once it has started. */
  let ends: number | null = null;
  let quietUntil = 0;
  let crisis = false;
  /** Since when it has been other than `crisis` says. */
  let since: number | null = null;

  const fit = (which: For): PieceId[] => (Object.keys(PIECES) as PieceId[]).filter((id) => PIECES[id].for === which && !gone.has(id));

  function choose(which: For): PieceId | null {
    const all = fit(which);
    const fresh = all.length > 1 ? all.filter((id) => id !== last) : all;
    return fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))] ?? null;
  }

  function follow(now: number, scene: Scene): void {
    if (scene.at === "title") {
      crisis = false;
      since = null;
    } else if (scene.crisis === crisis) since = null;
    else {
      since ??= now;
      if (now - since < (crisis ? CALM_AFTER : CRISIS_AFTER)) return;
      crisis = !crisis;
      since = null;
    }
  }

  return {
    cue(now, scene) {
      follow(now, scene);
      const wanted: For = scene.at === "title" ? "title" : crisis && fit("crisis").length > 0 ? "crisis" : "play";
      if (wanted !== kind) {
        // Trouble's music comes at once and leaves for quiet; a game starts with the station's own sounds.
        quietUntil = wanted === "play" ? now + (kind === "crisis" ? QUIET : ARRIVING) : now;
        kind = wanted;
        piece = ends = null;
      }
      if (ends !== null && now >= ends) {
        piece = ends = null;
        // A crisis has no quiet in it.
        quietUntil = kind === "crisis" ? now : now + QUIET * (1 + random());
      }
      if (piece === null && now >= quietUntil) {
        piece = choose(kind);
        last = piece ?? last;
      }
      const hushed = crisis && kind !== "crisis" ? HUSHED : 1;
      return { piece, loud: hushed * (scene.at === "play" && scene.paused ? PAUSED : 1) };
    },
    started(now) {
      ends = now + LASTS;
    },
    missing(id) {
      gone.add(id);
      if (piece === id) piece = ends = null;
    },
  };
}
