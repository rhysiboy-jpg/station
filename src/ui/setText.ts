// Setting a figure's text in the DOM, only when it has changed.

/**
 * Sets an element's text. In a figure marked `data-aside` (public interest
 * and the Reserve in the status panel), what follows " · " (its rate, or what
 * runs out first) is set apart, smaller, so the figure itself keeps to one line
 * beside its label (#193).
 */
export function setText(id: string, value: string): void {
  const el = document.getElementById(id);
  if (!el || el.dataset.text === value) return;
  el.dataset.text = value;
  const [main = value, ...rest] = el.hasAttribute("data-aside") ? value.split(" · ") : [value];
  if (rest.length === 0) {
    el.textContent = value;
    return;
  }
  const figure = document.createElement("span");
  figure.textContent = main;
  const aside = document.createElement("small");
  aside.className = "aside";
  aside.textContent = rest.join(" · ");
  el.replaceChildren(figure, " ", aside);
}
