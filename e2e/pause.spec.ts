// The Pause screen and This game (#360): what Esc does during play, and everything that isn't playing.
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { createCampaign, loadStation, TICKS_PER_ORBIT, type Station } from "../src/sim";
import {
  carryOn,
  clickCell,
  closeBriefing,
  expect,
  load,
  named,
  newGame,
  openPause,
  openThisGame,
  pauseScreen,
  playSaved,
  pressed,
  resume,
  test,
  thisGameScreen,
  title,
  win,
  withGames,
  type KeptGame,
} from "./helpers";
import { newCrewDocked, sleepStudyRunning } from "./scenarios";

const item = (page: Page, name: RegExp) => pauseScreen(page).getByRole("button", { name });
const start = named(createCampaign(5), "Long Haul");
const at = (orbit: number): Station => ({ ...start, tick: (orbit - 1) * TICKS_PER_ORBIT + 300 });
/** Four orbits in, with what it keeps to go back to. */
const campaign: KeptGame = { station: at(4), points: { "chapter.1": start, "orbit.2": at(2), "orbit.3": at(3), "orbit.4": at(4) } };

test("Esc puts away what's open, then stops the game; Resume brings back the speed it had", async ({ page }) => {
  await page.locator('[data-speed="3"]').click();
  // A tool in hand is put down, and a selection let go, with the game running on.
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  await expect(page.locator("#modules [aria-pressed=true]")).toHaveCount(0);
  await clickCell(page, 0, 2);
  await expect(page.locator("#inspector h2")).toHaveText("Habitat");
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspector h2")).toBeHidden();
  await expect(pauseScreen(page)).toBeHidden();
  await pressed(page, 3);

  await page.keyboard.press("Escape");
  await expect(item(page, /^Resume/)).toBeFocused();
  await pressed(page, 0);
  const tick = () => page.locator("#view").getAttribute("data-tick");
  const stopped = await tick();
  // The game's own keys rest: Space presses the choice, not the clock, and 1 picks no module.
  await page.keyboard.press("1");
  await page.waitForTimeout(400);
  expect(await tick()).toBe(stopped);
  // The same key leaves it, and doesn't open it again.
  await page.keyboard.press("Escape");
  await expect(pauseScreen(page)).toBeHidden();
  await pressed(page, 3);
  await expect.poll(tick).not.toBe(stopped);
  await expect(page.locator("#modules [aria-pressed=true]")).toHaveCount(0);

  // The Menu button opens it too. Pressed with the mouse it leaves the keys alone: Space is still the clock's.
  await openPause(page);
  await resume(page);
  await page.keyboard.press("Space");
  await pressed(page, 0);
  // A game that was already paused stays paused.
  await openPause(page);
  await resume(page);
  await pressed(page, 0);
});

test("the keyboard alone reaches every choice, and comes back to where it was", async ({ page }) => {
  await page.locator("#open-pause").focus();
  await page.keyboard.press("Enter");
  await expect(item(page, /^Resume/)).toBeFocused();
  for (const [name, screen] of [
    [/^Camera mode/, "Camera mode"],
    [/^This game/, "This game"],
    [/^Settings/, "Settings"],
  ] as const) {
    await page.keyboard.press("ArrowDown");
    await expect(item(page, name)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: screen })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: screen })).toBeHidden();
    await expect(item(page, name)).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("#open-pause")).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await expect(item(page, /^Save and quit to title/)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(page).getByRole("button", { name: /^Continue/ })).toBeFocused();
});

test.describe("in a campaign", () => {
  test.use({ start: "title" });

  test("Esc closes a briefing and a window first, and can't leave a Decision that waits", async ({ page }) => {
    await newGame(page, "Campaign");
    await expect(page.getByRole("dialog", { name: /^Chapter 1/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /^Chapter 1/ })).toBeHidden();
    await win(page, "launches");
    await page.keyboard.press("Escape");
    await expect(page.locator("#window")).toBeHidden();
    await expect(pauseScreen(page)).toBeHidden();

    await load(page, newCrewDocked(), "crew.json");
    const popup = page.getByRole("dialog", { name: "New crew aboard" });
    await expect(popup).toBeVisible();
    for (const open of [() => page.keyboard.press("Escape"), () => page.getByRole("button", { name: "Menu", exact: true }).click()]) {
      await page.locator("#message").evaluate((el) => (el.textContent = ""));
      await open();
      await expect(page.locator("#message")).toHaveText("Can't open the menu: something is waiting for your answer.");
      await expect(pauseScreen(page)).toBeHidden();
    }
    // Put off, it can wait. Another game opens without it.
    await popup.getByRole("button", { name: "Later" }).click();
    await page.keyboard.press("Escape");
    await expect(pauseScreen(page)).toBeVisible();
    await newGame(page, "Sandbox");
    await expect(page.locator("#mode-label")).toHaveText("Sandbox");
    await expect(popup).toBeHidden();
  });

  test("This game exports it, and goes back to an Earlier point once the player agrees to lose what came after", async ({ page }) => {
    await withGames(page, campaign);
    await playSaved(page, "Long Haul");
    await closeBriefing(page);
    await page.locator('[data-speed="3"]').click();
    const pause = await openPause(page);
    await expect(pause).toContainText("Long Haul · Standard · Orbit 4");
    await expect(item(page, /^This game/)).toHaveAccessibleDescription("Change the name or patch, export the game, or go back to an earlier point.");

    const game = await openThisGame(page);
    await expect(game).toContainText("Campaign · Standard · Chapter 1 · Orbit 4");
    await expect(game.getByRole("group", { name: "Sandbox" })).toBeHidden();
    const [file] = await Promise.all([page.waitForEvent("download"), game.getByRole("button", { name: "Export" }).click()]);
    expect(file.suggestedFilename()).toBe("long-haul-orbit-4.json");
    expect(loadStation(readFileSync(await file.path(), "utf8"))).toMatchObject({ ok: true, station: { mission: { name: "Long Haul" } } });

    const points = game.getByRole("group", { name: "Earlier points" });
    await expect(points.getByRole("button")).toHaveCount(4);
    await points.getByRole("button", { name: "Back to orbit 3" }).click();
    const question = page.getByRole("alertdialog", { name: "Go back to orbit 3?" });
    await expect(question).toContainText("Long Haul plays on from there, and its latest save, on orbit 4, is replaced.");
    await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(game).toBeVisible();
    await points.getByRole("button", { name: "Back to orbit 3" }).click();
    await question.getByRole("button", { name: "Go back" }).click();
    await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
    await expect(thisGameScreen(page)).toBeHidden();
    // It waits there, whatever speed it was at.
    await pressed(page, 0);
    await expect(page.locator("#message")).toContainText("Back to orbit 3, and paused.");
  });
});

