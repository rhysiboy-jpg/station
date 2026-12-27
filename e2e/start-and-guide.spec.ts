// Starting a game, the tour, and the chapter guide.
import {
  advance,
  createCampaign,
  saveStation,
  TICKS_PER_ORBIT,
  type Station,
} from "../src/sim";
import { carryOn, closeBriefing, expect, importSave, load, named, newGame, openEntry, openLoadGame, openPause, openThisGame, pauseScreen, playSaved, resume, test, toMission, win } from "./helpers";
import { newCrewDocked, play } from "./scenarios";

test.use({ start: "title" });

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
    await carryOn(page);
    await expect(page.locator("#mode-label")).toBeVisible();
    await expect(tour).toBeHidden();
  });
});

test("starts a campaign on a chosen difficulty (#244), kept in the save", async ({ page }) => {
  await newGame(page, "Campaign", { difficulty: "Hard" });
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
  await carryOn(page);
  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
});

test("a Hard campaign keeps one save (#248): no Export, and an abandoned station has nothing to go back to", async ({ page }) => {
  await newGame(page, "Campaign", { difficulty: "Hard" });
  await closeBriefing(page);

  const game = await openThisGame(page);
  await expect(game.getByRole("button", { name: "Export" })).toBeDisabled();
  await expect(game.getByRole("button", { name: "Export" })).toHaveAccessibleDescription("Export opens once the campaign is complete.");
  await expect(game.getByRole("group", { name: "Earlier points" })).toContainText("One save, overwritten as you play: there's nothing earlier to go back to.");
  await page.keyboard.press("Escape");
  await resume(page);

  // One abandoned a few orbits on.
  const running = advance(createCampaign(1, "hard"), 200);
  const abandoned: Station = { ...running, abandoned: true, abandonedBecause: "co2" };
  await importSave(page, abandoned, "hard.json");
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("a Hard campaign keeps one save, so there's no going back");
  await expect(banner.locator("#abandoned-backups")).toBeHidden();

  // The one save is the abandoned station: opening it again doesn't go back.
  await page.reload();
  await playSaved(page, abandoned.mission.name);
  await expect(banner).toBeVisible();
  await expect(banner.locator("#abandoned-backups")).toBeHidden();
});

test("games are kept side by side (#355): a new one or an imported one leaves the others as they were", async ({ page }) => {
  await newGame(page, "Sandbox", { name: "First Light" });
  await newGame(page, "Campaign", { name: "Second Wind" });
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await importSave(page, { ...newCrewDocked(), mission: { ...createCampaign(9).mission, name: "Third Time" } }, "third.json");
  await expect(page.locator("#mission")).toContainText("Third Time");
  await closeBriefing(page);
  // Its new crew can wait.
  await page.getByRole("dialog", { name: "New crew aboard" }).getByRole("button", { name: "Later" }).click();

  // All three are listed, and open as they were left.
  const screen = await openLoadGame(page);
  await expect(screen.locator(".saved-game")).toHaveText([/^Third TimeCampaign · /, /^Second WindCampaign · Standard · Chapter 1 · Orbit 1/, /^First LightSandbox · Standard · Orbit 1/]);
  await page.keyboard.press("Escape");
  await playSaved(page, "First Light");
  await expect(page.locator("#mode-label")).toHaveText("Sandbox");
  await expect(page.getByRole("dialog", { name: "New crew aboard" })).toBeHidden();

  // The one last played carries on next time.
  await carryOn(page);
  await expect(page.locator("#mission")).toContainText("First Light");
  await page.reload();
  await playSaved(page, "Second Wind");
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
  await playSaved(page, left.mission.name);
  await closeBriefing(page);
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  await expect(banner.locator("#abandoned-backups").getByRole("button")).toHaveText(["Start of chapter 1", "Back to orbit 3", "Back to orbit 2"]);
  await banner.getByRole("button", { name: "Back to orbit 3" }).click();
  await expect(banner).toBeHidden();
  await expect(page.locator("#message")).toContainText("Back to orbit 3");
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  // The same game goes on from there: it isn't another one.
  await carryOn(page);
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  await expect((await openLoadGame(page)).locator(".saved-game")).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /autosave|campaign\.(chapters|backups)/.test(k)))).toEqual([]);
});

