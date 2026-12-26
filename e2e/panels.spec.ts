// How the panels in play read (#368): their lettering, how large it is, and how well it stands out.
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { createCampaign, type Station, withFire } from "../src/sim";
import { wordsIn } from "./contrast";
import { chooseSettings, clickCell, closeBriefing, expect, load, named, newGame, openEntry, openGroup, openPiece, test, win } from "./helpers";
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
    if (id === "launches") {
      await openGroup(window, "Supplies");
      await look("a group in the planner");
    }
    if (id === "contracts") {
      await openEntry(window.locator(".running").first());
      await look("a running contract");
      await openEntry(window.locator(".offer").first());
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
  await openPiece(page, "Battery");
  await look("a piece of equipment");
  for (const group of ["Crew and air", "Power and heat", "Connections"]) {
    await openGroup(page.locator("#inspector"), group);
    await look(group);
  }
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

/** A campaign with money for anything, its Launches window open. */
async function planning(page: Page): Promise<Locator> {
  const base = createCampaign(3);
  await load(page, { ...base, campaign: { ...base.campaign!, money: 300 } }, "rich.json");
  await page.locator('[data-speed="0"]').click();
  return win(page, "launches");
}

test("a launch plan starts with what's on it, and a piece can be added, changed and taken off by keyboard (#371)", async ({ page }) => {
  const launches = await planning(page);
  const on = launches.getByRole("region", { name: "On this launch" });
  await expect(on).toContainText("Nothing yet");
  // One group open at a time.
  await openGroup(launches, "Power and cooling");
  const supplies = await openGroup(launches, "Supplies");
  await expect(launches.locator(".group.open")).toHaveCount(1);

  // Added in its group, it's listed at the top; the button pressed stays where it was, and keeps the focus.
  const more = supplies.getByRole("button", { name: "More: Food" });
  await more.focus();
  const before = (await more.boundingBox())!.y;
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await expect(on).toContainText("30 kg");
  await expect(more).toBeFocused();
  expect(Math.abs((await more.boundingBox())!.y - before), "pixels the button moved").toBeLessThan(2);
  await expect(launches.locator(".group-face", { hasText: "Supplies" })).toContainText("30 kg food");
  await expect(launches.locator(".load")).toHaveText("30 of 3,000 kg");

  // Taken off at the top, the focus goes on to what's left.
  await on.getByRole("button", { name: "Fewer: Food" }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await expect(on).toContainText("Nothing yet");
  await expect(launches.locator(".group-face").first()).toBeFocused();

  // A module goes the same way.
  await (await openGroup(launches, "Module")).locator("select").selectOption("core-node");
  await expect(on).toContainText("Core node");
  await on.getByRole("button", { name: "Take off" }).click();
  await expect(on).toContainText("Nothing yet");
});

test("a launch too heavy for any vehicle says so in red words, against the most one carries (#371)", async ({ page }) => {
  const launches = await planning(page);
  const racks = (await openGroup(launches, "Science and comms")).getByRole("button", { name: "More: Lab rack" });
  for (let i = 0; i < 40 && !(await launches.locator(".load.bad").count()); i++) await racks.click();
  await expect(launches.locator(".load.bad")).toHaveText(/^[\d,]+ of [\d,]+ kg$/);
  await expect(launches.locator(".load.bad")).toHaveCSS("color", "rgb(255, 122, 134)");
  await expect(launches.locator("#planner-blockers")).toContainText("Split it into two launches");
  await expect(launches.getByRole("button", { name: "Order" })).toBeDisabled();
});

test("Order stays in view at 1280×800 and every Text size, whatever is open (#371)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const launches = await planning(page);
  await (await openGroup(launches, "Science and comms")).getByRole("button", { name: "More: Lab rack" }).click();
  for (const size of ["Normal", "Large", "Larger"]) {
    if (size !== "Normal") {
      await chooseSettings(page, { "Text size": size });
      await win(page, "launches");
    }
    for (const at of [0, 10_000]) {
      await page.locator("#launches-scroll").evaluate((el, top) => el.scrollTo(0, top), at);
      await expect(launches.getByRole("button", { name: /^Order for/ }), size).toBeInViewport({ ratio: 1 });
      await expect(launches.locator(".load"), size).toBeInViewport({ ratio: 1 });
    }
    // Something of the plan shows above it.
    expect((await page.locator("#launches-scroll").boundingBox())!.height, size).toBeGreaterThan(100);
  }
});

test("a module's details fold: Equipment is open, one at a time, and the group last opened is open on the next module (#372)", async ({ page }) => {
  await open(page, named(complicationSoon(), "Quiet Harbour"), "game.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 0, 0);
  const details = page.locator("#inspector");
  const face = (name: string) => details.locator(".group-face", { hasText: name });
  await expect(face("Equipment")).toHaveAttribute("aria-expanded", "true");
  // Folded, each still shows its main figure.
  await expect(face("Crew and air")).toContainText(/\d of \d · \w+ air/);
  await expect(face("Power and heat")).toContainText(/\d\.\d kW · \d+\.\d °C/);
  await expect(face("Connections")).toContainText(/\d/);

  // A piece opens to Remove, and says in words when it's shed; by keyboard, the focus stays on it.
  await details.locator(".piece-face", { hasText: "Battery" }).first().focus();
  await page.keyboard.press("Enter");
  const battery = details.locator(".piece.open");
  await expect(battery.locator(".piece-face")).toBeFocused();
  await expect(battery.getByRole("button", { name: "Remove" })).toBeVisible();

  await face("Power and heat").focus();
  await page.keyboard.press("Enter");
  await expect(details.locator(".group.open")).toHaveCount(1);
  await expect(face("Power and heat")).toBeFocused();
  // It stays open while its figures change...
  await page.locator('[data-speed="10"]').click();
  await page.waitForTimeout(500);
  await expect(face("Power and heat")).toHaveAttribute("aria-expanded", "true");
  await page.locator('[data-speed="0"]').click();
  // ...and on the next module.
  await clickCell(page, 0, 2);
  await expect(details.locator("h2")).not.toHaveText("Docking hub");
  await expect(face("Power and heat")).toHaveAttribute("aria-expanded", "true");
});

test("a fire shows at the top of a module's details, in words with what fights it, whatever is open (#372)", async ({ page }) => {
  const base = createCampaign(1);
  const burning = withFire({ ...base, campaign: { ...base.campaign!, cargo: { ...base.campaign!.cargo, extinguishers: 2 } } }, 3);
  await open(page, burning, "fire.json");
  await page.locator('[data-speed="0"]').click();
  await clickCell(page, 0, 2);
  const details = page.locator("#inspector");
  const fire = details.locator(".problem").first();
  await expect(fire).toContainText("Fire");
  await fire.getByRole("button", { name: "Fight fire" }).click();
  await expect(fire).toContainText("Crew are queued to fight it.");
});

/**
 * Every control of a window, reached with Tab from its first one: each is in sight when it has the
 * focus, not scrolled away or behind something else.
 */
async function byKeyboard(page: Page, root: string): Promise<{ missed: string[]; hidden: string[] }> {
  const controls = await page.evaluate((selector) => {
    const all = [...document.querySelector(selector)!.querySelectorAll<HTMLElement>("button, select, input, summary")];
    const usable = all.filter((el) => !(el as HTMLButtonElement).disabled && el.checkVisibility());
    usable.forEach((el, i) => el.setAttribute("data-stop", String(i)));
    usable[0]?.focus();
    return usable.map((el) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 50));
  }, root);
  const reached = new Set<number>();
  const hidden: string[] = [];
  for (let i = 0; i < controls.length + 2; i++) {
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const stop = el?.getAttribute("data-stop");
      if (!el || stop === null || stop === undefined) return null;
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { stop: Number(stop), seen: top !== null && (el === top || el.contains(top)) };
    });
    if (at) {
      reached.add(at.stop);
      if (!at.seen) hidden.push(controls[at.stop] ?? "");
    }
    await page.keyboard.press("Tab");
  }
  return { missed: controls.filter((_, i) => !reached.has(i)), hidden };
}

