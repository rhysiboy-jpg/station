// Which one row of a folding list is open (#370): the panel's own state, kept
// while the row's numbers change, forgotten when the row goes, and not saved with
// the game. Pure: no DOM, so it's tested directly.

export interface Fold {
  /** The row that's open, by its key. */
  readonly open: string | null;
  /** Opens this row and closes the last; or closes it, if it was open. */
  toggle(key: string): void;
  set(key: string | null): void;
  /** Forgets the open row if it isn't one of these any more. */
  keep(keys: Iterable<string>): void;
}

export function createFold(open: string | null = null): Fold {
  return {
    get open() {
      return open;
    },
    toggle(key) {
      open = open === key ? null : key;
    },
    set(key) {
      open = key;
    },
    keep(keys) {
      if (open !== null && !new Set(keys).has(open)) open = null;
    },
  };
}
