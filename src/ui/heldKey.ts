// A key held down answers what it was pressed on, and nothing that comes after it (#363). Without this, holding Enter
// at the title went right through a new game, and holding Esc opened and closed the Pause screen over and over.
let listening = false;
let used = false;

/** Something else has the keyboard now: the key that brought it does nothing more until it's pressed again. */
export function keyUsed(): void {
  used = true;
  if (listening) return;
  listening = true;
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.repeat) used = false;
      else if (used) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
}
