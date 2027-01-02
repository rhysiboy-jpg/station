// The speed test (#417), hurried along: what it does to the game, and what it gives the player. Its figures here mean nothing.
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expect, newGame, openPause, openSettings, outOfReach, quitToTitle, settingsScreen, test, title } from "./helpers";

test.use({ start: "title", look: "schematic" });
const speedTest = (page: Page) => page.getByRole("dialog", { name: "Speed test" });
const kept = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));

/** Opens the page again with a test that takes a few seconds, and opens its screen. */
async function openSpeedTest(page: Page, share = 0.05) {
  await page.goto(`/?speed-test=${share}`);
  await (await openSettings(page)).getByRole("button", { name: "Speed test" }).click();
  await expect(speedTest(page).getByRole("button", { name: "Start" })).toBeFocused();
}
const headline = (page: Page) => page.getByRole("heading", { name: /^Earthstar (runs|is) / });

test.describe("on a first visit", () => {
  test.use({ firstVisit: true, desktop: true });

  test("it plays by itself, says how it went, and leaves games and settings as they were", async ({ page }) => {
    await newGame(page, "Sandbox", { name: "Mine" });
    // It would put a stop to the game being played.
    await (await openPause(page)).getByRole("button", { name: "Settings" }).click();
    await expect(settingsScreen(page).getByRole("button", { name: "Speed test" })).toBeHidden();
    await page.keyboard.press("Escape");
    await quitToTitle(page);
    await openSpeedTest(page);
    const before = await kept(page);
    const canvas = () => page.locator("#view canvas").evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    const size = await canvas();
    // Each scene is on for a moment, so what was seen is noted in the page: the scene, the look and how many dots were drawn.
    await page.evaluate(() => {
      const seen = new Set<string>();
      Object.assign(window, { seen });
      const [view, strip] = [document.getElementById("view")!, document.getElementById("speed-run-text")!];
      const look = () => {
        const { width, height } = view.querySelector("canvas")!;
        seen.add(`${strip.textContent!.split(": ")[1]} ${view.dataset.look} ${((width * height) / 1e6).toFixed(2)}`);
        requestAnimationFrame(look);
      };
      look();
    });
    await page.keyboard.press("Enter");
    // Keys do nothing to the game meanwhile.
    await page.keyboard.press("x");
    await expect(headline(page)).toBeVisible({ timeout: 60_000 });
    await expect(speedTest(page).getByRole("row")).toHaveCount(4);
    const seen = await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
    // In millions, a twentieth of 1920×1080 and of 4K.
    for (const scene of ["Small station, 1× illustrated 0.10", "Large station, 1× illustrated 0.10", "Large station, 10× illustrated 0.10", "Large station, 10×, in 4K illustrated 0.41"]) expect(seen).toContain(scene);
    expect(await outOfReach(page)).toEqual([]);

    const [file] = await Promise.all([page.waitForEvent("download"), speedTest(page).getByRole("button", { name: "Save as a file" }).click()]);
    expect(file.suggestedFilename()).toBe("earthstar-speed-test.txt");
    const report = readFileSync(await file.path(), "utf8");
    for (const words of ["Processor: A test processor", "Drawn by: ", "Small station, 1×: ", "The graphics card isn't being used"]) expect(report).toContain(words);
    expect(report).not.toMatch(/NaN|undefined|Mine/);
    await speedTest(page).getByRole("button", { name: "Copy results" }).click();
    await expect(speedTest(page)).toContainText("Copied.");

    expect(await kept(page)).toBe(before);
    expect(await canvas()).toEqual(size);
    await page.keyboard.press("Escape");
    await expect(settingsScreen(page).getByRole("button", { name: "Speed test" })).toBeFocused();
    await page.keyboard.press("Escape");
    await title(page).getByRole("button", { name: /^Continue/ }).click();
    await expect(page.locator("#mission")).toContainText("Mine");
    await expect(page.locator("#view")).toHaveAttribute("data-look", "schematic");
  });
});

test("it can be stopped, and waits while the window isn't in front", async ({ page }) => {
  await openSpeedTest(page, 0.2);
  await page.keyboard.press("Enter");
  const strip = page.locator("#speed-run");
  await expect(strip).toContainText("of 8");
  await page.evaluate(() => {
    document.hasFocus = () => false;
    window.dispatchEvent(new Event("blur"));
  });
  await expect(strip).toContainText("has to stay in front");
  await page.evaluate(() => (document.hasFocus = () => true));
  await expect(strip).toContainText("of 8");
  await page.keyboard.press("Escape");
  await expect(speedTest(page).getByRole("button", { name: "Start" })).toBeFocused();
  await expect(strip).toBeHidden();
});
