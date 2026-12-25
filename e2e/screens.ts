// Ways through the game's screens (#356), for the browser tests and the benchmark: when a screen changes, it's
// followed here once.
import { expect, type Locator, type Page } from "@playwright/test";

/** The Title screen, by the game's own name. */
export const title = (page: Page): Locator => page.getByRole("dialog", { name: "Orbitwright" });
/** The New game screen. */
export const newGameScreen = (page: Page): Locator => page.getByRole("dialog", { name: "New game" });

/** Opens the station menu (#196), with New game, Export, Import and the settings, and returns it. */
export async function menu(page: Page): Promise<Locator> {
  const details = page.locator("#station-menu");
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  return details;
}

export interface NewGame {
  difficulty?: "Easy" | "Standard" | "Hard";
  orbit?: "Low Earth orbit" | "Geostationary";
  name?: string;
}

/** Opens the New game screen, from the title or over the game being played. */
export async function openNewGame(page: Page): Promise<Locator> {
  const atTitle = title(page).getByRole("button", { name: "New game" });
  if (await atTitle.isVisible()) await atTitle.click();
  else await (await menu(page)).getByRole("button", { name: "New game…" }).click();
  return newGameScreen(page);
}

/** Starts a new game, with what the screen offers but for these choices. */
export async function newGame(page: Page, mode: "Sandbox" | "Campaign", { difficulty, orbit, name }: NewGame = {}): Promise<void> {
  const screen = await openNewGame(page);
  if (difficulty) await screen.getByRole("radio", { name: difficulty }).check();
  if (orbit) await screen.getByRole("radio", { name: orbit }).check();
  if (name !== undefined) await screen.getByRole("textbox", { name: "Mission name" }).fill(name);
  await screen.getByRole("button", { name: new RegExp(`^${mode}`) }).click();
}

/** Opens the page again, and carries on the game that was being played. */
export async function carryOn(page: Page): Promise<void> {
  await page.reload();
  await title(page).getByRole("button", { name: /^Continue/ }).click();
  await expect(title(page)).toBeHidden();
}

/** Plays a saved game by its name, from the title's Load game. */
export async function playFromTitle(page: Page, name: string): Promise<void> {
  await title(page).getByRole("button", { name: "Load game" }).click();
  await page.getByRole("dialog", { name: "Load game" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();
}
