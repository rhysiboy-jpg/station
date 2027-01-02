// The demo's end on the page (#414): what the player has built, what comes next, and how to get the full game. Said once,
// when the demo's last chapter is finished.
import { chaptersAfterDemo, DEMO_CHAPTERS, type Station } from "../sim";
import { STORE_PAGE } from "./demo";

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** What's said at the end of the demo with this station. */
export function demoOverWords(station: Station): { done: string; next: string; store: string } {
  const after = chaptersAfterDemo();
  return {
    done: `You've finished the demo's ${DEMO_CHAPTERS} chapters, and ${station.mission.name} is a working science station.`,
    next: `The full game has ${after.length} more chapters, starting with “${after[0]?.title}”. Debris holes your modules, worn equipment catches fire, rival blocs compete for your results, and in the end your station has to live without supplies from Earth.`,
    store: STORE_PAGE ? "" : "The full game is coming to Steam.",
  };
}

/** Fills the screen with this station, just before it shows. */
export function fillDemoOver(station: Station, picture: (canvas: HTMLCanvasElement, station: Station) => void): void {
  const words = demoOverWords(station);
  el("demo-done").textContent = words.done;
  el("demo-next").textContent = words.next;
  el("demo-coming").textContent = words.store;
  el("demo-coming").hidden = words.store === "";
  const store = el<HTMLAnchorElement>("demo-store");
  store.hidden = STORE_PAGE === null;
  if (STORE_PAGE) store.href = STORE_PAGE;
  picture(el<HTMLCanvasElement>("demo-picture"), station);
}
