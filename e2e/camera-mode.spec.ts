// Camera mode (#342): the station in 3D, over the paused game.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { carryOn, expect, load, openPause, pauseScreen, pressed, resume, test } from "./helpers";
import { sleepStudyRunning } from "./scenarios";

const camera = (page: Page) => page.getByRole("dialog", { name: "Camera mode" });
const choose = async (page: Page): Promise<void> => (await openPause(page)).getByRole("button", { name: "Camera mode" }).click();
async function open(page: Page): Promise<void> {
  await choose(page);
  await expect(camera(page)).toBeVisible();
  await expect(page.locator("#camera-mode")).toHaveAttribute("data-earth", "ready", { timeout: 30_000 });
}
/** The picture as it is now, clear of the panel, as a short code that changes with any of it. */
async function shot(page: Page): Promise<string> {
  // Two frames, so that the last move has been drawn.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  return createHash("sha1").update(await page.screenshot({ clip: { x: 0, y: 100, width: 1100, height: 700 } })).digest("hex");
}
/** Does something, and says whether the picture is different after it. */
async function changes(page: Page, act: () => Promise<unknown>): Promise<boolean> {
  const before = await shot(page);
  await act();
  return (await shot(page)) !== before;
}
/** The game as it is now, saved the way leaving the page saves it: by itself it can be 5 seconds old. */
const saved = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const [game] = JSON.parse(localStorage.getItem("orbitwright.games") ?? "[]") as { id: string }[];
    return localStorage.getItem(`orbitwright.game.${game?.id}`);
  });

