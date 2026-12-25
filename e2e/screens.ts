// Ways through the game's screens (#356), for the browser tests and the benchmark: when a screen changes, it's
// followed here once.
import { expect, type Locator, type Page } from "@playwright/test";

/** The Title screen, by the game's own name. */
export const title = (page: Page): Locator => page.getByRole("dialog", { name: "Orbitwright" });
/** The three screens of a new game (#358). */
export const newGameScreen = (page: Page): Locator => page.getByRole("dialog", { name: "New game" });
export const difficultyScreen = (page: Page): Locator => page.getByRole("dialog", { name: "How hard should it be?" });
export const missionScreen = (page: Page): Locator => page.getByRole("dialog", { name: "Name your mission" });
/** The Load game screen. */
export const loadGameScreen = (page: Page): Locator => page.getByRole("dialog", { name: "Load game" });

/** The Settings and Credits screens (#359). */
export const settingsScreen = (page: Page): Locator => page.getByRole("dialog", { name: "Settings" });
export const creditsScreen = (page: Page): Locator => page.getByRole("dialog", { name: "Credits" });

/** The Pause screen, and This game (#360). */
export const pauseScreen = (page: Page): Locator => page.getByRole("dialog", { name: "Paused" });
export const thisGameScreen = (page: Page): Locator => page.getByRole("dialog", { name: "This game" });

/** Opens the Pause screen over the game being played, if it isn't open already. */
export async function openPause(page: Page): Promise<Locator> {
  if (!(await pauseScreen(page).isVisible())) await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(pauseScreen(page)).toBeVisible();
  return pauseScreen(page);
}

/** Back to the game from the Pause screen. */
export async function resume(page: Page): Promise<void> {
  await pauseScreen(page).getByRole("button", { name: "Resume" }).click();
  await expect(pauseScreen(page)).toBeHidden();
}

/** Opens This game, over the game being played. */
export async function openThisGame(page: Page): Promise<Locator> {
  await (await openPause(page)).getByRole("button", { name: /^This game/ }).click();
  await expect(thisGameScreen(page)).toBeVisible();
  return thisGameScreen(page);
}

/** Leaves the game being played, saved, for the title; or stays there. */
export async function quitToTitle(page: Page): Promise<Locator> {
  if (!(await atTitle(page))) await (await openPause(page)).getByRole("button", { name: "Save and quit to title" }).click();
  await expect(title(page)).toBeVisible();
  return title(page);
}

export interface NewGame {
  difficulty?: "Easy" | "Standard" | "Hard";
  orbit?: "Low Earth orbit" | "Geostationary";
  name?: string;
}

/** Whether the page is at the title or a game is being played, once it has opened. */
async function atTitle(page: Page): Promise<boolean> {
  const [screen, playing] = [title(page), page.locator("#open-pause")];
  await expect.poll(async () => (await screen.isVisible()) || (await playing.isVisible())).toBe(true);
  return screen.isVisible();
}

/** Opens the New game screen, leaving any game being played. */
export async function openNewGame(page: Page): Promise<Locator> {
  await (await quitToTitle(page)).getByRole("button", { name: "New game" }).click();
  return newGameScreen(page);
}

/** Opens New game and goes on to its second step. */
export async function toDifficulty(page: Page, mode: "Sandbox" | "Campaign"): Promise<Locator> {
  const screen = await openNewGame(page);
  await screen.getByRole("radio", { name: mode }).check();
  await screen.getByRole("button", { name: "Next" }).click();
  return difficultyScreen(page);
}

/** Opens New game and goes on to its last step, with what's offered but for these choices. */
export async function toMission(page: Page, mode: "Sandbox" | "Campaign", { difficulty, orbit, name }: NewGame = {}): Promise<Locator> {
  const screen = await toDifficulty(page, mode);
  if (difficulty) await screen.getByRole("radio", { name: difficulty }).check();
  if (orbit) await screen.getByRole("radio", { name: orbit }).check();
  await screen.getByRole("button", { name: "Next" }).click();
  if (name !== undefined) await missionScreen(page).getByRole("textbox", { name: "Mission name" }).fill(name);
  return missionScreen(page);
}

/** Starts a new game, with what's offered but for these choices. */
export async function newGame(page: Page, mode: "Sandbox" | "Campaign", choices: NewGame = {}): Promise<void> {
  await (await toMission(page, mode, choices)).getByRole("button", { name: "Launch" }).click();
}

/** Opens the page again, and carries on the game that was being played. */
export async function carryOn(page: Page): Promise<void> {
  await page.reload();
  await title(page).getByRole("button", { name: /^Continue/ }).click();
  await expect(title(page)).toBeHidden();
}

/** Opens the Load game screen, leaving any game being played. */
export async function openLoadGame(page: Page): Promise<Locator> {
  await (await quitToTitle(page)).getByRole("button", { name: "Load game" }).click();
  await expect(loadGameScreen(page)).toBeVisible();
  return loadGameScreen(page);
}

/** Plays a saved game by its name, as it was left. */
export async function playSaved(page: Page, name: string): Promise<void> {
  const screen = await openLoadGame(page);
  await screen.getByRole("radio", { name: new RegExp(`^${name}`) }).check();
  await screen.getByRole("button", { name: "Load", exact: true }).click();
  await expect(screen).toBeHidden();
}

/** Opens Settings, from the title or over the game being played. */
export async function openSettings(page: Page): Promise<Locator> {
  const from = (await atTitle(page)) ? title(page) : await openPause(page);
  await from.getByRole("button", { name: "Settings" }).click();
  await expect(settingsScreen(page)).toBeVisible();
  return settingsScreen(page);
}

/** A setting's choice, by their names on the Settings screen. */
export const setting = (page: Page, name: string, choice: string): Locator => settingsScreen(page).getByRole("radiogroup", { name, exact: true }).getByRole("radio", { name: choice, exact: true });

/** Chooses settings by their names on the screen, `{ Look: "Schematic" }`, and goes back to the title or the game. */
export async function chooseSettings(page: Page, choices: Record<string, string>): Promise<void> {
  const screen = await openSettings(page);
  for (const [name, choice] of Object.entries(choices)) await setting(page, name, choice).check();
  await screen.getByRole("button", { name: "Back" }).click();
  await expect(screen).toBeHidden();
  if (!(await atTitle(page))) await resume(page);
}
