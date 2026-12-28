// A new game in three steps (#358): the kind of game, how hard, and the mission's name and patch.
import { createCampaign, TICKS_PER_ORBIT } from "../src/sim";
import { carryOn, closeBriefing, difficultyScreen, expect, missionScreen, named, newGameScreen, openNewGame, playSaved, test, title, toDifficulty, withGames } from "./helpers";

test.use({ start: "title" });

const savedGames = () => localStorage.getItem("orbitwright.games");

test("starts from the keyboard alone, and creates nothing until Launch", async ({ page }) => {
  const [first, second, third] = [newGameScreen(page), difficultyScreen(page), missionScreen(page)];
  await page.keyboard.press("Enter");
  await expect(first.getByRole("radio", { name: "Campaign" })).toBeFocused();
  await expect(first.getByRole("radio", { name: "Campaign" })).toBeChecked();
  await expect(first).toContainText("Step 1 of 3");
  await page.keyboard.press("Enter");

  // Every step starts on a ready-made choice; the arrow keys change it.
  await expect(second.getByRole("radio", { name: "Standard" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(second.getByRole("radio", { name: "Hard" })).toBeChecked();
  await expect(second.getByRole("radio", { name: "Low Earth orbit" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(second.getByRole("radio", { name: "Low Earth orbit" })).toBeFocused();
  await page.keyboard.press("Enter");

  // A ready-made name gives way to what's typed.
  const name = third.getByRole("textbox", { name: "Mission name" });
  await expect(name).toBeFocused();
  await expect(name).not.toHaveValue("");
  await expect(third.getByText("Campaign · Hard · Low Earth orbit")).toBeVisible();
  await page.keyboard.type("Kettle");
  await expect(name).toHaveValue("Kettle");
  expect(await page.evaluate(savedGames)).toBeNull();
  await page.keyboard.press("Enter");

  await expect(third).toBeHidden();
  await closeBriefing(page);
  await expect(page.locator("#mode-label")).toHaveText("Campaign · low Earth orbit · Hard · one save");
  expect(JSON.parse((await page.evaluate(savedGames)) ?? "[]")).toMatchObject([{ mission: { name: "Kettle" }, difficulty: "hard" }]);
});

test("Back keeps what was chosen, and New game opened afresh starts over", async ({ page }) => {
  const second = await toDifficulty(page, "Campaign");
  await second.getByRole("radio", { name: "Easy" }).check();
  await second.getByRole("button", { name: "Next" }).click();
  await missionScreen(page).getByRole("textbox", { name: "Mission name" }).fill("Kettle");
  await missionScreen(page).getByRole("combobox", { name: "Shape" }).selectOption("Oval");
  await missionScreen(page).getByRole("button", { name: "Back" }).click();
  await expect(second.getByRole("radio", { name: "Easy" })).toBeChecked();
  await expect(second.getByRole("radio", { name: "Easy" })).toBeFocused();
  await page.keyboard.press("Escape");

  // The other kind of game has choices of its own, and they come back with it.
  const first = newGameScreen(page);
  await expect(first.getByRole("radio", { name: "Campaign" })).toBeChecked();
  await first.getByRole("radio", { name: "Sandbox" }).check();
  await first.getByRole("button", { name: "Next" }).click();
  await expect(second.getByRole("radio", { name: "Standard" })).toBeChecked();
  await second.getByRole("button", { name: "Back" }).click();
  await first.getByRole("radio", { name: "Campaign" }).check();
  await first.getByRole("button", { name: "Next" }).click();
  await expect(second.getByRole("radio", { name: "Easy" })).toBeChecked();
  await second.getByRole("button", { name: "Next" }).click();
  await expect(missionScreen(page).getByRole("textbox", { name: "Mission name" })).toHaveValue("Kettle");
  await expect(missionScreen(page).getByRole("combobox", { name: "Shape" })).toHaveValue("oval");

  // Back out to the title and in again.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await expect(title(page)).toBeVisible();
  expect(await page.evaluate(savedGames)).toBeNull();
  await openNewGame(page);
  await first.getByRole("button", { name: "Next" }).click();
  await expect(second.getByRole("radio", { name: "Standard" })).toBeChecked();
  await second.getByRole("button", { name: "Next" }).click();
  await expect(missionScreen(page).getByRole("textbox", { name: "Mission name" })).not.toHaveValue("Kettle");
});

test("the Sandbox offers its own difficulties and no orbit", async ({ page }) => {
  const second = await toDifficulty(page, "Sandbox");
  await expect(second.getByRole("radio")).toHaveCount(2);
  await expect(second.getByRole("radio", { name: "Hard" })).toHaveAccessibleDescription("An offline module cuts the power, heat, air and water running through it. You have less time to fix a failing module.");
  await second.getByRole("radio", { name: "Hard" }).check();
  await second.getByRole("button", { name: "Next" }).click();
  await expect(missionScreen(page).getByText("Sandbox · Hard")).toBeVisible();
  await missionScreen(page).getByRole("button", { name: "Launch" }).click();
  await expect(page.locator("#mode-label")).toHaveText("Sandbox · Hard");
  await carryOn(page);
  await expect(page.locator("#mode-label")).toHaveText("Sandbox · Hard");
});

test("Geostationary says what opens it, and opens with a first complete campaign (#245)", async ({ page }) => {
  const second = await toDifficulty(page, "Campaign");
  const geo = second.getByRole("radio", { name: "Geostationary orbit" });
  await expect(geo).toBeDisabled();
  await expect(second.getByText("Finish a campaign to unlock")).toBeVisible();
  const leo = second.getByRole("radio", { name: "Low Earth orbit" });
  await expect(leo).toHaveAccessibleDescription(/You can launch every 2 orbits\.$/);
  // Seen whichever difficulty is chosen.
  await expect(second.getByText("One save only")).toBeVisible();
  await second.getByRole("radio", { name: "Hard" }).check();
  await expect(leo).toHaveAccessibleDescription(/You can launch every 3 orbits\.$/);

  // A campaign completed: its best is in the store.
  await page.evaluate(() => localStorage.setItem("orbitwright.campaignBests", JSON.stringify({ standard: 244 })));
  await page.keyboard.press("Escape");
  await newGameScreen(page).getByRole("button", { name: "Next" }).click();
  await expect(second.getByText("Finish a campaign to unlock")).toBeHidden();
  await geo.check();
  await second.getByRole("radio", { name: "Easy" }).check();
  await expect(geo).toBeChecked();
  await second.getByRole("button", { name: "Next" }).click();
  await expect(missionScreen(page).getByText("Campaign · Easy · Geostationary orbit")).toBeVisible();
});

for (const [width, height] of [[1280, 800], [1024, 600]] as const) {
  test(`every step fits at ${width}×${height}, with its pictures drawn`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => localStorage.setItem("orbitwright.campaignBests", JSON.stringify({ standard: 244 })));
    /** Whatever would need scrolling to see, or lies outside the window. */
    const cutOff = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-screen]:not([hidden]) *")]
          .filter((el) => {
            const { left, top, right, bottom } = el.getBoundingClientRect();
            const scrolls = getComputedStyle(el).overflowY === "auto" && el.scrollHeight > el.clientHeight + 1;
            const outside = el.matches("button, input, select, h1, h2, canvas") && (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight);
            return scrolls || outside;
          })
          .map((el) => el.id || el.className),
      );
    const first = await openNewGame(page);
    for (const id of ["campaign", "sandbox"]) await expect.poll(() => first.locator(`#picture-${id}`).evaluate((c: HTMLCanvasElement) => c.width === c.clientWidth)).toBe(true);
    expect(await cutOff()).toEqual([]);
    await first.getByRole("button", { name: "Next" }).click();
    await difficultyScreen(page).getByRole("radio", { name: "Hard" }).check();
    expect(await cutOff()).toEqual([]);
    await difficultyScreen(page).getByRole("button", { name: "Next" }).click();
    expect(await cutOff()).toEqual([]);
  });
}

test("a new game from an abandoned station: Back returns to it, Launch leaves it saved", async ({ page }) => {
  await withGames(page, { ...named(createCampaign(5), "First Light"), tick: 3 * TICKS_PER_ORBIT + 300, abandoned: true, abandonedBecause: "co2" });
  await playSaved(page, "First Light");
  await closeBriefing(page);
  const banner = page.getByRole("alertdialog", { name: "Station abandoned" });
  await banner.getByRole("button", { name: "New game…" }).click();
  await expect(newGameScreen(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(newGameScreen(page)).toBeHidden();
  await expect(banner).toBeVisible();

  await banner.getByRole("button", { name: "New game…" }).click();
  await newGameScreen(page).getByRole("radio", { name: "Sandbox" }).check();
  await newGameScreen(page).getByRole("button", { name: "Next" }).click();
  await difficultyScreen(page).getByRole("button", { name: "Next" }).click();
  await missionScreen(page).getByRole("textbox", { name: "Mission name" }).fill("Second Wind");
  await missionScreen(page).getByRole("button", { name: "Launch" }).click();
  await expect(banner).toBeHidden();
  await expect(page.locator("#mission")).toContainText("Second Wind");
  const names = JSON.parse((await page.evaluate(savedGames)) ?? "[]").map((game: { mission: { name: string } }) => game.mission.name);
  expect(names.sort()).toEqual(["First Light", "Second Wind"]);
});
