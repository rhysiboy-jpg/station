// What the desktop version lends the page (#404): the only things there that a browser can't do. In a browser there's
// none of it, so whatever uses it asks first.

/** What the game keeps, as files: each a text under a key. */
export interface Files {
  /** Everything kept. */
  all(): Record<string, string>;
  /** Keeps a text. If it can't, what was there before still is. */
  write(key: string, text: string): "kept" | "full" | "blocked";
  forget(key: string): void;
  /** Finishes writing. False if something couldn't be. */
  settle(): boolean;
}

/** The game's window (#406). */
export interface GameWindow {
  fullscreen(on: boolean): void;
  /** Says when it has gone to fullscreen or back by some other way. */
  onFullscreen(changed: (on: boolean) => void): void;
  /** Says when the player closes it: `quit` then does, once the game is saved. `asking` says when there's a question for them first, and when they've chosen to stay. */
  onClose(closing: () => void): void;
  asking(open: boolean): void;
  /** Closes the game altogether. */
  quit(): void;
}

/** What went wrong, in a file the player can send (#408). */
export interface TroubleLog {
  note(text: string): void;
  /** Shows its folder. */
  open(): void;
}

export interface Desktop {
  /** What it runs on, a line each: the version, processor, memory, graphics cards and screen (#417). Nothing says whose it is. */
  computer(): string[];
  log: TroubleLog;
  files: Files;
  window: GameWindow;
  /** Gives the player these achievements on Steam (#418). Nothing happens without Steam, or for any they already have. */
  achieved(achievements: string[]): void;
}

/** The desktop version, or undefined in a browser. */
export const desktop = (): Desktop | undefined => (globalThis as { desktop?: Desktop }).desktop;
