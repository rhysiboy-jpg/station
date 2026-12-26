// Sound (#374 to #376): the settings, M and the speaker, what building and trouble sound like, and playing on without it.
// `data-heard` on the page is the last sound the browser was given to play. How it sounds is for ears.
import { advance, CHAPTERS, createCampaign, TICKS_PER_ORBIT, withFire } from "../src/sim";
import { stepChapters } from "../src/sim/chapters";
import { clickCell, expect, load, newGame, openSettings, setting, test } from "./helpers";

const heard = (page: Parameters<typeof load>[0]) => page.locator("body");

test("buttons click, a part placed is a clunk, one that can't go there a dull tap, and pointing is silent (#374)", async ({ page }) => {
  await newGame(page, "Sandbox");
  const body = heard(page);
  await page.locator('[data-speed="0"]').click();
  await expect(body).toHaveAttribute("data-heard", "click");
  await page.getByRole("button", { name: /^Habitat/ }).click();
  await body.evaluate((el) => delete el.dataset.heard);
  await clickCell(page, 0, 2);
  await expect(body).toHaveAttribute("data-heard", "clunk");
  await clickCell(page, 0, 2);
  await expect(body).toHaveAttribute("data-heard", "refused");
  await body.evaluate((el) => delete el.dataset.heard);
  for (const x of [200, 400, 600, 800]) await page.mouse.move(x, 300);
  await page.waitForTimeout(200);
  await expect(body).not.toHaveAttribute("data-heard", /./);
});

test("M mutes, except while typing; a crossed-out speaker shows it and brings sound back, and it's kept (#374)", async ({ page }) => {
  await newGame(page, "Sandbox");
  const speaker = page.getByRole("button", { name: "Sound is off: turn it on" });
  await expect(speaker).toBeHidden();
  await page.keyboard.press("m");
  await expect(speaker).toBeVisible();
  await expect(page.locator("#message")).toContainText("Sound off");
  // Nothing is given to play while muted.
  await page.locator("body").evaluate((el) => delete el.dataset.heard);
  await page.locator('[data-speed="3"]').click();
  await page.waitForTimeout(200);
  await expect(heard(page)).not.toHaveAttribute("data-heard", /./);
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("orbitwright.mute"))).toBe("on");
  await page.getByRole("button", { name: /Continue/ }).first().click();
  await expect(speaker).toBeVisible();
  await speaker.focus();
  await page.keyboard.press("Enter");
  await expect(speaker).toBeHidden();
  // In a box for words, m is a letter.
  await page.evaluate(() => {
    const box = document.createElement("input");
    box.id = "words";
    document.body.append(box);
    box.focus();
  });
  await page.keyboard.press("m");
  await expect(page.locator("#words")).toHaveValue("m");
  await expect(speaker).toBeHidden();
});

test("the Sound settings start at 80, 60, 60 and 80%, silent in the background, and are kept (#374)", async ({ page }) => {
  await page.goto("./");
  await openSettings(page);
  const volume = (name: string) => page.getByRole("slider", { name, exact: true });
  for (const [name, usual] of [["Everything", 80], ["Music", 60], ["Station", 60], ["Alarms and buttons", 80]] as const) {
    await expect(volume(name), name).toHaveValue(String(usual));
    await expect(volume(name), name).toHaveAttribute("aria-valuetext", `${usual}%`);
  }
  await expect(setting(page, "Silent in the background", "On")).toBeChecked();
  await expect(setting(page, "Mute", "Off")).toBeChecked();
  // By keyboard, a step at a time.
  await volume("Alarms and buttons").focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowLeft");
  await expect(volume("Alarms and buttons")).toHaveAttribute("aria-valuetext", "Off");
  await page.keyboard.press("ArrowRight");
  await setting(page, "Mute", "On").check();
  await page.reload();
  await openSettings(page);
  await expect(volume("Alarms and buttons")).toHaveValue("10");
  await expect(setting(page, "Mute", "On")).toBeChecked();
  // M works here too, and the choice follows it.
  await page.keyboard.press("m");
  await expect(setting(page, "Mute", "Off")).toBeChecked();
});

