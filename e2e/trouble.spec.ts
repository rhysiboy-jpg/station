// What the player is told when something goes wrong, and that their game is saved first (#408).
import type { Page } from "@playwright/test";
import { test as base } from "@playwright/test";
import { expect, newGame, test, title } from "./helpers";

const trouble = (page: Page, name: string) => page.getByRole("alertdialog", { name });
const clock = (page: Page) => page.locator("#view").getAttribute("data-tick").then(Number);
const saved = (page: Page, name: string) => page.evaluate(() => localStorage.getItem("orbitwright.games")).then((games) => expect(games).toContain(name));
/** Takes the graphics card's memory away, as a driver's restart does; the function it leaves gives it back. */
const loseGraphics = (page: Page) =>
  page.evaluate(() => {
    const lose = (document.querySelector("#view canvas") as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    Object.assign(window, { giveBack: () => lose.restoreContext() });
    lose.loseContext();
  });

test.use({ start: "title" });
for (const desktop of [false, true])
  test.describe(desktop ? "in the desktop version" : "in a browser", () => {
    test.use({ desktop });

    test("graphics that stop in play save and pause the game, and the player is told if they don't come back", async ({ page }) => {
      await newGame(page, "Sandbox", { name: "Dark" });
      await expect.poll(() => clock(page)).toBeGreaterThan(0);
      await loseGraphics(page);
      const told = trouble(page, "The graphics stopped");
      await expect(told).toBeVisible();
      await expect(told).toContainText("Your game has been saved.");
      await expect(told).toContainText("update the driver");
      await expect(told.getByRole("button", { name: "Open log folder" })).toHaveCount(desktop ? 1 : 0);
      await saved(page, "Dark");
      const at = await clock(page);
      await told.getByRole("button", { name: "Start again" }).click();
      await title(page).getByRole("button", { name: /^Continue/ }).click();
      await expect.poll(() => clock(page)).toBeGreaterThanOrEqual(at);
    });
  });

test("graphics that come back draw the game again, paused", async ({ page }) => {
  await newGame(page, "Sandbox");
  await expect.poll(() => clock(page)).toBeGreaterThan(0);
  await loseGraphics(page);
  await page.waitForTimeout(200);
  await page.evaluate(() => (window as unknown as { giveBack(): void }).giveBack());
  await expect(page.locator("#message")).toContainText("Your game was saved, and is paused");
  await expect(trouble(page, "The graphics stopped")).toBeHidden();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-speed="1"]').click();
  const at = await clock(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(at);
});

// From here errors are what's wanted, so these don't fail on them as the rest do.
base("an unexpected error saves the game, says so once, and the game can go on", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("orbitwright.tour", "done"));
  await page.goto("/");
  await newGame(page, "Sandbox", { name: "Kept" });
  const fail = () => page.evaluate(() => void setTimeout(() => { throw new Error("Made to fail"); }, 0));
  await fail();
  const told = trouble(page, "Something went wrong");
  await expect(told).toContainText("Your game has been saved. You can close this and carry on.");
  await saved(page, "Kept");
  await told.getByRole("button", { name: "Close" }).click();
  await fail();
  await page.waitForTimeout(200);
  await expect(told).toBeHidden();
  const at = await clock(page);
  await page.locator('[data-speed="1"]').click();
  await expect.poll(() => clock(page)).toBeGreaterThan(at);
});

base("graphics that can't start say what to try, and the menus still work", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    (OffscreenCanvas.prototype as unknown as { getContext(): null }).getContext = () => null;
    Object.defineProperty(navigator, "gpu", { value: undefined });
  });
  await page.goto("/");
  const told = trouble(page, "The graphics couldn't start");
  await expect(told).toContainText("Your saved games are safe");
  await expect(told).toContainText("Turn on graphics acceleration");
  await told.getByRole("button", { name: "Close" }).click();
  await title(page).getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
});
