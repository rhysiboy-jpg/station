// The Load game screen on the page (#357): the saved games, the latest played first, and the chosen one's picture,
// where to start it from, and what can be done with it. What it says is startPoints.ts's.
import { canExport, summaryOf, type LoadResult, type Station } from "../sim";
import { patchSvg } from "../view/patchArt";
import { notInDemo } from "./demo";
import { ask } from "./dialogs";
import { gameWords, playedWords } from "./gameWords";
import { hostWords } from "./hostWords";
import { esc } from "./html";
import { changeMission } from "./missionPatch";
import { deleteGame, earlierPoints, keepGame, newGameId, openGame, renameGame, savedGames, type EarlierPoint, type Kept, type SavedGame } from "./savedGames";
import { exportStation, importStation } from "./saves";
import { deleting, firstPoint, gameNote, goingBack } from "./startPoints";

export interface LoadScreenActions {
  /** Plays this game, from here. */
  play(id: string, station: Station): void;
  /** Draws a station's picture on a canvas; nothing for null. */
  picture(canvas: HTMLCanvasElement, station: Station | null): void;
  /** There are no games left to load. */
  empty(): void;
  say(text: string, bad?: boolean): void;
}

/** What a game that couldn't be kept says. */
const NOT_KEPT: Partial<Record<Kept, string>> = { full: hostWords().noRoomFor, blocked: hostWords().wontKeep };
/** How long a game stays chosen before it's read and drawn: going down the list with a key held doesn't draw them all. */
const SETTLE_MS = 120;

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const card = (game: SavedGame, chosen: boolean): string =>
  `<label class="card choice saved-game"><input type="radio" name="saved-game" value="${esc(game.id)}"${chosen ? " checked data-first" : ""} />` +
  `<span class="patch" aria-hidden="true">${patchSvg(game.mission)}</span>` +
  `<span class="saved-game-name">${esc(game.mission.name)}<small>${esc(gameWords(game))}</small></span><small>${esc(playedWords(game.playedAt))}</small></label>`;

const pointValue = (point: EarlierPoint | "latest") => (point === "latest" ? point : `${point.kind}.${point.number}`);
const pick = (point: EarlierPoint, chosen: boolean, words: string): string =>
  `<label class="pick choice"><input type="radio" name="start-from" value="${pointValue(point)}" aria-label="${esc(words)}"${chosen ? " checked" : ""} />${point.number}</label>`;

/** Where the game can start from: its latest save, and one row each for its chapters and its last orbits. */
function startFrom(game: SavedGame, points: EarlierPoint[]): string {
  const first = firstPoint(game, points);
  const chosen = (point: EarlierPoint | "latest") => first !== null && pointValue(first) === pointValue(point);
  const row = (kind: EarlierPoint["kind"], title: string) => {
    const these = points.filter((p) => p.kind === kind);
    return these.length === 0 ? "" : `<div class="picks"><span aria-hidden="true">${title}</span>${these.map((p) => pick(p, chosen(p), `${title} ${p.number}`)).join("")}</div>`;
  };
  return (
    `<legend>Start from</legend>` +
    `<label class="choice row"><input type="radio" name="start-from" value="latest"${chosen("latest") ? " checked" : ""}${game.unreadable ? " disabled" : ""} />Latest · Orbit ${game.orbit}</label>` +
    row("chapter", "Start of chapter") +
    row("orbit", "Back to orbit")
  );
}