test("a browser with no room left says so, and carries on (#355)", async ({ page }) => {
  await newGame(page, "Sandbox");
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
  await closeBriefing(page);
  await page.getByRole("dialog", { name: "New crew aboard" }).getByRole("button", { name: "Later" }).click();
  await expect((await openPause(page)).locator("#save-state")).toContainText("Not being saved: this browser has no room left.");
  await resume(page);
  // Room again: it's saved at the next chance, with nothing for the player to do.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("filler.")) localStorage.removeItem(key);
    window.dispatchEvent(new Event("pagehide"));
  });
  await expect((await openPause(page)).locator("#save-state")).toContainText("Saved just now.");
});

test("a campaign in geostationary orbit (#245), once one is complete, shows it in the HUD", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("orbitwright.campaignBests", JSON.stringify({ standard: 244 })));
  await newGame(page, "Campaign", { orbit: "Geostationary" });
  await expect(page.locator("#briefing-body")).toContainText("geostationary orbit");
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText("Campaign · geostationary orbit");
  await expect(page.locator("#money")).toHaveText("$200.0M");
  await expect(page.locator("#phase-countdown")).toHaveText("Always in sunlight");
  await carryOn(page);
  await expect(page.locator("#mode-label")).toHaveText("Campaign · geostationary orbit");
});

test("starts a campaign from the title, with money and no build tools", async ({ page }) => {
  await newGame(page, "Campaign");
  await closeBriefing(page);

  await expect(page.locator("#mode-label")).toHaveText(/Campaign/);
  await expect(page.locator("#money")).toHaveText("$100.0M");
  await expect(page.locator("#crew-total")).toHaveText("2 / 4 beds");
  await expect(page.locator("#public-interest")).toHaveText("30.0");
  await expect(page.locator("#food")).toHaveText(/^6\d orbits$/);
  await expect(await win(page, "money")).toContainText("settle at the end of each orbit");
  await expect(await win(page, "cargo")).toContainText("Supplies");
  await expect(page.getByRole("button", { name: /^Habitat/ })).toBeHidden();
  await expect(page.getByRole("region", { name: "Tour" })).toBeHidden();

  // Building by key is refused, and says why.
  await page.keyboard.press("3");
  await expect(page.locator("#message")).toContainText("arrive by launch");

  // It survives a reload as a campaign.
  await carryOn(page);
  await expect(page.locator("#money")).toHaveText("$100.0M");
});

