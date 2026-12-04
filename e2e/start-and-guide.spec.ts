// Starting a game, the tour, and the chapter guide.
import {
  advance,
  createCampaign,
  type Station,
} from "../src/sim";
import { closeBriefing, expect, load, menu, test, win } from "./helpers";
import { newCrewDocked, play } from "./scenarios";

test.use({ start: "start screen" });

test.describe("a first visit", () => {
  test.use({ start: "sandbox", firstVisit: true });

  test("first visit shows the tour; skipping it sticks across a reload", async ({ page }) => {
    const tour = page.getByRole("region", { name: "Tour" });
    await expect(tour).toBeVisible();
    await expect(tour).toContainText("Welcome to Orbitwright");
    await tour.getByRole("button", { name: "Start" }).click();
    await expect(tour).toContainText("Power first");

    await tour.getByRole("button", { name: "Skip tour" }).click();
    await expect(tour).toBeHidden();
    await page.reload();
    await expect(page.locator("#view canvas")).toBeVisible();
    await expect(tour).toBeHidden();
  });
});

test("starts a campaign from the start screen, with money and no build tools", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText(/Campaign/);
  await expect(page.locator("#money")).toHaveText("$100.0M");
  await expect(page.locator("#crew-total")).toHaveText("2 / 4 beds");
  await expect(page.locator("#public-interest")).toHaveText("30.0 / 100");
  await expect(page.locator("#food")).toHaveText(/^6\d orbits$/);
  await expect(await win(page, "money")).toContainText("settle at the end of each orbit");
  await expect(await win(page, "cargo")).toContainText("Supplies");
  await expect(page.getByRole("button", { name: /^Habitat/ })).toBeHidden();
  await expect(page.getByRole("region", { name: "Tour" })).toBeHidden();

  // Building by key is refused, and says why.
  await page.keyboard.press("3");
  await expect(page.locator("#message")).toContainText("arrive by launch");

  // It survives a reload as a campaign.
  await page.reload();
  await expect(page.locator("#money")).toHaveText("$100.0M");
  await expect(page.getByRole("dialog", { name: "New game" })).toBeHidden();
});

test("a campaign opens with chapter 1's briefing, milestones and guided first steps", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  const briefing = page.getByRole("dialog", { name: "Chapter 1: Seed" });
  await expect(briefing).toContainText("Welcome aboard");
  await briefing.getByRole("button", { name: "Begin" }).click();
  await expect(briefing).toBeHidden();

  await expect((await win(page, "chapter"))).toContainText("Keep the 2 crew safe for 3 orbits");
  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide).toContainText("Take a contract");
  await (await win(page, "contracts")).locator(".offer", { hasText: "Sleep study" }).getByRole("button", { name: "Accept" }).click();
  await expect(guide).toContainText("Plan a launch");

  // The briefing can be read again, and stays read across a reload.
  await (await win(page, "chapter")).getByRole("button", { name: "Briefing" }).click();
  await expect(briefing).toBeVisible();
  await briefing.getByRole("button", { name: "Begin" }).click();
  await page.reload();
  await expect((await win(page, "chapter"))).toContainText("Chapter 1: Seed");
  await expect(briefing).toBeHidden();
});

test("in a campaign, once the first steps are done the guide lists what's left of the chapter", async ({ page }) => {
  // The first steps done: a contract taken, a launch arrived, something installed.
  const base = createCampaign(7);
  const offer = base.campaign?.board.find((o) => o.contract.id === "sleep-study")?.offerId ?? 0;
  const taken = play(base, { type: "accept-contract", offerId: offer });
  const c = taken.campaign as NonNullable<Station["campaign"]>;
  await load(page, advance({ ...taken, campaign: { ...c, record: { launchesArrived: 1, installs: 1 } } }, 1), "steps.json");

  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide).toContainText("Still to do");
  await expect(guide).toContainText("2 of 4 milestones done");
  await expect(guide).toContainText("Keep the 2 crew safe for 3 orbits");
  await expect(guide).not.toContainText("Get a first launch to the station");
});

test("starting a sandbox closes a campaign's waiting crew pop-up", async ({ page }) => {
  await load(page, newCrewDocked(), "crew.json");
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeVisible();
  await (await menu(page)).getByRole("button", { name: "New game…" }).click();
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Sandbox/ }).click();
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeHidden();
});

test("the station menu folds the panel's New game, Export, Import and settings away until opened (#196)", async ({ page }) => {
  await load(page, newCrewDocked(), "menu.json");
  const details = page.locator("#station-menu");
  await expect(details.getByRole("button", { name: "Export" })).toBeHidden();
  const opened = await menu(page);
  // Export downloads the station.
  const download = page.waitForEvent("download");
  await opened.getByRole("button", { name: "Export" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  // Choosing something folds the menu away.
  await expect(details.getByRole("button", { name: "Export" })).toBeHidden();
  // Import asks for a file.
  const chooser = page.waitForEvent("filechooser");
  await (await menu(page)).getByRole("button", { name: "Import" }).click();
  await chooser;
  // The settings are there, and a click elsewhere folds it away.
  await expect((await menu(page)).getByLabel("Show hints")).toBeChecked();
  await expect(details.getByLabel("Pause for decisions")).toBeChecked();
  await page.mouse.click(700, 300);
  await expect(details.getByLabel("Show hints")).toBeHidden();
});
