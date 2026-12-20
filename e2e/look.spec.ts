// The Look (#267, #268): Earth behind the station and modules drawn as hardware
// in the Illustrated look, the grid only while building, an overlay crossfading
// to the schematic, and the Look and Show labels settings.
import type { Page } from "@playwright/test";
import { createStation, saveStation } from "../src/sim";
import { hardware, palette } from "../src/view/palette";
import { expect, menu, test } from "./helpers";
import { hex, near, pixelAt, screenPoint, type Rgb } from "./pixels";

test.use({ look: "illustrated" });

const view = (page: Page) => page.locator("#view");

/** Opens a sandbox station at this tick, paused. */
async function at(page: Page, tick: number): Promise<void> {
  await page.locator('[data-speed="0"]').click();
  const file = saveStation({ ...createStation(), tick });
  await page.locator("#import-file").setInputFiles({ name: "station.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");
  await page.mouse.move(5, 450); // keep the pointer off the station
  // Earth's pictures load once, then it's drawn behind the station.
  if ((await view(page).getAttribute("data-look")) === "illustrated") await expect(view(page)).toHaveAttribute("data-earth", "ready", { timeout: 15_000 });
}

/** An empty spot well away from the station, and the core node's hull, clear of its label and details. */
const empty = (page: Page) => pixelAt(page, 3, -4);
const station = (page: Page) => pixelAt(page, 0, 0, -10, 12);
const brightness = (rgb: Rgb) => rgb[0] + rgb[1] + rgb[2];

test("Earth is drawn behind the station, darker in Eclipse, and Schematic is the plain grid", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-look", "illustrated");
  const day = await empty(page);
  const core = await station(page);
  expect(near(day, palette.background, 3), `behind the station ${hex(day)}`).toBe(false);

  // In Eclipse the backdrop darkens; the station is drawn the same over it.
  await at(page, 1000);
  const night = await empty(page);
  expect(brightness(night), `day ${hex(day)}, Eclipse ${hex(night)}`).toBeLessThan(brightness(day));
  expect(await station(page)).toEqual(core);

  // The station is hardware: the core node's hull is thermal blanket.
  expect(near(core, hardware.blanket, 30), `core node hull ${hex(core)}`).toBe(true);

  // Schematic: the plain background, and the station as a blueprint.
  await (await menu(page)).locator("#look").selectOption("schematic");
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const plain = await empty(page);
  expect(near(plain, palette.background, 3), `schematic ${hex(plain)}`).toBe(true);
  const blueprint = await station(page);
  expect(near(blueprint, palette.moduleFill, 30), `schematic core node ${hex(blueprint)}`).toBe(true);
});

test("an overlay crossfades to the schematic, at once when motion is reduced (#268)", async ({ page }) => {
  await at(page, 100);
  expect(near(await station(page), hardware.blanket, 30)).toBe(true);
  // The heat overlay: the station turns schematic over about 150 ms.
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "150");
  await expect.poll(async () => near(await station(page), hardware.blanket, 30)).toBe(false);
  // And back.
  await page.keyboard.press("h");
  await expect.poll(async () => near(await station(page), hardware.blanket, 30)).toBe(true);

  // Asking for reduced motion makes the change instant.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-crossfade", "0");
  expect(near(await station(page), hardware.blanket, 30)).toBe(false);
});

test("a part's preview is a schematic outline, with the grid showing (#268)", async ({ page }) => {
  await at(page, 100);
  const before = await pixelAt(page, 0, 3, -10, 0);
  await page.getByRole("button", { name: /^Habitat/ }).click();
  const spot = await screenPoint(page, 0, 3);
  await page.mouse.move(spot.x, spot.y);
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  // The preview is drawn there as a placement outline, not as hardware.
  await expect.poll(async () => hex(await pixelAt(page, 0, 3, -10, 0))).not.toBe(hex(before));
  const preview = await pixelAt(page, 0, 3, -10, 0);
  expect(near(preview, hardware.blanket, 60), `preview ${hex(preview)}`).toBe(false);
  expect(near(preview, hardware.blanketShade, 60), `preview ${hex(preview)}`).toBe(false);
});

test("the grid shows only while building, and always under an overlay", async ({ page }) => {
  await at(page, 100);
  await expect(view(page)).toHaveAttribute("data-grid", "false");
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  await page.keyboard.press("Escape");
  await expect(view(page)).toHaveAttribute("data-grid", "false");

  // An overlay shows the schematic, grid and all.
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  await expect(view(page)).toHaveAttribute("data-grid", "true");
  await page.keyboard.press("h");
  await expect(view(page)).toHaveAttribute("data-look", "illustrated");
});

test("Look and Show labels are kept in this browser across a reload", async ({ page }) => {
  const settings = await menu(page);
  await settings.locator("#look").selectOption("schematic");
  await settings.getByLabel("Show labels").uncheck();
  await page.reload();
  await expect(page.locator("#view canvas")).toBeVisible();
  await expect(view(page)).toHaveAttribute("data-look", "schematic");
  const again = await menu(page);
  await expect(again.locator("#look")).toHaveValue("schematic");
  await expect(again.getByLabel("Show labels")).not.toBeChecked();
});
