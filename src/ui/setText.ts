// Setting a figure's text in the DOM, only when it has changed.

/** What a long figure in a list never wraps inside (#308): a number and its "orbits", and a "·" with the word before it. */
const TOGETHER = /([\d.]+ orbits?(?: ·)?|\S+ ·)/;

/** A list's figure as one span, with what stays together kept so by the stylesheet: its text is unchanged. */
function wrapping(value: string): HTMLElement {
  const figure = document.createElement("span");
  figure.append(
    ...value.split(TOGETHER).map((part, i) => {
      if (i % 2 === 0) return part;
      const together = document.createElement("span");
      together.className = "together";
      together.textContent = part;
      return together;
    }),
  );
  return figure;
}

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
    if (el.tagName === "DD" && TOGETHER.test(value)) el.replaceChildren(wrapping(value));
    else el.textContent = value;
    return;
  }
  const figure = document.createElement("span");
  figure.textContent = main;
  const aside = document.createElement("small");
  aside.className = "aside";
  aside.textContent = rest.join(" · ");
  el.replaceChildren(figure, " ", aside);
}