test("it opens from the Pause screen, moves by mouse, keyboard and buttons, and leaves the game as it was", async ({ page }) => {
  await page.locator('[data-speed="0"]').click();
  await pressed(page, 0);
  // The last step worked out before the pause has arrived.
  await page.waitForTimeout(300);
  const zoom = () => page.evaluate(() => localStorage.getItem("orbitwright.zoom"));
  const [save, zoomed] = [await saved(page), await zoom()];
  await open(page);
  const first = await shot(page);

  await page.mouse.move(500, 450);
  expect(await changes(page, async () => {
    await page.mouse.down();
    await page.mouse.move(620, 420, { steps: 4 });
    await page.mouse.up();
  })).toBe(true);
  expect(await changes(page, async () => {
    await page.mouse.down({ button: "right" });
    await page.mouse.move(560, 460, { steps: 4 });
    await page.mouse.up({ button: "right" });
  })).toBe(true);
  expect(await changes(page, () => page.mouse.wheel(0, -300))).toBe(true);
  for (const key of ["ArrowLeft", "ArrowUp", "d", "w", "-", "e"]) expect(await changes(page, () => page.keyboard.press(key)), key).toBe(true);
  for (const name of ["Look from further left", "Move up", "Zoom in", "Tilt left"]) expect(await changes(page, () => camera(page).getByRole("button", { name }).click()), name).toBe(true);
  // Reset goes back to the first picture.
  await camera(page).getByRole("button", { name: /^Reset view/ }).click();
  expect(await shot(page)).toBe(first);

  // The game's own keys and buttons rest while it's open.
  await page.keyboard.press("p");
  await page.keyboard.press("Escape");
  await expect(camera(page)).toBeHidden();
  // Back where it was opened from, at the same choice.
  await expect(pauseScreen(page).getByRole("button", { name: "Camera mode" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(pauseScreen(page)).toBeHidden();
  await expect(page.locator('#overlays [aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator("#camera-mode canvas")).toHaveCount(0);
  await pressed(page, 0);
  expect(await zoom()).toBe(zoomed);
  expect(await saved(page)).toBe(save);
});

test("the game pauses while it's open, and the earlier speed comes back", async ({ page }) => {
  await page.locator('[data-speed="3"]').click();
  await open(page);
  await pressed(page, 0);
  const tick = () => page.locator("#view").getAttribute("data-tick");
  const at = await tick();
  await page.waitForTimeout(500);
  expect(await tick()).toBe(at);
  await camera(page).getByRole("button", { name: /^Exit/ }).click();
  await pressed(page, 0);
  await resume(page);
  await pressed(page, 3);
  await expect.poll(tick).not.toBe(at);
});

test("the 3D code downloads only when it first opens", async ({ page }) => {
  const scripts = await page.evaluate(async () => {
    const urls = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.endsWith(".js"));
    return Promise.all(urls.map(async (u) => [u, (await (await fetch(u)).text()).includes("THREE.WebGLRenderer")] as const));
  });
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter(([, three]) => three)).toEqual([]);
  const asked = page.waitForRequest(/cameraView.*\.js/);
  await open(page);
  await asked;
});

test("Earth can be sent to a place, dragged, and brought back", async ({ page }) => {
  await open(page);
  const first = await shot(page);
  const place = camera(page).getByLabel("Place");
  await expect(place).toHaveValue("here");
  expect(await changes(page, () => place.selectOption("Italy"))).toBe(true);
  await camera(page).getByLabel("Dragging").selectOption("Turns Earth");
  expect(await changes(page, async () => {
    await page.mouse.move(300, 600);
    await page.mouse.down();
    await page.mouse.move(420, 640, { steps: 4 });
    await page.mouse.up();
  })).toBe(true);
  // Turned by hand, it's no longer the place named.
  await expect(place).toHaveValue("");
  await place.selectOption("Where your station is");
  expect(await shot(page)).toBe(first);
});

test("the sun can be set, by a mood or by hand, and put back", async ({ page }) => {
  await open(page);
  const first = await shot(page);
  const height = camera(page).getByLabel("Height");
  const real = await height.inputValue();
  for (const mood of ["Midday", "Sunrise", "Night"]) expect(await changes(page, () => camera(page).getByRole("button", { name: mood }).click()), mood).toBe(true);
  expect(Number(await height.inputValue())).toBeLessThan(-30);
  expect(await changes(page, () => height.fill("30"))).toBe(true);
  expect(await changes(page, () => camera(page).getByLabel("Direction").fill("200"))).toBe(true);
  await camera(page).getByRole("button", { name: "Now", exact: true }).click();
  await expect(height).toHaveValue(real);
  expect(await shot(page)).toBe(first);
});

test("the stars can be made vivid, tuned, and made real again", async ({ page }) => {
  await open(page);
  const first = await shot(page);
  const real = await camera(page).getByLabel("Brightness").inputValue();
  expect(await changes(page, () => camera(page).getByRole("button", { name: "Vivid" }).click())).toBe(true);
  for (const [name, value] of [["Brightness", "60"], ["Nebula", "40"], ["Colour", "10"]] as const) {
    expect(await changes(page, () => camera(page).getByLabel(name).fill(value)), name).toBe(true);
  }
  await camera(page).getByRole("button", { name: "Real" }).click();
  await expect(camera(page).getByLabel("Brightness")).toHaveValue(real);
  expect(await shot(page)).toBe(first);
});

test("astronauts are placed, moved, turned and removed by mouse, touch and keyboard, and never reach the save", async ({ page }) => {
  await page.locator('[data-speed="0"]').click();
  await pressed(page, 0);
  await page.waitForTimeout(300);
  const save = await saved(page);
  await open(page);
  const empty = await shot(page);
  const button = (name: string) => camera(page).getByRole("button", { name, exact: true });
  await button("Add").click();
  // The first is in the middle of the picture, and the pointer has hold of them there.
  const { width, height } = page.viewportSize()!;
  const placed = await shot(page);
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  await page.mouse.move(width / 2 - 200, height / 2 - 150, { steps: 4 });
  await page.mouse.up();
  const dragged = await shot(page);
  expect(dragged).not.toBe(placed);
  // It was the astronaut that moved, not the camera: without them the picture is as it was.
  await button("Remove").click();
  expect(await shot(page)).toBe(empty);

  // By keyboard alone.
  await page.keyboard.press("n");
  for (const name of ["Move the astronaut up", "Turn the astronaut left", "Lean the astronaut back", "Tip the astronaut right", "Bring the astronaut nearer"]) {
    await button(name).focus();
    expect(await changes(page, () => page.keyboard.press("Enter")), name).toBe(true);
  }
  expect(await changes(page, () => camera(page).getByLabel("Pose").selectOption("Waving"))).toBe(true);
  expect(await changes(page, () => camera(page).getByLabel("Red stripes").click())).toBe(true);
  // A tick box keeps its own keys, so the picture has to have them first.
  await button("Move the astronaut up").focus();
  await page.keyboard.press("Delete");
  await expect(button("Remove")).toBeDisabled();
  expect(await shot(page)).toBe(empty);

  // By touch.
  await button("Add").click();
  const touch = (type: string, x: number, y: number) =>
    page.locator("#camera-mode canvas").dispatchEvent(type, { pointerId: 7, pointerType: "touch", button: 0, clientX: x, clientY: y, bubbles: true });
  await page.evaluate(() => (Element.prototype.setPointerCapture = () => {}));
  expect(await changes(page, async () => {
    await touch("pointerdown", width / 2 + 10, height / 2);
    await touch("pointermove", width / 2 - 100, height / 2 - 100);
    await touch("pointerup", width / 2 - 100, height / 2 - 100);
  })).toBe(true);
  await expect(camera(page).getByLabel("Who")).toHaveValue("1");

  for (let i = 0; i < 5; i++) await button("Add").click();
  await expect(button("Add")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(camera(page)).toBeHidden();
  expect(await saved(page)).toBe(save);
});

test("the panel hides for the whole picture, and a click, a tap or a key brings it back", async ({ page }) => {
  await open(page);
  const panel = page.locator("#camera-panel");
  const hide = () => page.keyboard.press("h");
  await camera(page).getByRole("button", { name: /^Hide panel/ }).click();
  await expect(panel).toBeHidden();
  // Looking round doesn't bring it back, nor does a key held for the computer's own screenshots.
  await page.mouse.move(400, 400);
  await page.mouse.down();
  await page.mouse.move(500, 420, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.press("Shift");
  await expect(panel).toBeHidden();
  await page.mouse.click(400, 400);
  await expect(panel).toBeVisible();
  // Escape too, without leaving.
  for (const key of ["Escape", "a"]) {
    await hide();
    await expect(panel).toBeHidden();
    await page.keyboard.press(key);
    await expect(panel).toBeVisible();
  }
  await hide();
  await page.evaluate(() => (Element.prototype.setPointerCapture = () => {}));
  for (const type of ["pointerdown", "pointerup"]) await page.locator("#camera-mode canvas").dispatchEvent(type, { pointerId: 7, pointerType: "touch", button: 0, clientX: 400, clientY: 400, bubbles: true });
  await expect(panel).toBeVisible();
});

test.describe("on a sharp screen", () => {
  test.use({ deviceScaleFactor: 3 });
  test("the saved picture is what's on screen, without the panel, at full sharpness, named after the mission", async ({ page }) => {
    await open(page);
    const box = camera(page).getByLabel("Outlines");
    expect(await changes(page, () => box.uncheck())).toBe(true);
    // Chosen, so marked on screen, but not in the picture.
    await page.keyboard.press("n");
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const [file] = await Promise.all([page.waitForEvent("download"), camera(page).getByRole("button", { name: "Save picture" }).click()]);
    expect(file.suggestedFilename()).toMatch(/^[\p{L}\p{N}-]+-orbit-\d+\.png$/u);
    const png = readFileSync(await file.path());
    const { width, height } = page.viewportSize()!;
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width * 3, height * 3]);
    // The same as the screen with the panel hidden, give or take how each is made small enough to compare.
    await page.keyboard.press("h");
    await expect(page.locator("#camera-loading")).toBeHidden();
    const screen = await page.screenshot();
    const apart = await page.evaluate(async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const g = Object.assign(document.createElement("canvas"), { width: 128, height: 80 }).getContext("2d")!;
          g.imageSmoothingQuality = "high";
          g.drawImage(image, 0, 0, 128, 80);
          return g.getImageData(0, 0, 128, 80).data;
        }),
      );
      return Math.max(...a!.map((n, i) => Math.abs(n - b![i]!)));
    }, [png.toString("base64"), screen.toString("base64")]);
    expect(apart).toBeLessThan(40);
  });
});

