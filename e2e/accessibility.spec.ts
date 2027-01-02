// The settings that make the game easier to see and to sit with (#361): larger text, with everything still within
// reach, and as little moving by itself as there can be.
import type { Locator, Page } from "@playwright/test";
import { createCampaign, createStation, TICKS_PER_ORBIT, type Station } from "../src/sim";
import { wordsIn } from "./contrast";
import {
  carryOn,
  chooseSettings,
  clickCell,
  closeBriefing,
  creditsScreen,
  difficultyScreen,
  expect,
  load,
  missionScreen,
  named,
  newGame,
  openLoadGame,
  openNewGame,
  openPause,
  openSettings,
  openThisGame,
  outOfReach,
  playSaved,
  setting,
  settingsScreen,
  test,
  thisGameScreen,
  title,
  win,
  withGames,
} from "./helpers";
import { cargoArrivingSoon, newCrewDocked } from "./scenarios";

test.use({ start: "title" });

const px = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

test("Text size grows the menus and the panels alike, at once, and is kept for every game", async ({ page }) => {
  await openSettings(page);
  const sizes = async () => ({ title: await px(page, "#settings-title"), words: await px(page, "#settings-groups h3") });
  const normal = await sizes();
  for (const [size, grows] of [["Large", 1.15], ["Larger", 1.3]] as const) {
    await setting(page, "Text size", size).check();
    await expect(setting(page, "Text size", size)).toHaveAccessibleDescription(`Text is ${Math.round((grows - 1) * 100)}% larger, in the menus and during play.`);
    const now = await sizes();
    expect(now.title / normal.title).toBeCloseTo(grows, 2);
    expect(now.words / normal.words).toBeCloseTo(grows, 2);
  }
  await page.keyboard.press("Escape");
  await newGame(page, "Sandbox");
  expect(await px(page, ".panel.status")).toBeCloseTo(14 * 1.3, 1);
  // What holds the words has grown too.
  expect((await page.locator(".right-column").boundingBox())!.width).toBeCloseTo(320 * 1.3, 0);
  await carryOn(page);
  expect(await px(page, ".panel.status")).toBeCloseTo(14 * 1.3, 1);
  await chooseSettings(page, { "Text size": "Normal" });
  expect(await px(page, ".panel.status")).toBe(14);
});

test("with motion reduced, the news doesn't slide in", async ({ page }) => {
  const news = page.locator("#ticker-text");
  const slides = () => news.evaluate((el) => getComputedStyle(el).animationName);
  await load(page, cargoArrivingSoon(), "soon.json");
  await page.locator('[data-speed="10"]').click();
  await page.getByRole("dialog", { name: "Dock the cargo ship" }).getByRole("button", { name: "Later" }).click();
  await expect(news).toContainText(/cargo/i);
  expect(await slides()).toBe("ticker-in");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await slides()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await chooseSettings(page, { Motion: "Reduced" });
  expect(await slides()).toBe("none");
});

const start = named(createCampaign(5), "The Very Long Way Round the World");
const at = (orbit: number): Station => ({ ...start, tick: orbit * TICKS_PER_ORBIT });
/** As full a list of Earlier points as there can be. */
const points = Object.fromEntries([...[1, 2, 3, 4, 5, 6].map((n) => `chapter.${n}`), ...[318, 319, 320].map((n) => `orbit.${n}`)].map((point) => [point, at(3)]));

/** Goes to every screen in turn, and every question one asks, from the title and then over a game. */
async function everyScreen(page: Page, look: (screen: Locator) => Promise<void>): Promise<void> {
  const leave = async (screen: Locator) => {
    await page.keyboard.press("Escape");
    await expect(screen).toBeHidden();
  };
  await look(title(page));
  await withGames(page, { station: at(320), points }, { ...at(9), abandoned: true, abandonedBecause: "co2" }, named(createStation(), "Bright Lantern"));
  await look(title(page));

  const games = await openLoadGame(page);
  for (const radio of await games.locator(".saved-game").getByRole("radio").all()) {
    await radio.check();
    await look(games);
  }
  for (const [button, dialog] of [
    ["Rename…", page.getByRole("dialog", { name: "Mission patch" })],
    ["Delete…", page.getByRole("alertdialog", { name: /^Delete / })],
  ] as const) {
    await games.getByRole("button", { name: button }).click();
    await look(dialog);
    await leave(dialog);
  }
  await leave(games);

  for (const mode of ["Sandbox", "Campaign"] as const) {
    const game = await openNewGame(page);
    await look(game);
    await game.getByRole("radio", { name: mode }).check();
    await game.getByRole("button", { name: "Next" }).click();
    await look(difficultyScreen(page));
    await difficultyScreen(page).getByRole("button", { name: "Next" }).click();
    await look(missionScreen(page));
    for (const screen of [missionScreen(page), difficultyScreen(page), game]) await leave(screen);
  }

  await look(await openSettings(page));
  await settingsScreen(page).getByRole("button", { name: "Speed test" }).click();
  const speed = page.getByRole("dialog", { name: "Speed test" });
  await look(speed);
  await leave(speed);
  await leave(settingsScreen(page));
  await title(page).getByRole("button", { name: "Credits" }).click();
  await look(creditsScreen(page));
  await leave(creditsScreen(page));

  await title(page).getByRole("button", { name: /^Continue/ }).click();
  await look(page.getByRole("dialog", { name: /^Chapter 1/ }));
  await closeBriefing(page);
  await look(await openPause(page));
  await look(await openThisGame(page));
  await leave(thisGameScreen(page));
  await playSaved(page, "Bright Lantern");
  await look(await openThisGame(page));
}