test("a campaign opens with chapter 1's briefing, milestones and guided first steps", async ({ page }) => {
  await newGame(page, "Campaign");
  const briefing = page.getByRole("dialog", { name: "Chapter 1: Seed" });
  await expect(briefing).toContainText("Welcome aboard");
  await briefing.getByRole("button", { name: "Begin" }).click();
  await expect(briefing).toBeHidden();

  await expect((await win(page, "chapter"))).toContainText("Keep the 2 crew safe for 3 orbits");
  const guide = page.getByRole("region", { name: "Chapter guide" });
  await expect(guide).toContainText("Take a contract");
  await (await openEntry((await win(page, "contracts")).locator(".offer", { hasText: "Sleep study" }))).getByRole("button", { name: "Accept" }).click();
  await expect(guide).toContainText("Plan a launch");

  // The briefing can be read again, and stays read across a reload.
  await (await win(page, "chapter")).getByRole("button", { name: "Briefing" }).click();
  await expect(briefing).toBeVisible();
  await briefing.getByRole("button", { name: "Begin" }).click();
  await carryOn(page);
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

for (const [width, height, textSize] of [
  [1280, 800, "normal"],
  [1024, 600, "normal"],
  // And with the largest text (#361).
  [1280, 800, "larger"],
] as const) test.describe(`with ${textSize} text`, () => {
  test.use({ textSize });
  test(`at ${width}×${height} the bottom bar, news, pop-ups, corner and guide fit (#225)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // As long a name as there can be, in the corner (#360).
    await load(page, named(newCrewDocked(), "The Very Long Way Round the World"), "crew.json");
    const box = async (selector: string) => {
      // The pop-up opens on the frame after the game loads, which a busy machine draws late.
      await expect(page.locator(selector)).toBeVisible();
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
    // The guide keeps clear of the corner and the status column.
    const corner = await box("#panel");
    const guide = await box(".tour:not([hidden])");
    expect(guide.x).toBeGreaterThanOrEqual(corner.x + corner.width);
    expect(guide.x + guide.width).toBeLessThanOrEqual(right.x);
    // A campaign window opens under the corner, not over it.
    await page.getByRole("dialog", { name: "New crew aboard" }).getByRole("button", { name: "Later" }).click();
    await page.locator('#toolbar [data-window="contracts"]').click();
    const contracts = await box("#window");
    expect(contracts.y).toBeGreaterThanOrEqual(corner.y + corner.height);
    expect(contracts.y + contracts.height).toBeLessThanOrEqual(bar.y);
  });
});

test("a new game comes with a Mission patch to keep or change (#296), shown in the corner and on the briefing", async ({ page }) => {
  const dialog = await toMission(page, "Campaign");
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
  await dialog.getByRole("button", { name: "Launch" }).click();
  const briefing = page.getByRole("dialog", { name: /^Chapter 1/ });
  await expect(briefing.getByRole("img", { name: words })).toBeVisible();
  await expect(briefing.getByText("Kettle & Sons", { exact: true })).toBeVisible();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();

  const corner = page.locator("#mission");
  await expect(corner.getByRole("img", { name: words })).toBeVisible();
  await expect(corner.getByRole("heading", { name: "Kettle & Sons" })).toBeVisible();
  // The exported file is named after the mission, and holds it.
  const game = await openThisGame(page);
  const [download] = await Promise.all([page.waitForEvent("download"), game.getByRole("button", { name: "Export" }).click()]);
  expect(download.suggestedFilename()).toBe("kettle-sons-orbit-1.json");
  const exported = (await download.path())!;

  // A reload keeps it.
  await carryOn(page);
  await expect(corner.getByRole("img", { name: words })).toBeVisible();

  // This game changes it: Cancel and Esc don't, Save does. The game's own keys stay out of the dialog.
  await openThisGame(page);
  const designer = page.getByRole("dialog", { name: "Mission patch" });
  const open = () => game.getByRole("button", { name: "Change name and patch…" }).click();
  await open();
  await expect(designer.getByRole("textbox", { name: "Mission name" })).toBeFocused();
  await designer.getByRole("combobox", { name: "Shape", exact: true }).selectOption("Oval");
  await page.keyboard.press("Escape");
  await expect(designer).toBeHidden();
  await expect(game.getByRole("img", { name: words })).toBeVisible();
  await open();
  await designer.getByRole("combobox", { name: "Shape", exact: true }).selectOption("Oval");
  await designer.getByRole("textbox", { name: "Mission name" }).fill("<b>Second</b> Kite");
  await designer.getByRole("button", { name: "Save" }).click();
  const second = "Mission patch of bSecond/b Kite: oval, rocket, in white and teal";
  await expect(game.getByRole("img", { name: second })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pauseScreen(page).getByRole("img", { name: second })).toBeVisible();
  await resume(page);
  await expect(corner.getByRole("img", { name: second })).toBeVisible();

  // Importing the file brings back the mission it was saved with.
  await page.locator("#import-file").setInputFiles(exported);
  await expect(corner.getByRole("img", { name: words })).toBeVisible();
});
