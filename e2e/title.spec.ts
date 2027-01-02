// The Title screen (#356): what it offers, the station and Earth behind it, and the way round the screens by keyboard.
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";
import { advance, createCampaign, createStation, loadStation, type Station } from "../src/sim";
import { chooseSettings, closeBriefing, expect, loadGameScreen, named, newGame, openLoadGame, playSaved, pressed, test, title, withGames } from "./helpers";

test.use({ start: "title" });

/** A campaign some way in. */
const running = named(advance(createCampaign(3), 3 * 1200 + 400), "Long Haul");
const abandoned: Station = { ...named(createCampaign(4), "Lost Cause"), abandoned: true, abandonedBecause: "co2" };

const choices = (page: Page) => title(page).getByRole("navigation", { name: "Title menu" }).getByRole("button");

test("a first visit offers a new game, over a station to look forward to, with nothing of the game's own showing", async ({ page }) => {
  await expect(choices(page)).toHaveText(["New game", "Settings", "Credits"]);
  await expect(choices(page).first()).toBeFocused();
  await expect(page.locator("#view")).toHaveAttribute("data-portrait", /./);
  for (const panel of ["#panel", ".right-column", ".bottom-bar", "#tour"]) await expect(page.locator(panel)).toBeHidden();
  // The logo is a heading and is read as the game's name; its node is the page's icon.
  await expect(page.getByRole("heading", { level: 1, name: "Earthstar" })).toBeVisible();
  await expect(page.locator("#icon")).toHaveAttribute("href", /^data:image\/svg\+xml,%3Csvg/);
});

test("it opens on Continue, already chosen: one press plays on from where the game was left", async ({ page }) => {
  await withGames(page, running, createStation());
  await expect(choices(page)).toHaveText(["ContinueLong Haul · Campaign · Orbit 4", "New game", "Load game", "Settings", "Credits"]);
  await expect(choices(page).first()).toBeFocused();
  await expect(page.locator("#view")).toHaveAttribute("data-portrait", "Long Haul");
  // No time passes at the title, and nothing is saved.
  const saves = () => page.evaluate(() => JSON.stringify(localStorage));
  const before = await saves();
  await page.waitForTimeout(1500);
  expect(await saves()).toBe(before);

  await page.keyboard.press("Enter");
  await expect(title(page)).toBeHidden();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 4");
  // Its briefing hadn't been read: the clock waits for that, then runs at 1×.
  const kept = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("orbitwright.game.g0")!;
  });
  expect(loadStation(kept)).toMatchObject({ ok: true, station: { tick: running.tick } });
  await closeBriefing(page);
  await pressed(page, 1);
});

test("there's no wait: Continue works the moment it shows, before the station and Earth are drawn", async ({ page }) => {
  await withGames(page, running);
  await page.addInitScript(() => {
    const press = () => {
      if (!document.querySelector('[data-screen="title"]:not([hidden]) .chosen')) return requestAnimationFrame(press);
      document.body.dataset.drawn = String("portrait" in document.getElementById("view")!.dataset);
      (document.activeElement as HTMLElement).click();
    };
    requestAnimationFrame(press);
  });
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-drawn", "false");
  await expect(title(page)).toBeHidden();
  await closeBriefing(page);
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 4");
  await expect.poll(() => page.locator("#view").getAttribute("data-tick").then(Number)).toBeGreaterThan(running.tick);
});

test("no time passes at the title for the game just left", async ({ page }) => {
  await newGame(page, "Sandbox");
  const tick = () => page.locator("#view").getAttribute("data-tick").then(Number);
  await expect.poll(tick).toBeGreaterThan(5);
  await openLoadGame(page);
  await expect(loadGameScreen(page)).toBeVisible();
  // What was on its way when it was left may still arrive.
  await page.waitForTimeout(300);
  const left = await tick();
  await page.waitForTimeout(1000);
  expect(await tick()).toBe(left);
});

test("Continue passes over an abandoned game, which can still be loaded", async ({ page }) => {
  await withGames(page, abandoned, running);
  await expect(choices(page).first()).toHaveText("ContinueLong Haul · Campaign · Orbit 4");
  await expect(page.locator("#view")).toHaveAttribute("data-portrait", "Long Haul");

  // With nothing else to carry on, a new game comes first.
  await withGames(page, abandoned);
  await expect(choices(page)).toHaveText(["New game", "Load game", "Settings", "Credits"]);
  await expect(choices(page).first()).toBeFocused();
  await playSaved(page, "Lost Cause");
  await expect(page.getByRole("alertdialog", { name: "Station abandoned" })).toBeVisible();
});

