// The Title screen on the page (#356): the logo, what it offers, and the room it leaves for the station's portrait.
import type { Station } from "../sim";
import type { Area } from "../view/portrait";
import { logoSvg } from "../view/logo";
import { patchSvg } from "../view/patchArt";
import { DEMO, notInDemo } from "./demo";
import { desktop } from "./desktop";
import { esc } from "./html";
import { openGame, savedGames, type SavedGame } from "./savedGames";
import { titleOffer, type TitleChoice, type TitleOffer } from "./screens";

/** The game last pictured, as its line in the list was, and its station: read and drawn again only once that changes. */
let last: { line: string; station: Station } | null = null;

/** What to offer now, and the station to show behind it; a game whose save turns out not to be readable is passed over. */
export function readTitle(): { offer: TitleOffer; station: Station | null } {
  const broken = new Set<string>();
  for (;;) {
    const offer = titleOffer(savedGames().map((game) => (broken.has(game.id) ? { ...game, unreadable: true } : game)), desktop() !== undefined, (game) => notInDemo(game) === null);
    if (!offer.pictures) return { offer, station: null };
    const line = JSON.stringify(offer.pictures);
    if (last?.line === line) return { offer, station: last.station };
    const read = openGame(offer.pictures.id);
    if (read.ok) {
      last = { line, station: read.station };
      return { offer, station: read.station };
    }
    broken.add(offer.pictures.id);
  }
}

const continueItem = (game: SavedGame): string =>
  `<button type="button" class="menu-item" data-play="${esc(game.id)}"><span class="patch" aria-hidden="true">${patchSvg(game.mission)}</span>` +
  `<span>Continue<small>${esc(game.mission.name)} · ${game.campaign ? "Campaign" : "Sandbox"} · Orbit ${game.orbit}</small></span></button>`;
const ITEMS: Record<Exclude<TitleChoice, "continue">, string> = { "new game": "New game", "load game": "Load game", settings: "Settings", credits: "Credits", quit: "Quit to desktop" };

/** Fills the screen with what it offers. */
export function fillTitle({ choices, continues }: TitleOffer): void {
  (document.getElementById("title-name") as HTMLElement).innerHTML ||= logoSvg();
  (document.getElementById("demo-mark") as HTMLElement).hidden = !DEMO;
  (document.getElementById("title-menu") as HTMLElement).innerHTML = choices.map((choice) => (choice === "continue" ? continueItem(continues!) : `<button type="button" class="menu-item" ${choice === "quit" ? "data-quit" : `data-open="${choice}"`}>${ITEMS[choice]}</button>`)).join("");
}

let room: Area = { left: 0, top: 0, right: 1, bottom: 1 };
/** The part of the page beside the menu, for the station; as it last was, while another screen covers the title. */
export function roomForStation(): Area {
  const { right } = (document.getElementById("title-column") as HTMLElement).getBoundingClientRect();
  if (right === 0) return room;
  const { innerWidth: width, innerHeight: height } = window;
  const margin = Math.round(Math.min(width, height) * 0.06);
  room = { left: Math.round(Math.min(right + margin, width * 0.6)), top: margin, right: width - margin, bottom: height - margin };
  return room;
}