for (const size of ["Normal", "Large", "Larger"]) {
  test(`every window is worked with the keyboard alone at 1280×800, with ${size} text (#373)`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, named(complicationSoon(), "Quiet Harbour"), "game.json");
    if (size !== "Normal") await chooseSettings(page, { "Text size": size });
    await page.locator('[data-speed="0"]').click();
    const nothing = { missed: [], hidden: [] };
    for (const id of ["chapter", "contracts", "launches", "jobs", "development", "cargo", "money"] as const) {
      const button = page.locator(`#toolbar [data-window="${id}"]`);
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await page.waitForTimeout(150);
      expect(await byKeyboard(page, "#window"), id).toEqual(nothing);
      // A folded line opens with Enter and keeps the focus.
      const fold = page.locator("#window [data-key][aria-expanded='false']:visible").first();
      if ((await fold.count()) > 0) {
        const key = await fold.getAttribute("data-key");
        await fold.focus();
        await page.keyboard.press("Enter");
        const opened = page.locator(`#window [data-key="${key}"]`);
        await expect(opened, id).toHaveAttribute("aria-expanded", "true");
        await expect(opened, id).toBeFocused();
        expect(await byKeyboard(page, "#window"), `${id}, ${key} open`).toEqual(nothing);
      }
    }
    await page.keyboard.press("Escape");
    await clickCell(page, 0, 0);
    for (const group of ["Equipment", "Crew and air", "Power and heat", "Connections"]) {
      await openGroup(page.locator("#inspector"), group);
      await page.waitForTimeout(150);
      expect(await byKeyboard(page, "#inspector"), group).toEqual(nothing);
    }
  });
}