test("This game holds the Sandbox's difficulty, locked while a challenge runs, and its tour", async ({ page }) => {
  const game = await openThisGame(page);
  const level = game.getByRole("radiogroup", { name: "Difficulty" });
  await expect(level.getByRole("radio", { name: "Hard" })).toHaveAccessibleDescription(/^An offline module cuts the power, heat, air and water/);
  await expect(game.getByRole("group", { name: "Earlier points" })).toBeHidden();
  await level.getByRole("radio", { name: "Hard" }).check();
  await expect(game).toContainText("Sandbox · Hard · Orbit 1");
  await page.keyboard.press("Escape");
  await resume(page);
  await expect(page.locator("#mode-label")).toHaveText("Sandbox · Hard");
  await carryOn(page);
  await expect(page.locator("#mode-label")).toHaveText("Sandbox · Hard");

  await page.getByRole("button", { name: "Start challenge" }).click();
  await openThisGame(page);
  for (const radio of await level.getByRole("radio").all()) await expect(radio).toBeDisabled();

  await game.getByRole("button", { name: "Restart the tour" }).click();
  await expect(game).toBeHidden();
  await expect(page.getByRole("region", { name: "Tour" })).toContainText("Welcome to Earthstar");
});

test("quitting saves first, and asks if it can't", async ({ page }) => {
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await clickCell(page, 0, 2);
  await page.keyboard.press("Escape");
  const kept = () => page.evaluate(() => {
    const [game] = JSON.parse(localStorage.getItem("orbitwright.games")!) as { id: string }[];
    return localStorage.getItem(`orbitwright.game.${game!.id}`)!;
  });
  await (await openPause(page)).getByRole("button", { name: "Save and quit to title" }).click();
  await expect(title(page)).toBeVisible();
  expect(await kept()).toContain('"habitat"');
  await title(page).getByRole("button", { name: /^Continue/ }).click();
  const at = Number(await page.locator("#view").getAttribute("data-tick"));

  // From here on this browser keeps nothing, and there's something new to keep.
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("", "QuotaExceededError");
    };
  });
  await expect.poll(async () => Number(await page.locator("#view").getAttribute("data-tick"))).toBeGreaterThan(at);
  await expect((await openPause(page)).locator("#save-state")).toContainText("Not being saved");
  await item(page, /^Save and quit/).click();
  const question = page.getByRole("alertdialog", { name: "Quit without saving?" });
  await expect(question).toContainText("What you've done since it was last saved is lost if you go now.");
  await expect(question.getByRole("button", { name: "Don't quit" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(item(page, /^Save and quit/)).toBeFocused();
  await item(page, /^Save and quit/).click();
  await question.getByRole("button", { name: "Quit without saving" }).click();
  await expect(title(page)).toBeVisible();
});

for (const desktop of [false, true]) test.describe(`with a long campaign, in ${desktop ? "the desktop version" : "a browser"}`, () => {
  test.use({ start: "title", desktop });
  for (const [width, height] of [
    [1280, 800],
    [1024, 600],
  ] as const) {
    test(`the Pause screen and This game fit at ${width}×${height}, however much there is to say`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      // Six chapters in, with the longest name there can be.
      const long = named({ ...sleepStudyRunning(10), tick: 320 * TICKS_PER_ORBIT }, "The Very Long Way Round the World");
      const points = Object.fromEntries([...[1, 2, 3, 4, 5, 6].map((n) => `chapter.${n}`), ...[319, 320, 321].map((n) => `orbit.${n}`)].map((name) => [name, long]));
      await withGames(page, { station: long, points });
      await title(page).getByRole("button", { name: /^Continue/ }).click();
      const inView = async (screen: Locator) => {
        expect(await screen.evaluate((el) => [el, ...el.querySelectorAll(".screen-body")].filter((x) => x.scrollHeight > x.clientHeight + 1).map((x) => x.className))).toEqual([]);
        for (const box of await screen.locator("button, h1, h2, p").evaluateAll((els) => els.filter((el) => el.getClientRects().length > 0).map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.top).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(width);
          expect(box.bottom).toBeLessThanOrEqual(height);
        }
      };
      await inView(await openPause(page));
      const game = await openThisGame(page);
      await expect(game.getByRole("group", { name: "Earlier points" }).getByRole("button")).toHaveCount(9);
      await inView(game);
    });
  }
});
