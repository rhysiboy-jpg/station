import { patch } from "./patch";

/**
 * Puts HTML in a panel, patching what's there so focus, scroll and hover
 * survive (#187). Where the shape has changed (a row opened, #370), it's put in
 * anew, and the focus goes back to the element with the same `data-key`.
 */
export function renderHtml(el: HTMLElement, html: string): void {
  const next = document.createElement("div");
  next.innerHTML = html;
  if (patch(el, next)) return;
  const at = document.activeElement;
  const key = at instanceof HTMLElement && el.contains(at) ? at.dataset.key : undefined;
  el.replaceChildren(...next.childNodes);
  if (key !== undefined) [...el.querySelectorAll<HTMLElement>("[data-key]")].find((e) => e.dataset.key === key)?.focus({ preventScroll: true });
}
