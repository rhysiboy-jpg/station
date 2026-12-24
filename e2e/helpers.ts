// Shared browser test helpers (#109): the fixture that sets each test up, and
// ways to click, load a game state, and open a campaign window.
import { expect as baseExpect, test as base, type Page } from "@playwright/test";
import { saveStation, type Station } from "../src/sim";
import { screenPoint } from "./pixels";

const expect = baseExpect;

/** How a test starts: in the sandbox (the default), or at the start screen to choose for itself. */
export type Start = "sandbox" | "start screen";

/**
 * Every browser test's setup, chosen by option rather than by its title:
 * `test.use({ start: "start screen" })` for a campaign test, and
 * `test.use({ firstVisit: true })` to keep the tour, and `test.use({ look: "illustrated" })`
 * for the Illustrated look (#267); tests use the Schematic look otherwise, so
 * they see the plain grid. Page errors fail the test.
 */
export const test = base.extend<{ start: Start; firstVisit: boolean; look: "illustrated" | "schematic" }>({
  start: ["sandbox", { option: true }],
  firstVisit: [false, { option: true }],
  look: ["schematic", { option: true }],
  page: async ({ page, start, firstVisit, look }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Start each test from a clean station; the tour is skipped except on a first visit.
    await page.addInitScript(
      ({ tourDone, look }) => {
        if (!sessionStorage.getItem("e2e-started")) {
          localStorage.clear();
          if (tourDone) localStorage.setItem("orbitwright.tour", "done");
          localStorage.setItem("orbitwright.look", look);
          sessionStorage.setItem("e2e-started", "1");
        }
      },
      { tourDone: !firstVisit, look },
    );
    await page.goto("/");
    await expect(page.locator("#view canvas")).toBeVisible();
    // A first visit opens the start screen; most tests play the sandbox.
    const screen = page.getByRole("dialog", { name: "New game" });
    await expect(screen).toBeVisible();
    if (start === "sandbox") await screen.getByRole("button", { name: /^Sandbox/ }).click();
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

/** Clicks the centre of grid cell (x, y), or an offset in pixels from it, at the current camera and zoom. */
export async function clickCell(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const point = await screenPoint(page, x, y, dx, dy);
  await page.mouse.click(point.x, point.y);
}

/** A campaign opens with mission control's briefing over the middle of the screen: read it and begin. */
export async function closeBriefing(page: Page): Promise<void> {
  await page.getByRole("dialog", { name: /^Chapter \d/ }).getByRole("button", { name: "Begin" }).click();
}

/** Opens a campaign window from the bottom bar (if it isn't open already) and returns its contents. */
export async function win(page: Page, id: "chapter" | "contracts" | "launches" | "jobs" | "development" | "cargo" | "money") {
  const button = page.locator(`#toolbar [data-window="${id}"]`);
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  return page.locator(id === "money" ? "#economy" : `#${id}`);
}

/** Opens the station menu (#196), with New game, Export, Import and the settings, and returns it. */
export async function menu(page: Page) {
  const details = page.locator("#station-menu");
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  return details;
}

/** Imports a saved station, as the station menu does, over whatever is being played. */
export async function importSave(page: Page, station: Station | string, name = "station.json"): Promise<void> {
  const save = typeof station === "string" ? station : saveStation(station);
  await page.locator("#import-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(save) });
}

/** Starts a campaign from the start screen, then opens this one over it, paused with its briefing read. */
export async function load(page: Page, station: Station | string, name: string): Promise<void> {
  await page.getByRole("dialog", { name: "New game" }).getByRole("button", { name: /^Campaign/ }).click();
  await closeBriefing(page);
  await page.locator('[data-speed="0"]').click();
  await importSave(page, station, name);
  await closeBriefing(page);
}

export const pressed = (page: Page, speed: number) => expect(page.locator(`[data-speed="${speed}"]`)).toHaveAttribute("aria-pressed", "true");

// Part readout, the Power gauge, and progress fills (#67, #68, #69).

/** Moves the pointer to an offset (in pixels) from the centre of grid cell (x, y) at the starting camera. */
export async function pointAt(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const point = await screenPoint(page, x, y, dx, dy);
  await page.mouse.move(point.x, point.y);
}
