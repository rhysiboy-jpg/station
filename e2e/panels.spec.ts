// How the panels in play read (#368): their lettering, how large it is, and how well it stands out.
import type { Page } from "@playwright/test";
import { createCampaign, type Station } from "../src/sim";
import { wordsIn } from "./contrast";
import { clickCell, closeBriefing, expect, load, named, newGame, test, win } from "./helpers";
import { complicationSoon, newCrewDocked } from "./scenarios";

const PANELS = ".panel, .toolbar, .ticker, .notice, .hint, .readout, .tool-chip, .message";
/** Opens a game, without the word that it's open, which could go while it's being measured. */
const open = async (page: Page, station: Station, file: string) => {
  await load(page, station, file);
  await page.locator("#message").evaluate((el) => (el.textContent = ""));
};
/** Behind every panel, the brightest there could be. */
const bright = (page: Page) => page.addStyleTag({ content: "#view { background: #fff } #view canvas { opacity: 0 }" });

/** Shows every panel of a campaign in turn, one after another. */
async function everyPanel(page: Page, look: (what: string) => Promise<void>): Promise<void> {
  await newGame(page, "Campaign");
  await bright(page);
  await look("the briefing");
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await look("the guide");
  await open(page, named(complicationSoon(), "Quiet Harbour"), "game.json");
  await page.locator('[data-speed="0"]').click();
  for (const id of ["chapter", "contracts", "launches", "jobs", "development", "cargo", "money"] as const) {
    const window = await win(page, id);
    await look(id);
    if (id === "contracts") {
      await window.locator(".offer strong").first().click();
      await expect(page.locator("#offer-detail [data-close-detail]")).toBeVisible();
      await look("an offer");
      await window.getByRole("tab", { name: "Sponsors" }).click();
      await look("sponsors");
      await window.getByRole("tab", { name: "Contracts" }).click();
    }
  }
  await page.locator("#window-close").click();
  for (const system of ["power", "heat", "air", "water", "data", "crew", "food"]) {
    await page.locator(`[data-system="${system}"]`).click();
    await look(system);
    await page.locator(`[data-system="${system}"]`).click();
  }
  await clickCell(page, 0, 0);
  await expect(page.locator("#inspector")).toBeVisible();
  await look("a module");
}

/** The words in sight are large enough to read, and stand out from what's behind them. */
async function readable(page: Page, what: string): Promise<void> {
  // What the last click changed is on the page once the simulation has answered.
  await page.waitForTimeout(200);
  const words = await wordsIn(page, PANELS);
  expect(words.length, what).toBeGreaterThan(5);
  expect(words.filter((w) => w.size < (w.label ? 12 : 13)), what).toEqual([]);
  expect(words.filter((w) => w.contrast < w.needs), what).toEqual([]);
}

test("every panel is large enough to read, and stands out from what's behind it", async ({ page }) => {
  await everyPanel(page, (what) => readable(page, what));
});

test("so is a pop-up that waits for an answer", async ({ page }) => {
  await open(page, newCrewDocked(), "crew.json");
  await bright(page);
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeVisible();
  await readable(page, "a pop-up");
});

test("a figure keeps its width as it changes, and trouble has a symbol as well as a colour", async ({ page }) => {
  await load(page, named(createCampaign(5), "Quiet Harbour"), "game.json");
  const money = page.locator("#money");
  await page.evaluate(() => document.fonts.ready);
  const width = (text: string) =>
    money.evaluate((el, text) => {
      const figure = document.createElement("span");
      figure.textContent = text;
      el.append(figure);
      const { width } = figure.getBoundingClientRect();
      figure.remove();
      return width;
    }, text);
  expect(await width("$111.1M")).toBe(await width("$888.8M"));
  const symbol = (className: string) =>
    money.evaluate((el, name) => {
      const words = document.createElement("span");
      words.className = name;
      words.textContent = "Trouble";
      el.append(words);
      const { content, maskImage } = getComputedStyle(words, "::before");
      words.remove();
      return content === "none" ? "" : maskImage;
    }, className);
  const [warning, danger] = [await symbol("warn"), await symbol("bad")];
  expect(warning).toContain("svg");
  expect(danger).toContain("svg");
  expect(danger).not.toBe(warning);
  // Money going out is red and not a danger.
  expect(await symbol("money-out")).toBe("");
});
