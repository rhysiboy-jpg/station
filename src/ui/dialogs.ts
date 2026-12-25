// Dialogs over everything else on the page (#357): a question asked before anything is lost, and the mission's name and
// patch. The browser keeps the focus inside one, closes it on Esc, and gives the focus back afterwards.
import { keyUsed } from "./heldKey";

/** Shows a dialog and waits for it to close. What it was closed with, or "" if the player left it. */
export function answered(dialog: HTMLDialogElement): Promise<string> {
  dialog.returnValue = "";
  dialog.showModal();
  keyUsed();
  // Its keys are its own: neither the screen under it nor the game hears them.
  const quiet = (e: Event) => e.stopPropagation();
  dialog.addEventListener("keydown", quiet);
  return new Promise((done) =>
    dialog.addEventListener(
      "close",
      () => {
        dialog.removeEventListener("keydown", quiet);
        keyUsed();
        done(dialog.returnValue);
      },
      { once: true },
    ),
  );
}

export interface Question {
  title: string;
  /** What will happen, and what will be lost. */
  text: string;
  /** What the button that goes ahead says: the thing it does. */
  yes: string;
  /** What the button that doesn't says. It's the one chosen to begin with. */
  no: string;
}

/** Asks before something that can't be undone. Esc means no. */
export async function ask({ title, text, yes, no }: Question): Promise<boolean> {
  const dialog = document.getElementById("ask") as HTMLDialogElement;
  (document.getElementById("ask-title") as HTMLElement).textContent = title;
  (document.getElementById("ask-text") as HTMLElement).textContent = text;
  (dialog.querySelector('[value="yes"]') as HTMLElement).textContent = yes;
  (dialog.querySelector('[value="no"]') as HTMLElement).textContent = no;
  return (await answered(dialog)) === "yes";
}
