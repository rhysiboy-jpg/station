// What an option does, said in one place on its screen for whatever is pointed at or has the focus (#398).
import type { Locator } from "@playwright/test";
import { expect, newGame, openNewGame, openPause, openSettings, openThisGame, setting, test, toDifficulty } from "./helpers";

test.use({ start: "title", look: "illustrated" });

const strip = (screen: Locator) => screen.locator("[data-help]");
/** Points at an option: its input lies over it, unless it's locked. */
const pointAt = (option: Locator) => option.hover({ force: true });

test("pointing at a choice says what it does, and moving off goes back to what was chosen last", async ({ page }) => {
  const settings = await openSettings(page);
  await expect(strip(settings)).toHaveText("Look: illustratedShows your station above Earth. The grid appears while you build.");
  await pointAt(setting(page, "Look", "Schematic"));
  await expect(strip(settings)).toContainText("Look: schematicShows your station as a blueprint");
  // A setting's name stands for what's chosen there.
  await pointAt(settings.getByRole("heading", { name: "Hints" }));
  await expect(strip(settings)).toContainText("Hints: onMission control guides you");
  await pointAt(settings.getByRole("heading", { name: "Settings" }));
  await expect(strip(settings)).toContainText("Look: illustrated");
  // Nothing was chosen by pointing.
  await expect(setting(page, "Look", "Illustrated")).toBeChecked();
});

test("the keyboard alone hears about every choice it reaches", async ({ page }) => {
  await page.keyboard.press("Enter");
  const first = page.getByRole("dialog", { name: "New game" });
  await expect(strip(first)).toContainText("CampaignStart with a small station");
  await page.keyboard.press("ArrowRight");
  await expect(strip(first)).toContainText("SandboxEvery part is free");
  await page.keyboard.press("Escape");

  // The pointer's left still over the list, where it opened Settings.
  const settings = await openSettings(page);
  await expect(setting(page, "Look", "Illustrated")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(strip(settings)).toContainText("Look: schematic");
  await setting(page, "Motion", "Same as device").focus();
  await page.keyboard.press("Tab");
  await expect(strip(settings)).toContainText("EverythingVolume of the whole game.");
});

test("a locked orbit says what it's like, and that a campaign unlocks it", async ({ page }) => {
  const second = await toDifficulty(page, "Campaign");
  await pointAt(second.getByText("Geostationary orbit"));
  await expect(strip(second)).toContainText("Geostationary orbitYour station is always in sunlight.");
  await expect(second.getByRole("radio", { name: "Geostationary orbit" })).toHaveAccessibleDescription(/^Finish a campaign to unlock/);
  await second.getByRole("radio", { name: "Hard" }).check();
  await expect(strip(second)).toContainText("You get one save");
});

for (const desktop of [false, true]) test.describe(desktop ? "in the desktop version" : "in a browser", () => {
  test.use({ desktop });
for (const [width, height, size] of [[1280, 800, "larger"], [1024, 600, "normal"]] as const) {
  test(`every option has a description, and nothing moves or is cut off as they change, at ${width}×${height} with ${size} text`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.evaluate((s) => localStorage.setItem("orbitwright.textSize", s), size);
    await page.reload();
    const steady = async (screen: Locator) => {
      await expect(screen).toBeVisible();
      const seen = await screen.evaluate((el) => {
        const help = el.querySelector("[data-help]") as HTMLElement;
        // Where the strip is and whether anything's cut off, with the options that made it so.
        const places: Record<string, string[]> = {};
        const silent: string[] = [];
        for (const option of el.querySelectorAll<HTMLElement>(".choice, .menu-item, .slide input")) {
          if (!option.checkVisibility()) continue;
          option.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
          if (!help.querySelector("p")?.textContent) silent.push(option.textContent ?? "");
          const body = el.querySelector(".screen-body, .picture-choices") ?? el;
          const { top, bottom } = help.getBoundingClientRect();
          const said = help.querySelector("p") as HTMLElement;
          const place = JSON.stringify([top, bottom, help.scrollHeight > help.clientHeight + 1, body.scrollHeight > body.clientHeight + 1]);
          (places[place] ??= []).push(`${help.querySelector("strong")?.textContent}: ${said.offsetWidth} × ${said.offsetHeight}`);
        }
        return { silent, places };
      });
      expect(seen.silent).toEqual([]);
      expect(Object.keys(seen.places), JSON.stringify(seen.places, null, 1)).toEqual([expect.stringMatching(/,false,false\]$/)]);
    };
    await steady(await openNewGame(page));
    await page.keyboard.press("Escape");
    const second = await toDifficulty(page, "Campaign");
    await steady(second);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await steady(await openSettings(page));
    await page.keyboard.press("Escape");
    await newGame(page, "Sandbox");
    await steady(await openPause(page));
    await steady(await openThisGame(page));
  });
}
});
