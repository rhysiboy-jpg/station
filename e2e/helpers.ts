// Shared browser test helpers (#109): the fixture that sets each test up, and
// ways to click, load a game state, and open a campaign window.
import { expect as baseExpect, test as base, type Locator, type Page } from "@playwright/test";
import { saveStation, summaryOf, type Station } from "../src/sim";
import { screenPoint } from "./pixels";
import { newGame, title } from "./screens";

export {
  carryOn,
  chooseSettings,
  creditsScreen,
  difficultyScreen,
  loadGameScreen,
  missionScreen,
  newGame,
  newGameScreen,
  openLoadGame,
  openNewGame,
  openPause,
  openSettings,
  openThisGame,
  pauseScreen,
  playSaved,
  quitToTitle,
  resume,
  setting,
  settingsScreen,
  thisGameScreen,
  title,
  toDifficulty,
  toMission,
} from "./screens";

const expect = baseExpect;

/** How a test starts: in a new sandbox (the default), or at the title to choose for itself. */
export type Start = "sandbox" | "title";

/**
 * Every browser test's setup, chosen by option rather than by its title:
 * `test.use({ start: "title" })` for a campaign test, and
 * `test.use({ firstVisit: true })` to keep the tour, `test.use({ look: "illustrated" })`
 * for the Illustrated look (#267), and `test.use({ textSize: "larger" })` for larger text (#361).
 * `test.use({ desktop: true })` gives the page what the desktop version does (#404, #406), and `window.asked` notes what
 * the game asked of its window.
 * Tests use the Schematic look otherwise, so they see the plain grid. Page errors fail the test.
 */
