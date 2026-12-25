// The Load game screen on the page (#356): the saved games, the latest played first.
import { patchSvg } from "../view/patchArt";
import { gameWords, playedWords } from "./gameWords";
import { esc } from "./html";
import { savedGames, type SavedGame } from "./savedGames";

const line = (game: SavedGame): string =>
  `<button type="button" class="card saved-game" data-play="${esc(game.id)}"><span class="patch" aria-hidden="true">${patchSvg(game.mission)}</span>` +
  `<span class="saved-game-name">${esc(game.mission.name)}<small>${esc(gameWords(game))}</small></span><small>${esc(playedWords(game.playedAt))}</small></button>`;

/** Lists the saved games, to choose one to play. */
export function fillLoad(): void {
  (document.getElementById("load-list") as HTMLElement).innerHTML = savedGames().map(line).join("");
}
