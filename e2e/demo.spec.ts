// The free demo (#414), in a build of its own: where it ends, and that there's no way past.
import type { Page } from "@playwright/test";
import { CHAPTERS, createCampaign, createStation, DEMO_CHAPTERS, loadStation, type Station } from "../src/sim";
import { closeBriefing, expect, importSave, loadGameScreen, named, newGameScreen, openLoadGame, openNewGame, openPause, openSettings, outOfReach, test, title, toDifficulty, withGames } from "./helpers";

test.use({ start: "title", baseURL: "http://localhost:4174/" });

const inChapter = (chapter: number, name: string, milestonesMet: number[] = []): Station => {
  const station = named(createCampaign(7), name);
  return { ...station, campaign: { ...station.campaign!, chapter, milestonesMet } };
};
/** Everything in the demo's last chapter done: the next tick finishes it. */
const nearlyOver = inChapter(DEMO_CHAPTERS, "Almost There", CHAPTERS[DEMO_CHAPTERS - 1]!.milestones.map((_, i) => i));
const past = inChapter(DEMO_CHAPTERS + 1, "Further On");

const end = (page: Page) => page.getByRole("dialog", { name: "That's the end of the demo" });
const message = (page: Page) => page.locator("#message");

test("it ends when chapter 2 does, with the game saved where the full game goes on", async ({ page }) => {
  await withGames(page, nearlyOver);
  await title(page).getByRole("button", { name: /^Continue/ }).click();
  await closeBriefing(page);
  await expect(end(page)).toBeVisible();
  await expect(end(page)).toContainText("Almost There");
  await expect(end(page)).toContainText(CHAPTERS[DEMO_CHAPTERS]!.title);
  await expect(page.locator("#briefing")).toBeHidden();
  expect(await outOfReach(page, '[data-screen="demo over"]')).toEqual([]);

  // It's all in sight, in the smallest window and with the largest words.
  const hidden = () => page.locator(".demo-words").evaluate((words) => words.scrollHeight - words.clientHeight);
  for (const [width, height, size] of [[1024, 600, "normal"], [1280, 800, "larger"]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate((size) => (document.documentElement.dataset.textSize = size), size);
    expect(await hidden(), `${width}×${height}, ${size} words`).toBeLessThanOrEqual(0);
  }

  // Nothing leads back into the game, and no time passes.
  const kept = () => page.evaluate(() => localStorage.getItem("orbitwright.game.g0")!);
  const before = await kept();
  for (const key of ["Escape", "n", "3"]) await page.keyboard.press(key);
  await page.waitForTimeout(500);
  await expect(end(page)).toBeVisible();
  const read = loadStation(before);
  expect(read.ok && read.station.campaign?.chapter).toBe(DEMO_CHAPTERS + 1);

  await end(page).getByRole("button", { name: "Back to title" }).click();
  await expect(title(page)).toBeVisible();
  expect(await kept()).toBe(before);
  // Said once: the title goes on to something that can be played.
  await expect(title(page).getByRole("button", { name: /^Continue/ })).toHaveCount(0);
  await openLoadGame(page);
  await expect(loadGameScreen(page)).toContainText("It carries on in the full game.");
  await expect(loadGameScreen(page).getByRole("button", { name: "Load", exact: true })).toBeDisabled();
});

test("a game from past the end can't be imported, nor its Earlier points played", async ({ page }) => {
  await withGames(page, { station: past, points: { "chapter.1": inChapter(1, "Further On"), "chapter.3": past } });
  const load = await openLoadGame(page);
  for (const [station, why] of [[past, "past the end of the demo"], [createStation(), "The Sandbox is in the full game"], [createCampaign(7, "standard", "GEO"), "Geostationary orbit is in the full game"]] as const) {
    await importSave(page, station);
    await expect(message(page)).toContainText(why);
  }
  await expect(load.locator(".saved-game")).toHaveCount(1);
  await load.getByRole("radio", { name: "Start of chapter 3" }).check();
  await load.getByRole("button", { name: "Load", exact: true }).click();
  await expect(message(page)).toContainText("past the end of the demo");
  await expect(load).toBeVisible();
  // One from before the end plays, once the player agrees to lose the later save.
  await load.getByRole("radio", { name: "Start of chapter 1" }).check();
  await load.getByRole("button", { name: "Load", exact: true }).click();
  await page.getByRole("button", { name: "Go back" }).click();
  await closeBriefing(page);
  await openPause(page);
});

test("it says it's the demo, and what's only in the full game", async ({ page }) => {
  await expect(page).toHaveTitle("Earthstar Demo");
  await expect(title(page).getByText("Demo", { exact: true })).toBeVisible();
  await openNewGame(page);
  await expect(newGameScreen(page).getByRole("radio", { name: /^Sandbox\s+In the full game/ })).toBeDisabled();
  await newGameScreen(page).getByRole("button", { name: "Back" }).click();
  await expect((await toDifficulty(page, "Campaign")).getByRole("radio", { name: /^Geostationary/ })).toBeDisabled();
  await expect(page.locator("#orbit-choices")).toContainText("In the full game");
});

test("the speed test (#417) runs in the demo, on stations of its own", async ({ page }) => {
  await page.goto("/?speed-test=0.05");
  await (await openSettings(page)).getByRole("button", { name: "Speed test" }).click();
  await page.keyboard.press("Enter");
  const tick = async () => Number(await page.locator("#view").getAttribute("data-tick"));
  await expect.poll(tick).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: /^Earthstar (runs|is) / })).toBeVisible({ timeout: 60_000 });
  await expect(end(page)).toBeHidden();
});
