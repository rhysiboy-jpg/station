// One layer of the page to itself (#356), for the screens over the game and for Camera mode.

/**
 * Nothing but this layer takes a click, a key or the focus, until it's let go. A layer opened over another leaves what
 * was already waiting as it was. The message line stays: it's only read, and it must be heard. Dialogs open over any.
 */
export function onlyThis(layer: HTMLElement): () => void {
  const others = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== layer && el.id !== "message" && !(el instanceof HTMLDialogElement) && !el.inert);
  // The one it opens over had this one waiting too.
  const waiting = layer.inert;
  for (const el of others) el.inert = true;
  layer.inert = false;
  return () => {
    for (const el of others) el.inert = false;
    layer.inert = waiting;
  };
}