test.describe("with Earth already behind the station", () => {
  test.use({ look: "illustrated" });
  test("it uses the pictures the game has, at the Earth detail chosen", async ({ page }) => {
    // Asked of the whole browser: the game's come through a worker.
    const asked = new Set<string>();
    page.context().on("request", (r) => /\.(jpg|png)$/.test(new URL(r.url()).pathname) && asked.add(new URL(r.url()).pathname));
    await carryOn(page);
    const pictures = () => [...asked].sort();
    await expect.poll(() => pictures().length).toBeGreaterThanOrEqual(4);
    const before = pictures();
    await open(page);
    expect(pictures()).toEqual(before);
  });
});

test("if its files can't be downloaded, the player is told and the game carries on", async ({ page }) => {
  await page.route(/cameraView.*\.js/, (route) => route.abort());
  await page.locator('[data-speed="3"]').click();
  await choose(page);
  await expect(page.locator("#message")).toContainText("Camera mode couldn't be downloaded. Check your connection, then reload the page.");
  await expect(camera(page)).toBeHidden();
  await resume(page);
  await pressed(page, 3);
  // Back online, it opens once the page has reloaded: until then some browsers don't ask for it again.
  await page.unroute(/cameraView.*\.js/);
  await carryOn(page);
  await open(page);
});

