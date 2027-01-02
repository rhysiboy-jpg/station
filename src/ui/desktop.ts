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

export interface Desktop {
  files: Files;
}

/** The desktop version, or undefined in a browser. */
export const desktop = (): Desktop | undefined => (globalThis as { desktop?: Desktop }).desktop;