test("every screen is announced by name, keeps the focus, and its words stand out from what's behind them (#363)", async ({ page }) => {
  // Behind the title, the brightest picture there could be, and words that reach the menu's far edge, as a long name's do.
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>.at-title #view { background: #fff } .at-title #view canvas { visibility: hidden } .menu-item > :last-child { flex: 1; text-align: right }</style>")));
  await page.reload();
  await everyScreen(page, async (screen) => {
    await expect(screen).toHaveAccessibleName(/./);
    const name = await screen.getAttribute("aria-labelledby");
    const faint = (await wordsIn(page, `[aria-labelledby="${name}"]`)).filter((words) => words.contrast < words.needs);
    expect(faint, name!).toEqual([]);

    // The focus is on it as it opens, and Tab goes round everything on it and no further.
    const inside = () => screen.evaluate((el) => el.contains(document.activeElement));
    expect(await inside(), name!).toBe(true);
    if (name === "briefing-title") return;
    for (let left = await screen.locator("button, input, select, a[href]").count(); left >= 0; left--) {
      await page.keyboard.press("Tab");
      expect((await inside()) || (await page.evaluate(() => document.activeElement === document.body)), name!).toBe(true);
    }
  });
});

test.describe("at the largest text size, every control can be reached", () => {
  test.use({ textSize: "larger" });

  for (const [width, height] of [
    [1280, 800],
    [1024, 600],
  ] as const) {
    test(`on every screen, at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await everyScreen(page, async (screen) => {
        await expect(screen).toBeVisible();
        const name = await screen.getAttribute("aria-labelledby");
        expect(await outOfReach(page, `[aria-labelledby="${name}"]`), name!).toEqual([]);
      });
    });
  }

  test("in every campaign window and pop-up, at 1280×800", async ({ page }) => {
    await newGame(page, "Campaign");
    expect(await outOfReach(page, "#briefing")).toEqual([]);
    await closeBriefing(page);
    await page.locator('[data-speed="0"]').click();
    expect(await outOfReach(page), "with the guide").toEqual([]);
    for (const id of ["chapter", "contracts", "launches", "jobs", "development", "cargo", "money"] as const) {
      const page_ = await win(page, id);
      if (id === "contracts") await page_.locator(".offer .entry-face").first().click();
      if (id === "launches") await page_.getByRole("combobox").first().selectOption({ index: 1 });
      expect(await outOfReach(page), id).toEqual([]);
    }
    if (await page.locator("#window").isVisible()) await page.keyboard.press("Escape");
    for (const system of ["power", "heat", "air", "water", "data", "crew", "food"]) {
      await page.locator(`.system[data-system="${system}"]`).click();
      expect(await outOfReach(page), system).toEqual([]);
      await page.locator(`.system[data-system="${system}"]`).click();
    }
    await clickCell(page, 0, 2);
    await expect(page.locator("#inspector")).toBeVisible();
    expect(await outOfReach(page), "the inspector").toEqual([]);

    await load(page, newCrewDocked(), "crew.json");
    await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeVisible();
    expect(await outOfReach(page), "a pop-up").toEqual([]);
  });

  test("in the Sandbox and in Camera mode, at 1280×800", async ({ page }) => {
    await newGame(page, "Sandbox");
    await page.locator('[data-speed="0"]').click();
    await clickCell(page, 0, 0);
    await expect(page.locator("#inspector")).toBeVisible();
    expect(await outOfReach(page)).toEqual([]);
    await (await openPause(page)).getByRole("button", { name: "Camera mode" }).click();
    await expect(page.locator("#camera-mode canvas")).toBeVisible({ timeout: 30_000 });
    expect(await outOfReach(page)).toEqual([]);
  });
});
