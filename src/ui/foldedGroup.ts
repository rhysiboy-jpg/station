// One group in a panel that folds (#371, #372): its name and main figure on a button, and what's in it
// underneath while it's open. Which one is open is kept by `createFold`.
import { esc } from "./html";

export interface FoldedGroup {
  key: string;
  title: string;
  /** What it comes to while it's closed: "none chosen", "4 of 4 slots". */
  figure: string;
  /** Set if the figure needs attention. */
  tone?: "warn" | "bad";
}

/** `body` is HTML, already escaped; it's asked for only while the group is open. */
export function foldedGroup(group: FoldedGroup, open: boolean, body: () => string): string {
  return (
    `<section class="group${open ? " open" : ""}" data-group="${esc(group.key)}">` +
    `<h4><button type="button" class="group-face" data-key="group-${esc(group.key)}" data-fold="${esc(group.key)}" aria-expanded="${open}">` +
    `<span>${esc(group.title)}</span> <span class="figure${group.tone ? ` ${group.tone}` : ""}">${esc(group.figure)}</span></button></h4>` +
    (open ? `<div class="group-body">${body()}</div>` : "") +
    `</section>`
  );
}
