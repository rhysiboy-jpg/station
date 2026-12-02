// Updating panels in place: while time runs their figures change every tick,
// and rebuilding their HTML would swallow clicks on their buttons.

/**
 * Brings `target`'s children in line with `source`'s if both have the same
 * shape (same elements in the same places), changing only text, attributes
 * and the choice a form control shows. Returns false, changing nothing, if
 * the shapes differ.
 *
 * A form control's choice is a property, not an attribute: once the player has
 * picked an option, changing `selected` attributes no longer changes what the
 * dropdown shows. So a dropdown whose source marks an option `selected` is set
 * to it, and a checkbox to its source's `checked`. Dropdowns that mark nothing
 * are left as the player set them.
 */
export function patch(target: Node, source: Node): boolean {
  if (!sameShape(target, source)) return false;
  sync(target, source);
  return true;
}

function sameShape(a: Node, b: Node): boolean {
  if (a.childNodes.length !== b.childNodes.length) return false;
  for (let i = 0; i < a.childNodes.length; i++) {
    const x = a.childNodes[i] as Node;
    const y = b.childNodes[i] as Node;
    if (x.nodeName !== y.nodeName || !sameShape(x, y)) return false;
  }
  return true;
}

function sync(target: Node, source: Node): void {
  target.childNodes.forEach((child, i) => {
    const from = source.childNodes[i] as Node;
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.textContent !== from.textContent) child.textContent = from.textContent;
    } else if (child instanceof Element && from instanceof Element) {
      for (const attr of Array.from(child.attributes)) if (!from.hasAttribute(attr.name)) child.removeAttribute(attr.name);
      for (const attr of Array.from(from.attributes)) {
        if (child.getAttribute(attr.name) !== attr.value) child.setAttribute(attr.name, attr.value);
      }
      sync(child, from);
      syncChoice(child, from);
    }
  });
}

/** Elements may come from a template's inert document, so match by name, not class. */
function syncChoice(target: Element, source: Element): void {
  if (target.nodeName === "SELECT") {
    const marked = source.querySelector("option[selected]");
    const select = target as HTMLSelectElement;
    if (marked && select.value !== marked.getAttribute("value")) select.value = marked.getAttribute("value") ?? "";
  } else if (target.nodeName === "INPUT") {
    const input = target as HTMLInputElement;
    if ((input.type === "checkbox" || input.type === "radio") && input.checked !== source.hasAttribute("checked")) {
      input.checked = source.hasAttribute("checked");
    }
  }
}
