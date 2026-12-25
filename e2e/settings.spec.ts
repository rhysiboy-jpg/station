// The Settings and Credits screens (#359), from the title and over the game.
import { carryOn, chooseSettings, creditsScreen, expect, newGame, openSettings, pauseScreen, pressed, setting, settingsScreen, test, title } from "./helpers";

test.use({ start: "title", look: "illustrated" });

const chosen = { Look: "Schematic", "Earth detail": "Low", "Always show names": "On", Hints: "Off", "Pause for decisions": "Off" };

test("every setting applies at once, and is kept for every game", async ({ page }) => {
  const screen = await openSettings(page);
  // What they are until chosen, in their groups.
  for (const [name, usual] of Object.entries({ Look: "Illustrated", "Earth detail": "High", "Always show names": "Off", Hints: "On", "Pause for decisions": "On" })) {
    await expect(setting(page, name, usual)).toBeChecked();
  }
  await expect(screen.getByRole("group", { name: "Display", exact: true }).getByRole("radiogroup")).toHaveCount(3);
  await expect(screen.getByRole("group", { name: "Play", exact: true }).getByRole("radiogroup")).toHaveCount(2);
  await expect(screen.getByRole("radiogroup", { name: "Look" })).toHaveAccessibleDescription(/^Illustrated: Earth behind the station/);
  await page.keyboard.press("Escape");
  await expect(title(page).getByRole("button", { name: "Settings" })).toBeFocused();

  await chooseSettings(page, chosen);
  await newGame(page, "Sandbox");
  await expect(page.locator("#view")).toHaveAttribute("data-look", "schematic");

  // Over the game, after a reload and in another game: as they were left, and back again.
  await carryOn(page);
  await newGame(page, "Sandbox");
  await page.locator('[data-speed="3"]').click();
  await openSettings(page);
  for (const [name, choice] of Object.entries(chosen)) await expect(setting(page, name, choice), name).toBeChecked();
  await setting(page, "Look", "Illustrated").check();
  await expect(page.locator("#view")).toHaveAttribute("data-look", "illustrated");
  await expect(page.locator("#view")).toHaveAttribute("data-names", "1");
  // Time waits meanwhile, and goes on at the speed it had.
  await pressed(page, 0);
  await page.keyboard.press("Escape");
  await expect(settingsScreen(page)).toBeHidden();
  await expect(pauseScreen(page).getByRole("button", { name: "Settings" })).toBeFocused();
  await page.keyboard.press("Escape");
  await pressed(page, 3);
});

test("the keyboard alone changes a setting", async ({ page }) => {
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(setting(page, "Look", "Illustrated")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(setting(page, "Look", "Schematic")).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(setting(page, "Earth detail", "High")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(setting(page, "Earth detail", "Low")).toBeChecked();
  expect(await page.evaluate(() => [localStorage.getItem("orbitwright.look"), localStorage.getItem("orbitwright.earthDetail")])).toEqual(["schematic", "low"]);
});

test("the credits name every maker, with the licence", async ({ page }) => {
  await title(page).getByRole("button", { name: "Credits" }).click();
  const credits = creditsScreen(page);
  for (const maker of ["NASA", "Solar System Scope", "Yale Bright Star Catalogue", "The Chakra Petch Project Authors", "PixiJS and Three.js"]) await expect(credits).toContainText(maker);
  await expect(credits.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
  // The typeface's licence ships with the game.
  const licence = await credits.getByRole("link", { name: "SIL Open Font License" }).evaluate((a: HTMLAnchorElement) => a.href);
  expect(await (await page.request.get(licence)).text()).toContain("SIL OPEN FONT LICENSE Version 1.1");
  await expect(credits.getByRole("button", { name: "Back" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(page).getByRole("button", { name: "Credits" })).toBeFocused();
});

for (const [width, height] of [[1280, 800], [1024, 600]] as const) {
  test(`both screens fit at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const cutOff = () => page.locator("[data-screen]:not([hidden]) .screen-body").evaluate((body) => body.scrollHeight > body.clientHeight + 1);
    await openSettings(page);
    expect(await cutOff()).toBe(false);
    await page.keyboard.press("Escape");
    await title(page).getByRole("button", { name: "Credits" }).click();
    expect(await cutOff()).toBe(false);
  });
}
