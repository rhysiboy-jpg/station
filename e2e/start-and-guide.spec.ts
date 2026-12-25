// Starting a game, the tour, and the chapter guide.
import {
  advance,
  createCampaign,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "../src/sim";
import { closeBriefing, expect, importSave, load, menu, test, win } from "./helpers";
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

test("starts a campaign on a chosen difficulty (#244), kept in the save", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await expect(dialog.getByRole("radio", { name: "Standard" })).toBeChecked();
  await dialog.getByRole("radio", { name: "Hard" }).check();
  await dialog.getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
  await page.reload();
  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
});

test("a Hard campaign keeps one save (#248): no Export, and an abandoned station has nothing to go back to", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "New game" });
  const note = dialog.getByText("Hard keeps one save, overwritten as you play");
  await expect(note).toBeHidden();
  await dialog.getByRole("radio", { name: "Hard" }).check();
  await expect(note).toBeVisible();
  await dialog.getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);

  const panel = await menu(page);
  const exportButton = panel.getByRole("button", { name: "Export" });
  await expect(exportButton).toBeDisabled();
  await expect(exportButton).toHaveAttribute("title", "A Hard campaign keeps one save: Export opens once the campaign is complete.");

  // One abandoned a few orbits on.
  const running = advance(createCampaign(1, "hard"), 200);
  const abandoned: Station = { ...running, abandoned: true, abandonedBecause: "co2" };
  await importSave(page, abandoned, "hard.json");
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("a Hard campaign keeps one save, so there's no going back");
  await expect(banner.locator("#abandoned-backups")).toBeHidden();

  // The one save is the abandoned station: a reload doesn't go back.
  await page.reload();
  await expect(banner).toBeVisible();
  await expect(banner.locator("#abandoned-backups")).toBeHidden();
});

test("games are kept side by side (#355): a new one or an imported one leaves the others as they were", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByRole("textbox", { name: "Mission name" }).fill("First Light");
  await dialog.getByRole("button", { name: /^Sandbox/ }).click();
  await expect((await menu(page)).getByText("Your other games")).toBeHidden();
  await (await menu(page)).getByRole("button", { name: "New game…" }).click();
  await dialog.getByRole("textbox", { name: "Mission name" }).fill("Second Wind");
  await dialog.getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await importSave(page, { ...newCrewDocked(), mission: { ...createCampaign(9).mission, name: "Third Time" } }, "third.json");
  await expect(page.locator("#mission")).toContainText("Third Time");

  // The other two are listed, and open as they were left.
  const games = (await menu(page)).locator("#saved-games").getByRole("button");
  await expect(games).toHaveText([/^Second WindCampaign · Standard · Chapter 1 · Orbit 1$/, /^First LightSandbox · Standard · Orbit 1$/]);
  await games.filter({ hasText: "First Light" }).click();
  await expect(page.locator("#mode-label")).toHaveText("Sandbox");
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeHidden();

  // The one last played opens next time.
  await page.reload();
  await expect(page.locator("#mission")).toContainText("First Light");
  await expect((await menu(page)).locator("#saved-games").getByRole("button")).toHaveText([/^Third Time/, /^Second Wind/]);
  await (await menu(page)).getByRole("button", { name: /^Second Wind/ }).click();
  await expect(page.locator("#money")).toHaveText("$100.0M");
});

test("the game kept before there could be several (#355) is still there, with its Earlier points to go back to", async ({ page }) => {
  // As the game left them before: one autosave, the starts of its chapters, and its last orbits.
  const start = createCampaign(5);
  const at = (orbit: number): Station => ({ ...start, tick: (orbit - 1) * TICKS_PER_ORBIT });
  const left: Station = { ...at(4), abandoned: true, abandonedBecause: "co2" };
  await page.evaluate(
    (kept) => {
      for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value);
    },
    {
      "orbitwright.autosave": saveStation(left),
      "orbitwright.campaign.chapters": JSON.stringify([{ seed: 5, chapter: 1, save: saveStation(start) }]),
      "orbitwright.campaign.backups": JSON.stringify([2, 3, 4].map((orbit) => ({ seed: 5, orbit, save: saveStation(at(orbit)) }))),
    },
  );
  await page.reload();
  await closeBriefing(page);
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  await expect(banner.locator("#abandoned-backups").getByRole("button")).toHaveText(["Start of chapter 1", "Back to orbit 3", "Back to orbit 2"]);
  await banner.getByRole("button", { name: "Back to orbit 3" }).click();
  await expect(banner).toBeHidden();
  await expect(page.locator("#message")).toContainText("Back to orbit 3");
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  // The same game goes on from there: it isn't another one.
  await expect((await menu(page)).getByText("Your other games")).toBeHidden();
  await page.reload();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /autosave|campaign\.(chapters|backups)/.test(k)))).toEqual([]);
});

