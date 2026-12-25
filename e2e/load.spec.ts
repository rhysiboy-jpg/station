// The Load game screen (#357): the saved games, where each can start from, and what can be done with them.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createCampaign, createStation, loadStation, TICKS_PER_ORBIT, type Station } from "../src/sim";
import { closeBriefing, expect, loadGameScreen, named, openLoadGame, playSaved, test, title, withGames, type KeptGame } from "./helpers";

test.use({ start: "title" });

const start = named(createCampaign(5), "Long Haul");
const at = (orbit: number): Station => ({ ...start, tick: (orbit - 1) * TICKS_PER_ORBIT + 300 });
/** Four orbits in, with what it keeps to go back to. */
const campaign: KeptGame = { station: at(4), points: { "chapter.1": start, "orbit.2": at(2), "orbit.3": at(3), "orbit.4": at(4) } };
const hard = named(createCampaign(6, "hard"), "Open Meadow");
const sandbox = named(createStation(), "First Light");
const abandoned: KeptGame = { station: { ...named(at(4), "Lost Cause"), abandoned: true, abandonedBecause: "co2" }, points: { "orbit.3": at(3) } };

const chosen = (page: Page) => loadGameScreen(page).locator(".saved-game:has(:checked)");
const startFrom = (page: Page) => loadGameScreen(page).getByRole("group", { name: "Start from" });
const button = (page: Page, name: string) => loadGameScreen(page).getByRole("button", { name, exact: true });
/** The picture on the card: how many different colours are in it, none if there isn't one. */
const colours = (page: Page) =>
  page.locator("#load-picture").evaluate((canvas: HTMLCanvasElement) => {
    if (canvas.width === 0) return 0;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });

test("lists every game with what it is and when it was played, and shows the chosen one's station", async ({ page }) => {
  await withGames(page, campaign, hard, sandbox, abandoned);
  const screen = await openLoadGame(page);
  await expect(screen.locator(".saved-game")).toHaveText([
    "Long HaulCampaign · Standard · Chapter 1 · Orbit 4Just now",
    "Open MeadowCampaign · Hard · Chapter 1 · Orbit 1 · One save1 day ago",
    "First LightSandbox · Standard · Orbit 12 days ago",
    "Lost CauseCampaign · Standard · Chapter 1 · Orbit 4 · Abandoned3 days ago",
  ]);
  await expect(screen.locator(".saved-game .patch svg")).toHaveCount(4);
  // The latest played is chosen, and will start from where it was left.
  await expect(chosen(page)).toContainText("Long Haul");
  await expect(screen.getByRole("heading", { level: 2 })).toHaveText("Long Haul");
  await expect(startFrom(page).getByRole("radio")).toHaveCount(5);
  await expect(startFrom(page).getByRole("radio", { name: "Latest · Orbit 4" })).toBeChecked();
  await expect.poll(() => colours(page), { timeout: 20_000 }).toBeGreaterThan(1000);

  // Hard has one save: nothing earlier, and no Export until it's complete.
  await screen.getByRole("radio", { name: /^Open Meadow/ }).check();
  await expect(startFrom(page).getByRole("radio")).toHaveCount(1);
  await expect(screen).toContainText("One save, overwritten as you play: there's nothing earlier to go back to. Export opens once the campaign is complete.");
  await expect(button(page, "Export")).toBeDisabled();
  await button(page, "Load").click();
  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
});

test("a Campaign starts from an Earlier point, once the player agrees to lose what came after", async ({ page }) => {
  await withGames(page, campaign, sandbox);
  await openLoadGame(page);
  await startFrom(page).getByRole("radio", { name: "Back to orbit 3" }).check();
  await button(page, "Load").click();
  const question = page.getByRole("alertdialog", { name: "Go back to orbit 3?" });
  await expect(question).toContainText("Long Haul plays on from there, and its latest save, on orbit 4, is replaced.");
  // The answer that changes nothing is the one ready to press.
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toBeHidden();
  await expect(button(page, "Load")).toBeFocused();

  await button(page, "Load").click();
  await question.getByRole("button", { name: "Go back" }).click();
  await expect(loadGameScreen(page)).toBeHidden();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  await closeBriefing(page);
  // It's still one game, which goes on from there.
  await openLoadGame(page);
  await expect(loadGameScreen(page).locator(".saved-game")).toHaveCount(2);
  await expect(chosen(page)).toContainText("Long HaulCampaign · Standard · Chapter 1 · Orbit 3");
});

test("an abandoned station opens to be looked at, or goes back without a question", async ({ page }) => {
  await withGames(page, abandoned);
  const screen = await openLoadGame(page);
  await expect(screen).toContainText("The crew left on orbit 4. You can look at what went wrong, or go back to an Earlier point.");
  await button(page, "Load").click();
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  // It's read out (#363), and as there's more than one answer, Enter gives none.
  await expect(banner).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(banner).toBeVisible();

  await page.reload();
  await openLoadGame(page);
  await startFrom(page).getByRole("radio", { name: "Back to orbit 3" }).check();
  await button(page, "Load").click();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 3");
  await expect(banner).toBeHidden();
});

