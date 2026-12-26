// How the panels in play read (#368): their lettering, how large it is, and how well it stands out.
import { readFileSync } from "node:fs";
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

test("short of room for a module's details, money, interest and the Reserve share a line, and the systems and warnings stay whole", async ({ page }) => {
  await load(page, readFileSync("bench/fixtures/chapter5.json", "utf8"), "chapter5.json");
  const height = async (selector: string) => (await page.locator(selector).boundingBox())!.height;
  const whole = { figures: await height(".figures"), systems: await height("#systems"), warning: await height("#shed-soon") };
  await clickCell(page, 0, 1);
  await expect(page.locator("#inspector")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator(".status")).toHaveClass(/brief/);
  expect(await height(".figures")).toBeLessThan(24);
  for (const id of ["money", "public-interest", "reserve"]) await expect(page.locator(`#${id}`)).toBeVisible();
  expect(await height("#systems")).toBe(whole.systems);
  expect(await height("#shed-soon")).toBe(whole.warning);
  // Room again, once the module's details close.
  await page.keyboard.press("Escape");
  await expect(page.locator(".status")).not.toHaveClass(/brief/);
  expect(await height(".figures")).toBe(whole.figures);
});

test("a tick touches only the figures it changes in the status panel", async ({ page }) => {
  await load(page, named(createCampaign(7), "Quiet Harbour"), "game.json");
  await page.locator('[data-speed="1"]').click();
  const idle = await page.evaluate(
    () =>
      new Promise<{ idle: string[]; touched: number }>((done) => {
        const status = document.querySelector(".status")!;
        const idle: string[] = [];
        let touched = 0;
        const read = (records: MutationRecord[]) => {
          for (const r of records) {
            touched++;
            const el = r.target instanceof Element ? r.target : r.target.parentElement!;
            const now = r.type === "attributes" ? el.getAttribute(r.attributeName!) : r.type === "characterData" ? r.target.textContent : [...r.addedNodes].map((n) => n.textContent).join("");
            const was = r.type === "childList" ? [...r.removedNodes].map((n) => n.textContent).join("") : r.oldValue;
            if (now === was) idle.push(`${el.id || el.className} ${r.type} ${r.attributeName ?? ""}`);
          }
        };
        const watch = new MutationObserver(read);
        watch.observe(status, { subtree: true, childList: true, characterData: true, characterDataOldValue: true, attributes: true, attributeOldValue: true });
        setTimeout(() => (read(watch.takeRecords()), watch.disconnect(), done({ idle: [...new Set(idle)], touched })), 2000);
      }),
  );
  expect(idle.touched).toBeGreaterThan(0);
  expect(idle.idle).toEqual([]);
});
