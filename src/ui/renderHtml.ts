import { patch } from "./patch";

/** Puts HTML in a panel, patching what's there so focus, scroll and hover survive (#187). */
export function renderHtml(el: HTMLElement, html: string): void {
  const next = document.createElement("div");
  next.innerHTML = html;
  if (!patch(el, next)) el.replaceChildren(...next.childNodes);
}