test("if this device can't draw in 3D, the player is told and the game carries on", async ({ page }) => {
  await page.locator('[data-speed="3"]').click();
  // The game has its own drawing already: only what's asked for from now on fails.
  await page.evaluate(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await choose(page);
  await expect(page.locator("#message")).toContainText("Camera mode couldn't start on this device");
  await expect(camera(page)).toBeHidden();
  await expect(page.locator("#camera-mode canvas")).toHaveCount(0);
  await resume(page);
  await pressed(page, 3);
});

test("if the graphics card gives up while it's open, it closes, says so and can be opened again", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("#camera-mode canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.locator("#message")).toContainText("Camera mode had to close");
  await expect(camera(page)).toBeHidden();
  await open(page);
});

test("opening and closing it ten times doesn't keep using more memory (#349)", async ({ page }) => {
  test.setTimeout(150_000);
  const cdp = await page.context().newCDPSession(page);
  /** What the page holds once everything it has let go of is gone, in MB. */
  const held = async (): Promise<number> => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize, backingStorageSize } = (await cdp.send("Runtime.getHeapUsage")) as { usedSize: number; backingStorageSize: number };
    return (usedSize + backingStorageSize) / 2 ** 20;
  };
  const once = async (): Promise<void> => {
    await open(page);
    // Someone outside, picked, who has a line of another colour round them.
    await camera(page).getByRole("button", { name: "Add" }).click();
    await page.keyboard.press("Escape");
    await expect(camera(page)).toBeHidden();
  };
  // What it downloads and works out stays, so the first openings don't count.
  for (let i = 0; i < 2; i++) await once();
  const before = await held();
  for (let i = 0; i < 10; i++) await once();
  const after = await held();
  // About 1 MB when measured. One that keeps each closed picture adds over 30.
  expect(after - before, `${before.toFixed(1)} MB after 2 openings, ${after.toFixed(1)} MB after 12`).toBeLessThan(3);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });
  test("one finger looks round, and two move and zoom", async ({ page }) => {
    await open(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...at: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
    expect(await changes(page, async () => {
      await touch("touchStart", [400, 400]);
      await touch("touchMove", [480, 430]);
      await touch("touchEnd");
    })).toBe(true);
    expect(await changes(page, async () => {
      await touch("touchStart", [400, 400], [600, 400]);
      await touch("touchMove", [300, 400], [700, 420]);
      await touch("touchEnd");
    })).toBe(true);
  });
});

test.describe("in a campaign", () => {
  test.use({ start: "title" });
  test("it opens, and the campaign goes on where it was", async ({ page }) => {
    await load(page, sleepStudyRunning(10), "study.json");
    await open(page);
    await page.keyboard.press("Escape");
    await resume(page);
    await expect(page.locator("#orbit-label")).toHaveText("Orbit 1");
  });
});