export const test = base.extend<{ start: Start; firstVisit: boolean; look: "illustrated" | "schematic"; textSize: "normal" | "large" | "larger"; desktop: boolean }>({
  start: ["sandbox", { option: true }],
  firstVisit: [false, { option: true }],
  look: ["schematic", { option: true }],
  textSize: ["normal", { option: true }],
  desktop: [false, { option: true }],
  page: async ({ page, start, firstVisit, look, textSize, desktop }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Start each test from a clean station; the tour is skipped except on a first visit.
    await page.addInitScript(
      ({ tourDone, look, textSize }) => {
        if (!sessionStorage.getItem("e2e-started")) {
          localStorage.clear();
          if (tourDone) localStorage.setItem("orbitwright.tour", "done");
          localStorage.setItem("orbitwright.look", look);
          localStorage.setItem("orbitwright.textSize", textSize);
          sessionStorage.setItem("e2e-started", "1");
        }
      },
      { tourDone: !firstVisit, look, textSize },
    );
    if (desktop) await page.addInitScript(asDesktop);
    await page.goto("/");
    await expect(page.locator("#view canvas")).toBeVisible();
    // The game opens at the title; most tests play the sandbox.
    await expect(title(page)).toBeVisible();
    if (start === "sandbox") await newGame(page, "Sandbox");
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

/** Stands in for the desktop version's preload script. Runs in the page; its files are the browser's storage, so a test can set them as ever. */
function asDesktop(): void {
  const asked: string[] = [];
  const heard: Record<string, (on: boolean) => void> = {};
  Object.assign(window, {
    asked,
    heard,
    desktop: {
      computer: () => ["Earthstar 0.0.0 (abcdef0), win32 10.0", "Processor: A test processor, 8 threads"],
      log: { note: () => undefined, open: () => asked.push("log") },
      files: {
        all: () => ({ ...localStorage }),
        write: (key: string, text: string) => {
          if (sessionStorage.getItem("no-room") && key.startsWith("orbitwright.game")) return "full";
          localStorage.setItem(key, text);
          return "kept";
        },
        forget: (key: string) => localStorage.removeItem(key),
        settle: () => false,
      },
      window: {
        fullscreen: (on: boolean) => asked.push(on ? "fullscreen" : "window"),
        onFullscreen: (changed: (on: boolean) => void) => (heard.fullscreen = changed),
        onClose: (closing: () => void) => (heard.close = closing),
        asking: (open: boolean) => asked.push(open ? "asking" : "answered"),
        quit: () => asked.push("quit"),
      },
      achieved: (achievements: string[]) => asked.push(...achievements),
    },
  });
}

/** Clicks the centre of grid cell (x, y), or an offset in pixels from it, at the current camera and zoom. */
export async function clickCell(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const point = await screenPoint(page, x, y, dx, dy);
  await page.mouse.click(point.x, point.y);
}

/** A campaign opens with mission control's briefing over the middle of the screen: read it and begin. */
export async function closeBriefing(page: Page): Promise<void> {
  await page.getByRole("dialog", { name: /^Chapter \d/ }).getByRole("button", { name: "Begin" }).click();
}

/** Opens a campaign window from the bottom bar (if it isn't open already) and returns its contents. */
export async function win(page: Page, id: "chapter" | "contracts" | "launches" | "jobs" | "development" | "cargo" | "money") {
  const button = page.locator(`#toolbar [data-window="${id}"]`);
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  return page.locator(id === "money" ? "#economy" : `#${id}`);
}

/** Imports a saved station over whatever is being played, which goes on at once with this one. */
export async function importSave(page: Page, station: Station | string, name = "station.json"): Promise<void> {
  const save = typeof station === "string" ? station : saveStation(station);
  await page.locator("#import-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(save) });
}

/** A game to find in the browser: a station, and with it any Earlier points, by their names in storage ("orbit.3"). */
export interface KeptGame {
  station: Station;
  points?: Record<string, Station>;
  unreadable?: true;
}

/** Opens the page at the title with only these saved games in the browser, named g0, g1 and so on, the last played first. */
export async function withGames(page: Page, ...games: (Station | KeptGame)[]): Promise<void> {
  const kept = games.map((game) => ("station" in game ? game : { station: game }));
  const lines = kept.map(({ station, unreadable }, i) => ({ id: `g${i}`, ...summaryOf(station), playedAt: Date.now() - i * 26 * 3_600_000, ...(unreadable ? { unreadable } : {}) }));
  const saves = kept.flatMap(({ station, points, unreadable }, i) => [
    [`g${i}`, unreadable ? "{}" : saveStation(station)],
    ...Object.entries(points ?? {}).map(([point, at]) => [`g${i}.${point}`, saveStation(at)]),
  ]) as [string, string][];
  await page.evaluate(
    ({ lines, saves }) => {
      for (const key of Object.keys(localStorage)) if (key.startsWith("orbitwright.game")) localStorage.removeItem(key);
      localStorage.setItem("orbitwright.games", JSON.stringify(lines));
      for (const [id, save] of saves) localStorage.setItem(`orbitwright.game.${id}`, save);
    },
    { lines, saves },
  );
  await page.reload();
  await expect(title(page)).toBeVisible();
}

/** Opens an entry of a list, if it isn't open already, and returns it. */
export async function openEntry(entry: Locator): Promise<Locator> {
  const face = entry.locator(".entry-face");
  if ((await face.getAttribute("aria-expanded")) !== "true") await face.click();
  await expect(face).toHaveAttribute("aria-expanded", "true");
  return entry;
}

/** Opens one of a panel's folded groups by its name, if it isn't open already, and returns it. */
export async function openGroup(panel: Locator, name: string): Promise<Locator> {
  const face = panel.locator(".group-face", { hasText: new RegExp(`^${name}`) });
  if ((await face.getAttribute("aria-expanded")) !== "true") await face.click();
  await expect(face).toHaveAttribute("aria-expanded", "true");
  return panel.locator(".group.open");
}

/** Opens one of a module's pieces of equipment, in its details, and returns its row. */
export async function openPiece(page: Page, name: string): Promise<Locator> {
  const row = (await openGroup(page.locator("#inspector"), "Equipment")).locator(".piece", { hasText: name }).first();
  if ((await row.locator(".piece-face").getAttribute("aria-expanded")) !== "true") await row.locator(".piece-face").click();
  return page.locator("#inspector .piece.open");
}

/** This station under another mission's name. */
export const named = (station: Station, name: string): Station => ({ ...station, mission: { ...station.mission, name } });

/** Starts a campaign from the title, then opens this one over it, paused with its briefing read. */
export async function load(page: Page, station: Station | string, name: string): Promise<void> {
  await newGame(page, "Campaign");
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await importSave(page, station, name);
  await closeBriefing(page);
}

/**
 * The controls in sight that a player couldn't get at: scrolled to within whatever holds them, they're off the
 * screen or under something else. With an overlay open on part of the page, `within` says which part to look at.
 */
export const outOfReach = (page: Page, within = "body"): Promise<string[]> =>
  page.evaluate((within) => {
    const name = (el: Element) => `${el.closest("[id]")?.id ?? ""} › ${el.getAttribute("aria-label") ?? (el.textContent!.trim().slice(0, 40) || el.getAttribute("value") || el.tagName)}`;
    const missed: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(`${within} :is(button, input, select, a[href])`)) {
      if (!el.checkVisibility() || el.closest("[inert]") || getComputedStyle(el).pointerEvents === "none") continue;
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const { x, y, width, height } = el.getBoundingClientRect();
      const there = document.elementFromPoint(x + width / 2, y + height / 2);
      // Nothing but what's meant to scroll may have moved.
      const page = document.scrollingElement!;
      const moved = page.scrollTop + page.scrollLeft + document.body.scrollTop + document.body.scrollLeft > 0;
      if (moved) for (const root of [page, document.body]) root.scrollTo(0, 0);
      if (moved || !there || !el.contains(there)) missed.push(`${name(el)}${there && !moved ? ` (under ${name(there)})` : " (off the screen)"}`);
    }
    return missed;
  }, within);

export const pressed = (page: Page, speed: number) => expect(page.locator(`[data-speed="${speed}"]`)).toHaveAttribute("aria-pressed", "true");

// Part readout, the Power gauge, and progress fills (#67, #68, #69).

/** Moves the pointer to an offset (in pixels) from the centre of grid cell (x, y) at the starting camera. */
export async function pointAt(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const point = await screenPoint(page, x, y, dx, dy);
  await page.mouse.move(point.x, point.y);
}