export function bindLoadScreen(actions: LoadScreenActions): {
  /** Lists the games as they are now, the latest played chosen. */
  fill(): void;
} {
  const form = el<HTMLFormElement>("load-form");
  const list = el("load-list");
  const from = el("load-from");
  const picture = el<HTMLCanvasElement>("load-picture");
  const button = { load: form.querySelector('[type="submit"]') as HTMLButtonElement, rename: el<HTMLButtonElement>("load-rename"), export: el<HTMLButtonElement>("load-export") };
  let games: SavedGame[] = [];
  let chosen = "";
  let settling = 0;
  /** What was last read, for what's chosen. */
  let read: { key: string; result: LoadResult } | null = null;

  const game = () => games.find((g) => g.id === chosen);
  const checkedIn = (host: Element) => host.querySelector<HTMLInputElement>("input:checked")?.value;
  const point = (): EarlierPoint | undefined => {
    const [kind, number] = (checkedIn(from) ?? "latest").split(".");
    return number === undefined ? undefined : { kind: kind as EarlierPoint["kind"], number: Number(number) };
  };
  /** The station as it would start. */
  const station = (): LoadResult => {
    const [id, at] = [chosen, point()];
    const key = `${id}/${at ? pointValue(at) : "latest"}`;
    if (read?.key !== key) read = { key, result: openGame(id, at) };
    return read.result;
  };

  /** Reads and draws what's chosen, once the player has stopped at it. */
  const settle = (): void => {
    clearTimeout(settling);
    settling = window.setTimeout(() => {
      if (!game() || form.closest("[hidden]")) return;
      const result = station();
      actions.picture(picture, result.ok ? result.station : null);
      // Its latest save turned out not to be readable: the list says so from now on.
      if (!result.ok && !point() && !game()?.unreadable) fill();
    }, SETTLE_MS);
  };

  /** The demo can't go on with every game's latest save, but may with its Earlier points. */
  const allowLoad = (): void => {
    const now = game();
    button.load.disabled = !now || firstPoint(now, earlierPoints(now.id)) === null || (!point() && notInDemo(now) !== null);
  };

  const showChosen = (): void => {
    const now = game();
    if (!now) return;
    const points = earlierPoints(now.id);
    el("load-name").textContent = now.mission.name;
    const note = el("load-note");
    note.textContent = [notInDemo(now), gameNote(now, points)].filter(Boolean).join(" ");
    note.hidden = note.textContent === "";
    from.innerHTML = startFrom(now, points);
    const nowhere = firstPoint(now, points) === null;
    allowLoad();
    // Its name is in its save, so one that can't be read keeps the name it has.
    button.rename.disabled = now.unreadable ?? false;
    button.export.disabled = nowhere || !canExport(now);
    settle();
  };

  /** `focus`: puts the focus on the chosen game, or leaves it there if that's where it was. */
  function fill(focus = list.contains(document.activeElement)): void {
    games = savedGames();
    read = null;
    if (!game()) chosen = games[0]?.id ?? "";
    list.innerHTML = '<legend class="unseen">Saved games</legend>' + games.map((g) => card(g, g.id === chosen)).join("");
    if (focus) list.querySelector<HTMLInputElement>("input:checked")?.focus();
    showChosen();
  }

  list.addEventListener("change", () => {
    chosen = checkedIn(list) ?? chosen;
    showChosen();
  });
  from.addEventListener("change", () => {
    allowLoad();
    settle();
  });

  const load = async (): Promise<void> => {
    const now = game();
    const at = point();
    if (!now || button.load.disabled) return;
    const result = station();
    const why = result.ok && notInDemo(summaryOf(result.station));
    if (why) return actions.say(why, true);
    const question = at && goingBack(now, at);
    if (question && !(await ask(question))) return;
    if (result.ok) return actions.play(now.id, result.station);
    actions.say(`${now.mission.name} couldn't be opened: ${result.message}`, true);
    fill();
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    void load();
  });
  list.addEventListener("dblclick", () => void load());

  button.rename.addEventListener("click", async () => {
    const now = game();
    const mission = now && (await changeMission(now.mission));
    if (!now || !mission) return;
    const why = NOT_KEPT[renameGame(now.id, mission)];
    if (why) actions.say(`${now.mission.name} couldn't be renamed: ${why}`, true);
    fill();
  });
  button.export.addEventListener("click", () => {
    const result = station();
    if (!result.ok) return actions.say(`${game()?.mission.name} couldn't be exported: ${result.message}`, true);
    exportStation(result.station);
    actions.say(`${result.station.mission.name} exported.`);
  });
  el("load-delete").addEventListener("click", async () => {
    const now = game();
    if (!now || !(await ask(deleting(now, earlierPoints(now.id))))) return;
    // The one after it is chosen next, or the one before if it was the last.
    const at = games.indexOf(now);
    const next = games[at + 1] ?? games[at - 1];
    deleteGame(now.id);
    chosen = next?.id ?? "";
    actions.say(`${now.mission.name} deleted.`);
    if (next) fill(true);
    else actions.empty();
  });

  const file = el<HTMLInputElement>("import-file");
  el("load-import").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const picked = file.files?.[0];
    file.value = "";
    if (!picked) return;
    const result = await importStation(picked);
    if (!result.ok) return actions.say(`Couldn't import ${picked.name}: ${result.message}`, true);
    const refused = notInDemo(summaryOf(result.station));
    if (refused) return actions.say(`Couldn't import ${picked.name}: ${refused}`, true);
    const id = newGameId();
    // The browser tests bring one in with a game being played, where no button does: it's played at once.
    if (form.closest("[hidden]")) actions.play(id, result.station);
    else {
      const why = NOT_KEPT[keepGame(id, result.station)];
      if (why) return actions.say(`Couldn't import ${picked.name}: ${why}`, true);
      chosen = id;
      fill(true);
    }
    actions.say(`Imported ${picked.name}.`);
  });

  return {
    fill: () => {
      chosen = "";
      fill();
    },
  };
}