for (const [what, block] of [
  ["blocks sound", () => ((window as { AudioContext?: unknown }).AudioContext = class { constructor() { throw new Error("blocked"); } })],
  ["has no sound", () => delete (window as { AudioContext?: unknown }).AudioContext],
] as const) {
  test(`the game plays on when the browser ${what} (#374)`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(block);
    await newGame(page, "Sandbox");
    await page.locator('[data-speed="10"]').click();
    const tick = () => page.locator("#view").evaluate((el) => Number(el.dataset.tick ?? 0));
    const before = await tick();
    await expect.poll(tick).toBeGreaterThan(before);
    await page.keyboard.press("m");
    expect(errors).toEqual([]);
  });
}

test("trouble is heard as it's shown: a fire breaking out is danger (#375)", async ({ page }) => {
  const c = createCampaign(1).campaign!;
  const opened = advance(stepChapters({ ...createCampaign(1), campaign: { ...c, chapter: 3, milestonesMet: CHAPTERS[2]!.milestones.map((_, i) => i) } }), 300);
  // A large fire in the habitat, about to spread through its open hatches.
  const lit = withFire(opened, 3);
  await load(page, { ...lit, fires: lit.fires.map((f) => ({ ...f, size: "large" as const, since: lit.tick - 0.23 * TICKS_PER_ORBIT })) }, "fire.json");
  await page.locator('[data-speed="3"]').click();
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await expect(heard(page)).toHaveAttribute("data-heard", "danger");
});

/** A computer that takes 2.5 seconds over each sound it makes. */
const slowly = () => {
  const post = Worker.prototype.postMessage as (...args: unknown[]) => void;
  Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
    if (Array.isArray(args[0]) && typeof args[0][0] === "string") setTimeout(() => post.apply(this, args), 2500);
    else post.apply(this, args);
  };
};

for (const slow of [false, true]) {
  test(`a spacecraft docking is felt through the hull${slow ? ", the first time too on a slow computer" : ""} (#375)`, async ({ page }) => {
    if (slow) {
      await page.addInitScript(slowly);
      await page.reload();
    }
    const base = createCampaign(1);
    const modules = base.modules.map((m) => (m.type === "crew-vehicle" ? { ...m, attachment: { stage: "docking" as const, until: base.tick + 60 } } : m));
    await load(page, { ...base, modules }, "docking.json");
    await page.locator('[data-speed="1"]').click();
    await expect(heard(page)).toHaveAttribute("data-heard", "dock", { timeout: 20_000 });
  });
}

test.describe("music (#378)", () => {
  test.use({ start: "title" });
  const playing = (page: Parameters<typeof load>[0], piece: RegExp) => expect(page.locator("body")).toHaveAttribute("data-music", piece, { timeout: 40_000 });
  const inPlay = /^(grassland|desert|oasis|volcanic-ascent)$/;

  test("plays at the title once the player has clicked, then another in play, and is fetched only then", async ({ page }) => {
    const fetched: string[] = [];
    page.on("request", (r) => /\.(ogg|mp3)/.test(r.url()) && fetched.push(r.url()));
    await page.waitForTimeout(1500);
    expect(fetched).toEqual([]);
    await page.mouse.click(5, 5);
    await playing(page, /^royal-palace$/);
    expect(fetched).toHaveLength(1);
    await newGame(page, "Sandbox");
    await playing(page, inPlay);
    expect(fetched).toHaveLength(2);
  });

  test("a fire brings the tense piece", async ({ page }) => {
    await load(page, withFire(createCampaign(1), 3), "fire.json");
    await playing(page, /^insistent$/);
  });

  test("a browser that can't play the first copy of a piece gets the second", async ({ page }) => {
    await page.route(/\.ogg/, (route) => route.fulfill({ body: "not music" }));
    await page.mouse.click(5, 5);
    await playing(page, /^royal-palace$/);
  });

  test("music that can't be fetched does no harm", async ({ page }) => {
    let refused = 0;
    await page.route(/\.(ogg|mp3)/, (route) => {
      refused++;
      return route.abort();
    });
    await page.mouse.click(5, 5);
    await expect.poll(() => refused, { timeout: 20_000 }).toBe(2);
    await newGame(page, "Sandbox");
    await page.getByRole("button", { name: /^Habitat/ }).click();
    await clickCell(page, 0, 2);
    await expect(heard(page)).toHaveAttribute("data-heard", "clunk");
    await expect(heard(page)).not.toHaveAttribute("data-music", /./);
  });
});
