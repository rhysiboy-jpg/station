// Which screen is over the game, where Back goes, what Esc does, and what the Title screen offers (#356).
// Pure: no DOM, so it's tested directly. The page's half is menus.ts.
import type { SavedGame } from "./savedGames";

/** A new game is chosen in three steps (#358): "new game", "difficulty" and "mission". During play there's "pause" (#360), and the demo ends at "demo over" (#414). */
export type Screen = "title" | "new game" | "difficulty" | "mission" | "load game" | "settings" | "speed test" | "credits" | "pause" | "this game" | "demo over";

/** The screens open, each over the one before; the last one shows. None: the game is being played. */
export type Screens = readonly Screen[];

export const showing = (screens: Screens): Screen | null => screens.at(-1) ?? null;

/** Whether the player is at the title, or on a screen opened from it, with no game being played. */
export const atTitle = (screens: Screens): boolean => screens[0] === "title";

/** Screens with nothing under them: no other screen, and no game to go back to. */
const alone = (screen: Screen | null): boolean => screen === "title" || screen === "demo over";

/** A screen opened over what's there. Going to the Title screen, or the demo's end, closes the rest. */
export const opened = (screens: Screens, screen: Screen): Screens => (alone(screen) ? [screen] : [...screens, screen]);

/** Back to what was there before: another screen, or the game. From the Title screen or the demo's end there's nowhere to go. */
export const back = (screens: Screens): Screens => (alone(showing(screens)) ? screens : screens.slice(0, -1));

/** What's open or in hand during play, which Esc puts away before it opens the Pause screen. */
export interface InPlay {
  window: boolean;
  tool: boolean;
  selection: boolean;
  /** Something waits for the player's answer: the Pause screen doesn't open over it. */
  asked: boolean;
}

export const NOTHING_OPEN: InPlay = { window: false, tool: false, selection: false, asked: false };

/** What Esc does. */
export type EscDoes = "back" | "close window" | "put down" | "answer first" | "pause" | "nothing";

export function escDoes(screens: Screens, play: InPlay): EscDoes {
  if (screens.length > 0) return back(screens) === screens ? "nothing" : "back";
  if (play.window) return "close window";
  if (play.tool || play.selection) return "put down";
  return play.asked ? "answer first" : "pause";
}

export type TitleChoice = "continue" | "new game" | "load game" | "settings" | "credits" | "quit";

/** What the Title screen offers, the first already chosen, and the game Continue goes on with. */
export interface TitleOffer {
  choices: TitleChoice[];
  continues: SavedGame | null;
  /** The game whose station is the picture behind it: none until there's one to show. */
  pictures: SavedGame | null;
}

/** With these saved games, the latest played first: only what leads somewhere is offered. Only the desktop version can quit, and the demo doesn't play every game. */
export function titleOffer(games: readonly SavedGame[], canQuit = false, plays: (game: SavedGame) => boolean = () => true): TitleOffer {
  const readable = games.filter((game) => !game.unreadable);
  const continues = readable.find((game) => !game.abandoned && plays(game)) ?? null;
  return {
    choices: [...(continues ? (["continue"] as const) : []), "new game", ...(games.length > 0 ? (["load game"] as const) : []), "settings", "credits", ...(canQuit ? (["quit"] as const) : [])],
    continues,
    pictures: continues ?? readable[0] ?? null,
  };
}

/** The choice to move to from this one of `count`, with the arrow keys: round from the last to the first. */
export function movedChoice(from: number, key: string, count: number): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
  if (step === 0) return null;
  // Nothing chosen yet: the first from above, the last from below.
  if (from < 0) return step > 0 ? 0 : count - 1;
  return (from + step + count) % count;
}