test("a browser with no room left says so, and carries on (#355)", async ({ page }) => {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Sandbox/ }).click();
  await page.evaluate(() => {
    const big = "x".repeat(1_000_000);
    let filled = 0;
    for (let size = big.length; size >= 1; size = Math.floor(size / 2)) {
      try {
        for (;;) localStorage.setItem(`filler.${filled++}`, big.slice(0, size));
      } catch {
        // Full at this size: smaller ones next.
      }
    }
  });
  await importSave(page, newCrewDocked(), "crew.json");
  await expect(page.locator("#message")).toContainText("no room left, so your game isn't being saved");
  await expect((await menu(page)).locator("#save-state")).toHaveText("Not being saved: this browser has no room left.");
  // Room again: it's saved at the next chance, with nothing for the player to do.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("filler.")) localStorage.removeItem(key);
    window.dispatchEvent(new Event("pagehide"));
  });
  await expect((await menu(page)).locator("#save-state")).toHaveText("Saves itself in this browser.");
});

test("offers geostationary orbit once a campaign is complete (#245), and the HUD shows it", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "New game" });
  const geo = dialog.getByRole("radio", { name: "Geostationary" });
  await expect(geo).toBeDisabled();
  await expect(dialog.getByText("Geostationary opens once you complete a campaign.")).toBeVisible();

  // A campaign completed before: its best is in the store.
  await page.evaluate(() => localStorage.setItem("orbitwright.campaignBests", JSON.stringify({ standard: 244 })));
  await dialog.getByRole("button", { name: /^Sandbox/ }).click();
  await (await menu(page)).getByRole("button", { name: "New game…" }).click();
  await expect(geo).toBeEnabled();
  await expect(dialog.getByText("Geostationary opens once you complete a campaign.")).toBeHidden();
  await geo.check();
  await dialog.getByRole("button", { name: /^Campaign/ }).click();
  await expect(page.locator("#briefing-body")).toContainText("geostationary orbit");
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText("Campaign · geostationary orbit");
  await expect(page.locator("#money")).toHaveText("$200.0M");
  await expect(page.locator("#phase-countdown")).toHaveText("Always in sunlight");
  await page.reload();
  await expect(page.locator("#mode-label")).toHaveText("Campaign · geostationary orbit");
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

test("another station starts clean: no overlay left on, and a crew Decision put off with Later asks again (#225)", async ({ page }) => {
  await load(page, newCrewDocked(), "crew.json");
  const popup = page.getByRole("dialog", { name: "New crew aboard" });
  await popup.getByRole("button", { name: "Later" }).click();
  await expect(popup).toBeHidden();
  await page.keyboard.press("h");
  await expect(page.locator('[data-overlay="heat"]')).toHaveAttribute("aria-pressed", "true");
  // The same save again: a different station value, so nothing of the first carries over.
  await importSave(page, newCrewDocked(), "crew.json");
  await expect(popup).toBeVisible();
  await expect(page.locator('[data-overlay="heat"]')).toHaveAttribute("aria-pressed", "false");
});