test("Earth drifts by behind the station, which holds still; with reduced motion Earth does too", async ({ page }) => {
  await withGames(page, running);
  await expect(page.locator("#view")).toHaveAttribute("data-portrait", "Long Haul");
  const picture = async () => PNG.sync.read(await page.screenshot());
  /** How many pixels are different in a part of the page. */
  const apart = (a: PNG, b: PNG, left: number, right: number) => {
    let n = 0;
    for (let y = 0; y < a.height; y++) for (let x = left; x < right; x++) for (let c = 0; c < 3; c++) if (Math.abs(a.data[(y * a.width + x) * 4 + c]! - b.data[(y * a.width + x) * 4 + c]!) > 8) { n++; break; }
    return n;
  };
  const width = page.viewportSize()!.width;
  await expect(page.locator("#view")).toHaveAttribute("data-portrait-earth", "ready", { timeout: 20_000 });
  const first = await picture();
  await page.waitForTimeout(1000);
  expect(apart(first, await picture(), Math.round(width * 0.45), width)).toBeGreaterThan(500);

  const holdsStill = async () => {
    await page.waitForTimeout(100);
    const still = await picture();
    await page.waitForTimeout(1000);
    expect(apart(still, await picture(), 0, width)).toBe(0);
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await holdsStill();
  // Or as chosen in Settings, whatever the device asks for (#361).
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await chooseSettings(page, { Motion: "Reduced" });
  await holdsStill();
});

test("the keyboard alone goes round the screens, and Back goes to the choice it came from", async ({ page }) => {
  await withGames(page, running, abandoned);
  const [carryOn, newOne, load, last] = [choices(page).nth(0), choices(page).nth(1), choices(page).nth(2), choices(page).last()];
  await expect(carryOn).toHaveClass(/chosen/);
  await page.keyboard.press("ArrowDown");
  await expect(newOne).toBeFocused();
  await expect(newOne).toHaveClass(/chosen/);
  await expect(carryOn).not.toHaveClass(/chosen/);
  await page.keyboard.press("End");
  await expect(last).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(carryOn).toBeFocused();
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(loadGameScreen(page).getByRole("radio").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(load).toBeFocused();

  // Tab stays on the screen, and the game's own keys do nothing.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement!.closest('[data-screen="title"]') !== null)).toBe(true);
  }
  await page.keyboard.press("h");
  await page.keyboard.press("Escape");
  await expect(title(page)).toBeVisible();
  // With the focus lost, Enter still takes what's marked.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Home");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Enter");
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 4");
  await expect(page.locator('[data-overlay="heat"]')).toHaveAttribute("aria-pressed", "false");
});

test("the mouse chooses what it's over, so only one choice is ever marked", async ({ page }) => {
  await withGames(page, running);
  await choices(page).last().hover();
  await expect(choices(page).last()).toHaveClass(/chosen/);
  await expect(title(page).locator(".chosen")).toHaveCount(1);
});

for (const [width, height, size, desktop] of [
  [1280, 800, "normal", false],
  [1024, 600, "normal", false],
  [1280, 800, "normal", true],
  [1024, 600, "normal", true],
  [1280, 800, "larger", true],
] as const) {
  test.describe(`in ${desktop ? "the desktop version" : "a browser"}, with ${size} text`, () => {
    test.use({ desktop, textSize: size });
    test(`at ${width}×${height} the logo and every choice fit, beside the station`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await withGames(page, named(running, "The Extraordinarily Long Mission"), abandoned);
      const boxes = await title(page).evaluate((screen) => ({
        scrolls: screen.scrollHeight > screen.clientHeight || screen.scrollWidth > screen.clientWidth,
        parts: [...screen.querySelectorAll(".logo svg, .menu-item, .menu-keys")].map((el) => {
          const { left, top, right, bottom } = el.getBoundingClientRect();
          return { left, top, right, bottom, cut: el.scrollWidth > el.clientWidth + 1 };
        }),
      }));
      expect(boxes.scrolls).toBe(false);
      expect(boxes.parts).toHaveLength(desktop ? 8 : 7);
      boxes.parts.forEach((box, i) => {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width * 0.6);
        expect(box.bottom).toBeLessThanOrEqual(height);
        expect(box.cut).toBe(false);
        // One below the other.
        if (i > 0) expect(box.top).toBeGreaterThanOrEqual(boxes.parts[i - 1]!.bottom);
      });
    });
  });
}

test("a new game started from the title plays at 1×, and is there to continue next time", async ({ page }) => {
  await newGame(page, "Sandbox", { name: "Fresh Start" });
  await expect(page.locator("#mode-label")).toHaveText("Sandbox");
  await expect.poll(async () => Number(await page.locator("#view").getAttribute("data-tick"))).toBeGreaterThan(0);
  await page.reload();
  await expect(choices(page).first()).toHaveText(/^ContinueFresh Start · Sandbox · Orbit 1$/);
});