test("a game can be renamed, exported, brought back in and deleted, and the others aren't touched", async ({ page }) => {
  await withGames(page, campaign, sandbox);
  const screen = await openLoadGame(page);
  const others = () => page.evaluate(() => localStorage.getItem("orbitwright.game.g1"));
  const before = await others();

  await button(page, "Rename…").click();
  const patch = page.getByRole("dialog", { name: "Mission patch" });
  await expect(patch.getByRole("textbox", { name: "Mission name" })).toBeFocused();
  await patch.getByRole("textbox", { name: "Mission name" }).fill("Short Haul");
  await page.keyboard.press("Enter");
  await expect(patch).toBeHidden();
  await expect(chosen(page)).toContainText("Short Haul");
  await expect(button(page, "Rename…")).toBeFocused();
  // Esc leaves it as it was, and stays on the screen.
  await button(page, "Rename…").click();
  await patch.getByRole("textbox", { name: "Mission name" }).fill("Nothing");
  await page.keyboard.press("Escape");
  await expect(patch).toBeHidden();
  await expect(chosen(page)).toContainText("Short Haul");

  // An Earlier point goes out as a file, and comes back as a game of its own.
  await startFrom(page).getByRole("radio", { name: "Start of chapter 1" }).check();
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Export").click()]);
  expect(file.suggestedFilename()).toBe("short-haul-orbit-1.json");
  const save = readFileSync((await file.path())!, "utf8");
  expect(loadStation(save)).toMatchObject({ ok: true, station: { tick: 0, mission: { name: "Short Haul" } } });
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Import a file…").click()]);
  await picker.setFiles({ name: "back.json", mimeType: "application/json", buffer: Buffer.from(save) });
  await expect(screen.locator(".saved-game")).toHaveText([/^Short Haul.*Orbit 1Just now/, /^Short Haul.*Orbit 4Just now/, /^First Light/]);
  await expect(chosen(page)).toContainText("Orbit 1");
  await expect(page.locator("#message")).toHaveText("Imported back.json.");
  // One that isn't a station says so, and nothing is added.
  await page.locator("#import-file").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.locator("#message")).toContainText("Couldn't import notes.txt");
  await expect(screen.locator(".saved-game")).toHaveCount(3);

  // Deleting asks, and the next game is chosen; with none left it's back to the title.
  await button(page, "Delete…").click();
  const question = page.getByRole("alertdialog", { name: "Delete Short Haul?" });
  await expect(question.getByRole("button", { name: "Keep it" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(screen.locator(".saved-game")).toHaveCount(3);
  for (const next of [/Short Haul.*Orbit 4/, /First Light/]) {
    await button(page, "Delete…").click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(chosen(page)).toHaveText(next);
    await expect(chosen(page).getByRole("radio")).toBeFocused();
  }
  expect(await others()).toBe(before);
  await button(page, "Delete…").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(title(page)).toBeVisible();
  await expect(title(page).getByRole("navigation").getByRole("button")).toHaveText(["New game", "Settings", "Credits"]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("orbitwright.game")))).toEqual([]);
});

test("a game this version can't read says so, and can still start from an Earlier point", async ({ page }) => {
  await withGames(page, { ...campaign, unreadable: true }, { station: hard, unreadable: true });
  const screen = await openLoadGame(page);
  await expect(chosen(page)).toContainText("Can't be read");
  await expect(startFrom(page).getByRole("radio", { name: "Latest" })).toBeDisabled();
  await expect(startFrom(page).getByRole("radio", { name: "Back to orbit 4" })).toBeChecked();
  await expect(button(page, "Rename…")).toBeDisabled();

  await screen.getByRole("radio", { name: /^Open Meadow/ }).check();
  await expect(screen).toContainText("It's kept in case a later version can.");
  await expect(button(page, "Load")).toBeDisabled();
  await screen.getByRole("radio", { name: /^Long Haul/ }).check();
  await button(page, "Load").click();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 4");
});

test("the keyboard alone chooses a game and loads it, and the game being played is saved before it's left", async ({ page }) => {
  await withGames(page, campaign, sandbox, hard);
  for (const key of ["ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  await expect(chosen(page).getByRole("radio")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(chosen(page)).toContainText("First Light");
  await page.keyboard.press("Enter");
  await expect(loadGameScreen(page)).toBeHidden();
  await expect(page.locator("#mission")).toContainText("First Light");
  const last = () => page.evaluate(() => (JSON.parse(localStorage.getItem("orbitwright.games")!) as { mission: { name: string } }[])[0]!.mission.name);
  await expect.poll(last).toBe("First Light");

  // Two clicks on a game load it too.
  const screen = await openLoadGame(page);
  await screen.locator(".saved-game").filter({ hasText: "Long Haul" }).dblclick();
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 4");
  await playSaved(page, "Open Meadow");
  await expect(page.locator("#mission")).toContainText("Open Meadow");
});

for (const [width, height] of [[1280, 800], [1024, 600]] as const) {
  test(`at ${width}×${height} everything about a game is in view, however many there are`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const many = Array.from({ length: 9 }, (_, i) => named(createCampaign(i, i % 2 ? "hard" : "standard"), `Northern Lights Expedition No. ${i}`));
    await withGames(page, { ...campaign, station: named(at(4), "The Very Long Way Round the World") }, ...many);
    const screen = await openLoadGame(page);
    const inView = async (what: ReturnType<typeof button>) => {
      const box = (await what.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    };
    for (const name of ["Rename…", "Export", "Delete…", "Back", "Import a file…", "Load"]) await inView(button(page, name));
    await inView(startFrom(page));
    // Going to the last scrolls it into view, and the title and buttons stay.
    await chosen(page).getByRole("radio").press("ArrowUp");
    await inView(chosen(page));
    await expect(chosen(page)).toContainText("Expedition No. 8");
    await inView(screen.getByRole("heading", { level: 1 }));
    expect(await page.evaluate(() => document.querySelector("#screens .screen:not([hidden])")!.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