for (const [width, height] of [
  [1280, 800],
  [1024, 600],
] as const) {
  test(`at ${width}×${height} the bottom bar, news, pop-ups, menu and guide fit (#225)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, newCrewDocked(), "crew.json");
    const box = async (selector: string) => {
      const b = await page.locator(selector).boundingBox();
      if (!b) throw new Error(`${selector} not shown`);
      return b;
    };
    const right = await box(".right-column");
    const bar = await box(".bottom-bar");
    expect(bar.x + bar.width).toBeLessThanOrEqual(right.x);
    expect((await box(".ticker")).width).toBeGreaterThanOrEqual(150);
    // The pop-up stays on screen, whatever the window's height.
    const popup = await box("#crew-popup");
    expect(popup.y).toBeGreaterThanOrEqual(0);
    expect(popup.y + popup.height).toBeLessThanOrEqual(bar.y);
    // The guide keeps clear of the status column.
    const guide = await box(".tour:not([hidden])");
    expect(guide.x + guide.width).toBeLessThanOrEqual(right.x);
    // The station menu opens over a campaign window, not behind it.
    await page.getByRole("dialog", { name: "New crew aboard" }).getByRole("button", { name: "Later" }).click();
    await page.locator('#toolbar [data-window="launches"]').click();
    const details = await menu(page);
    const item = await details.getByRole("button", { name: "New game…" }).boundingBox();
    if (!item) throw new Error("no menu item");
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("#station-menu") !== null, [item.x + item.width / 2, item.y + item.height / 2] as const);
    expect(top).toBe(true);
  });
}

test("a new game comes with a Mission patch to keep or change (#296), shown in the menu and on the briefing", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "New game" });
  const name = dialog.getByRole("textbox", { name: "Mission name" });
  const patch = dialog.getByRole("img", { name: /^Mission patch of/ });
  await expect(name).not.toHaveValue("");

  // Surprise me makes another; a name typed by the player stays.
  const before = await patch.getAttribute("aria-label");
  await dialog.getByRole("button", { name: "Surprise me" }).click();
  await expect(patch).not.toHaveAttribute("aria-label", before!);
  const long = "The Extraordinarily Long Missionn";
  await name.fill(`${long} and more`);
  await dialog.getByRole("button", { name: "Surprise me" }).click();
  await expect(name).toHaveValue(long.slice(0, 32));

  // Each choice is a list of names, worked from the keyboard; a colour in use swaps.
  await dialog.getByRole("combobox", { name: "Shape", exact: true }).focus();
  await page.keyboard.type("Hex");
  await dialog.getByRole("combobox", { name: "Symbol", exact: true }).selectOption("Rocket");
  await dialog.getByRole("combobox", { name: "Trim", exact: true }).selectOption("None");
  await dialog.getByRole("combobox", { name: "Symbol colour", exact: true }).selectOption("White");
  await dialog.getByRole("combobox", { name: "Background", exact: true }).selectOption("Teal");
  await dialog.getByRole("combobox", { name: "Symbol colour", exact: true }).selectOption("Teal");
  await expect(patch).toHaveAttribute("aria-label", `Mission patch of ${long.slice(0, 32)}: hexagon, rocket, in white and teal`);

  await name.fill("Kettle & Sons");
  const words = "Mission patch of Kettle & Sons: hexagon, rocket, in white and teal";
  await dialog.getByRole("button", { name: /^Campaign/ }).click();
  const briefing = page.getByRole("dialog", { name: /^Chapter 1/ });
  await expect(briefing.getByRole("img", { name: words })).toBeVisible();
  await expect(briefing.getByText("Kettle & Sons", { exact: true })).toBeVisible();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();

  const panel = await menu(page);
  await expect(panel.getByRole("img", { name: words })).toBeVisible();
  // The exported file is named after the mission, and holds it.
  const [download] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Export" }).click()]);
  expect(download.suggestedFilename()).toBe("kettle-sons-orbit-1.json");
  const exported = (await download.path())!;

  // A reload keeps it.
  await page.reload();
  await expect((await menu(page)).getByRole("img", { name: words })).toBeVisible();

  // Settings changes it: Cancel and Esc don't, Save does. The game's own keys stay out of the dialog.
  const settings = page.getByRole("dialog", { name: "Mission patch" });
  const open = async () => (await menu(page)).getByRole("button", { name: "Mission patch…" }).click();
  await open();
  await expect(settings.getByRole("textbox", { name: "Mission name" })).toBeFocused();
  await settings.getByRole("combobox", { name: "Shape", exact: true }).selectOption("Oval");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect((await menu(page)).getByRole("img", { name: words })).toBeVisible();
  await open();
  await settings.getByRole("combobox", { name: "Shape", exact: true }).selectOption("Oval");
  await settings.getByRole("textbox", { name: "Mission name" }).fill("<b>Second</b> Kite");
  await settings.getByRole("button", { name: "Save" }).click();
  await expect((await menu(page)).getByRole("img", { name: "Mission patch of bSecond/b Kite: oval, rocket, in white and teal" })).toBeVisible();

  // Importing the file brings back the mission it was saved with.
  await page.locator("#import-file").setInputFiles(exported);
  await expect((await menu(page)).getByRole("img", { name: words })).toBeVisible();
});
