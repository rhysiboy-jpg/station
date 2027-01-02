// What only the desktop version offers (#406), with a stand-in for its window. desktop/check.spec.ts tries the real one.
import type { Page } from "@playwright/test";
import { createCampaign } from "../src/sim";
import { carryOn, chooseSettings, expect, newGame, openPause, openSettings, pauseScreen, setting, settingsScreen, test, title, withGames } from "./helpers";

test.use({ start: "title" });
type Asked = { asked: string[]; heard: { close(): void; fullscreen(on: boolean): void } };
const asked = (page: Page) => page.evaluate(() => (window as unknown as Asked).asked);

test("none of it is there in a browser", async ({ page }) => {
  await expect(title(page).getByRole("button", { name: "Credits" })).toBeVisible();
  await expect(title(page).getByRole("button", { name: /desktop/ })).toHaveCount(0);
  const settings = await openSettings(page);
  await expect(settings.getByRole("radiogroup", { name: "Screen" })).toHaveCount(0);
  await page.keyboard.press("Alt+Enter");
  await page.keyboard.press("Escape");
  await newGame(page, "Sandbox");
  await expect((await openPause(page)).getByRole("button", { name: /desktop/ })).toBeHidden();
});

test.describe("in the desktop version", () => {
  test.use({ desktop: true });

  test("the game fills the screen or not, from Settings or with Alt+Enter, and Settings says which", async ({ page }) => {
    await openSettings(page);
    await expect(setting(page, "Screen", "Window")).toBeChecked();
    await setting(page, "Screen", "Fullscreen").check();
    expect((await asked(page)).at(-1)).toBe("fullscreen");
    await page.keyboard.press("Alt+Enter");
    await expect(setting(page, "Screen", "Window")).toBeChecked();
    expect((await asked(page)).at(-1)).toBe("window");
    await expect(settingsScreen(page)).toBeVisible();
    // Changed by some other way than the game's.
    await page.evaluate(() => (window as unknown as Asked).heard.fullscreen(true));
    await expect(setting(page, "Screen", "Fullscreen")).toBeChecked();
    await page.keyboard.press("Escape");
    // It doesn't press what the focus is on.
    await page.keyboard.press("Alt+Enter");
    await expect(title(page)).toBeVisible();
    expect((await asked(page)).at(-1)).toBe("window");
    await newGame(page, "Sandbox");
    await page.keyboard.press("Alt+Enter");
    await chooseSettings(page, { Screen: "Fullscreen" });
  });

  test("the title and the Pause screen quit, and the game is saved first", async ({ page }) => {
    await title(page).getByRole("button", { name: "Quit to desktop" }).click();
    expect(await asked(page)).toEqual(["quit"]);
    await newGame(page, "Sandbox", { name: "Kept" });
    await openPause(page);
    await expect(pauseScreen(page).getByRole("button", { name: "Save and quit to desktop" })).toHaveAccessibleDescription("Your game is saved, then closes.");
    await pauseScreen(page).getByRole("button", { name: "Save and quit to desktop" }).click();
    await expect.poll(() => asked(page)).toEqual(["quit", "quit"]);
    expect(await page.evaluate(() => localStorage.getItem("orbitwright.games"))).toContain("Kept");
  });

  test("a saved game gives the achievements it had already earned (#418)", async ({ page }) => {
    const start = createCampaign(1);
    await withGames(page, { ...start, campaign: { ...start.campaign!, chapter: 3 } });
    expect(await asked(page)).toEqual([]);
    await carryOn(page);
    await expect.poll(() => asked(page)).toEqual(["PAYING_ITS_WAY", "PEER_REVIEWED"]);
    // Steam is told again at the next start, in case it wasn't there.
    await page.reload();
    await expect(title(page)).toBeVisible();
    expect(await asked(page)).toEqual(["PAYING_ITS_WAY", "PEER_REVIEWED"]);
  });

  test("a game that can't be saved is asked about, whether it's quit or the window is closed", async ({ page }) => {
    await newGame(page, "Sandbox");
    await page.evaluate(() => sessionStorage.setItem("no-room", "1"));
    const question = page.getByRole("alertdialog", { name: "Quit without saving?" });
    await page.locator('[data-speed="3"]').click();
    await page.waitForTimeout(300);
    await page.evaluate(() => (window as unknown as Asked).heard.close());
    await expect(question).toBeVisible();
    expect(await asked(page)).toEqual(["asking"]);
    await question.getByRole("button", { name: "Don't quit" }).click();
    await expect.poll(() => asked(page)).toEqual(["asking", "answered"]);
    await (await openPause(page)).getByRole("button", { name: "Save and quit to desktop" }).click();
    await question.getByRole("button", { name: "Quit without saving" }).click();
    await expect.poll(() => asked(page)).toEqual(["asking", "answered", "asking", "answered", "quit"]);
  });
});
