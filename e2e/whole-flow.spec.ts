// From a first visit to an empty list again, by keyboard alone (#363): a new game, quitting, continuing, loading and
// deleting. The mouse never moves.
import type { Locator, Page } from "@playwright/test";
import { difficultyScreen, expect, loadGameScreen, missionScreen, newGameScreen, pauseScreen, test, title } from "./helpers";

test.use({ start: "title", firstVisit: true, look: "illustrated" });

/** Goes on with Tab until this has the focus. */
async function tabTo(page: Page, control: Locator): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(control).toBeFocused();
}

const tick = async (page: Page) => Number(await page.locator("#view").getAttribute("data-tick"));

/** Esc, up to the last of the Pause screen's choices, and Enter. */
async function quit(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(pauseScreen(page).getByRole("button", { name: "Resume" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(pauseScreen(page).getByRole("button", { name: "Save and quit to title" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeVisible();
}

test("the keyboard alone goes from a first visit through a new game, quitting, continuing, loading and deleting", async ({ page }) => {
  const choice = (name: string | RegExp) => title(page).getByRole("button", { name });
  await expect(choice("New game")).toBeFocused();
  await expect(choice(/^Continue/)).toHaveCount(0);
  await expect(choice("Load game")).toHaveCount(0);

  // Three steps, each with its choice made: Enter takes it.
  await page.keyboard.press("Enter");
  await expect(newGameScreen(page).getByRole("radio", { name: "Campaign" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(difficultyScreen(page).getByRole("radio", { name: "Standard" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(difficultyScreen(page).getByRole("radio", { name: "Easy" })).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(missionScreen(page).getByRole("textbox", { name: "Mission name" })).toBeFocused();
  // What's typed takes the place of the name offered.
  await page.keyboard.type("First Watch");
  await page.keyboard.press("Enter");

  // The briefing is read out, and Enter begins.
  const briefing = page.getByRole("dialog", { name: "Chapter 1: Seed" });
  await expect(briefing).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(briefing).toBeHidden();
  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Easy");
  await expect.poll(() => tick(page)).toBeGreaterThan(10);

  await quit(page);
  const left = await tick(page);
  await expect(choice(/^Continue/)).toBeFocused();
  await expect(choice(/^Continue/)).toHaveText("ContinueFirst Watch · Campaign · Orbit 1");
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeHidden();
  // It goes on from there: no briefing again, and the clock runs.
  await expect.poll(() => tick(page)).toBeGreaterThan(left);
  await expect(briefing).toBeHidden();

  // Back to an Earlier point, which asks first.
  await quit(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(choice("Load game")).toBeFocused();
  await page.keyboard.press("Enter");
  const games = loadGameScreen(page);
  await expect(games.getByRole("radio", { name: /^First Watch/ })).toBeFocused();
  await tabTo(page, games.getByRole("radio", { name: "Latest · Orbit 1" }));
  await page.keyboard.press("ArrowDown");
  await expect(games.getByRole("radio", { name: "Start of chapter 1" })).toBeChecked();
  await tabTo(page, games.getByRole("button", { name: "Load", exact: true }));
  await page.keyboard.press("Enter");
  const question = page.getByRole("alertdialog", { name: "Go back to the start of chapter 1?" });
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await tabTo(page, question.getByRole("button", { name: "Go back" }));
  await page.keyboard.press("Enter");
  await expect(games).toBeHidden();
  await expect.poll(() => tick(page)).toBeLessThan(left);

  // Deleting asks too, and leaves the title as it was on the first visit.
  await quit(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await tabTo(page, games.getByRole("button", { name: "Delete…" }));
  await page.keyboard.press("Enter");
  const sure = page.getByRole("alertdialog", { name: "Delete First Watch?" });
  await expect(sure.getByRole("button", { name: "Keep it" })).toBeFocused();
  await tabTo(page, sure.getByRole("button", { name: "Delete", exact: true }));
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeVisible();
  await expect(choice("New game")).toBeFocused();
  await expect(choice(/^Continue/)).toHaveCount(0);
  await expect(choice("Load game")).toHaveCount(0);
});

test("a key held down answers once: not every screen that comes after", async ({ page }) => {
  const hold = async (key: string) => {
    for (let i = 0; i < 5; i++) {
      await page.keyboard.down(key);
      await page.waitForTimeout(50);
    }
    await page.keyboard.up(key);
  };
  await hold("Enter");
  await expect(newGameScreen(page)).toBeVisible();
  await hold("Enter");
  await expect(difficultyScreen(page)).toBeVisible();
  await hold("Escape");
  await expect(newGameScreen(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(missionScreen(page)).toBeVisible();
  // Launch, and the briefing is still there to read.
  await hold("Enter");
  const briefing = page.getByRole("dialog", { name: "Chapter 1: Seed" });
  await expect(briefing).toBeVisible();
  await hold("Enter");
  await expect(briefing).toBeHidden();
  await hold("Escape");
  await expect(pauseScreen(page)).toBeVisible();
});
