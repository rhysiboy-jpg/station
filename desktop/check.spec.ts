// Plays the finished desktop version as a player would (#401): `npm run desktop:check`, after `desktop:build`.
// It starts the packaged program itself, so it checks what ships. CI runs it on Windows.
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chownSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { closeBriefing } from "../e2e/helpers";
import { carryOn, chooseSettings, creditsScreen, newGame, openLoadGame, openPause, openSettings, quitToTitle, resume, title } from "../e2e/screens";

const root = join(import.meta.dirname, "..");
const out = join(root, "dist-desktop");
const folder = readdirSync(out).find((name) => name.endsWith(process.platform === "win32" ? "win32-x64" : `${process.platform}-x64`));
if (!folder) throw new Error("There's no desktop version for this computer: run `npm run build`, then `npm run desktop:build`.");
const program = join(out, folder, process.platform === "win32" ? "Earthstar.exe" : "Earthstar");
const PORT = 9377;

// A fresh place for what the game keeps, so the check never touches a player's own saves.
const kept = join(out, "check");
rmSync(kept, { recursive: true, force: true });
mkdirSync(kept);
// Chromium won't run its sandbox as root, which containers are: an ordinary user starts it there.
const asRoot = process.getuid?.() === 0;
if (asRoot) chownSync(kept, 65534, 65534);

// Linux opens a web address with a program of this name: here one that only notes it.
const openedWeb = join(kept, "opened-web.txt");
const programs = join(kept, "programs");
mkdirSync(programs);
writeFileSync(join(programs, "xdg-open"), `#!/bin/sh\necho "$1" >> "${openedWeb}"\n`, { mode: 0o755 });

// Everything the program asks the internet for would come here: nothing, or it isn't playable offline, nor private.
const fetched: string[] = [];
const internet = createServer((request, answer) => {
  fetched.push(request.url ?? "");
  answer.writeHead(502).end();
}).on("connect", (request, socket) => {
  fetched.push(request.url ?? "");
  socket.end("HTTP/1.1 502 Not here\r\n\r\n");
});
test.beforeAll(() => new Promise<void>((up) => void internet.listen(PORT + 9, "127.0.0.1", up)));
test.afterAll(() => void internet.close());

const running = new Set<ChildProcess>();
/** The last of what the program itself wrote, to explain a failure. */
let said = "";
function start(port: number): ChildProcess {
  const child = spawn(program, [`--remote-debugging-port=${port}`, `--user-data-dir=${kept}`, "--enable-unsafe-swiftshader", `--proxy-server=127.0.0.1:${PORT + 9}`], {
    stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, PATH: `${programs}${delimiter}${process.env.PATH}`, ...(asRoot ? { HOME: kept } : {}) },
    ...(asRoot ? { uid: 65534, gid: 65534 } : {}),
  });
  running.add(child);
  child.stderr?.on("data", (text: Buffer) => (said = (said + text.toString()).slice(-4000)));
  child.on("error", (e) => (said += e.message));
  child.on("exit", () => running.delete(child));
  return child;
}

/** Closes the program as a player does: on Windows this is the message the window's X sends. */
function shut(child: ChildProcess): void {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid)]);
  else child.kill("SIGTERM");
}

const ended = (child: ChildProcess, ms: number): Promise<boolean> =>
  new Promise((done) => {
    if (child.exitCode !== null) return done(true);
    const late = setTimeout(() => done(false), ms);
    child.once("exit", () => {
      clearTimeout(late);
      done(true);
    });
  });

/** What went wrong on the page, which the player would never see. */
const faults: string[] = [];
async function play(): Promise<{ child: ChildProcess; browser: Browser; page: Page }> {
  const child = start(PORT);
  let browser: Browser | undefined;
  await expect(async () => {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  }).toPass({ timeout: 30_000 });
  const context = browser!.contexts()[0]!;
  await expect.poll(() => context.pages().length, { timeout: 30_000 }).toBe(1);
  const page = context.pages()[0]!;
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") faults.push(m.text());
  });
  await expect(title(page)).toBeVisible({ timeout: 60_000 });
  return { child, browser: browser!, page };
}

/** Presses something that gives the player a file, and returns where the file went once it's all there. */
async function fileFrom(browser: Browser, press: () => Promise<void>): Promise<string> {
  const into = join(kept, "files");
  rmSync(into, { recursive: true, force: true });
  mkdirSync(into);
  if (asRoot) chownSync(into, 65534, 65534);
  const cdp = await browser.newBrowserCDPSession();
  // A player is asked where to put it: here it goes straight there.
  await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: into, eventsEnabled: true });
  const done = new Promise<void>((finished) => cdp.on("Browser.downloadProgress", ({ state }) => state === "completed" && finished()));
  await press();
  await Promise.race([done, new Promise((_, late) => setTimeout(() => late(new Error("No file came.")), 30_000).unref())]);
  await cdp.detach();
  const [name] = readdirSync(into);
  if (!name) throw new Error("No file came.");
  return join(into, name);
}

/** Every thread the page has running, asked of Chromium: Playwright's own list can miss one that started as it was connecting. */
async function threads(page: Page): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  const found: string[] = [];
  cdp.on("Target.attachedToTarget", ({ targetInfo }) => found.push(targetInfo.url));
  await cdp.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await expect.poll(() => found.length).toBeGreaterThan(0);
  await page.waitForTimeout(250);
  await cdp.detach();
  return found;
}

const tick = async (page: Page): Promise<number> => Number(await page.locator("#view").getAttribute("data-tick"));

test.afterEach(({}, { status }) => {
  for (const child of running) child.kill();
  if (status !== "passed" && said) console.log("The program said:", said);
});

test("the finished desktop version plays", async () => {
  let { child, browser, page } = await play();

  await test.step("opens at the title, from its own files, with no way to reach the computer", async () => {
    expect(page.url()).toBe("app://game/index.html");
    expect(await page.evaluate(() => ["require", "process", "module", "electron"].filter((name) => name in globalThis))).toEqual([]);
  });

  await test.step("the simulation runs on its own thread", async () => {
    await newGame(page, "Campaign", { name: "Desk Check" });
    await closeBriefing(page);
    const from = await tick(page);
    await expect.poll(() => tick(page)).toBeGreaterThan(from);
    expect((await threads(page)).filter((url) => url.includes("sim.worker"))).toHaveLength(1);
    // And the game itself says its clock is there, and not on the page.
    await expect(page.locator("body")).toHaveAttribute("data-clock", "worker");
  });

  await test.step("music plays", async () => {
    await page.mouse.click(700, 450);
    await expect(page.locator("body")).toHaveAttribute("data-music", /./, { timeout: 30_000 });
  });

  await test.step("both looks draw", async () => {
    for (const look of ["Schematic", "Illustrated"]) {
      await chooseSettings(page, { Look: look });
      const shot = await page.locator("#view canvas").screenshot();
      expect(shot.length, look).toBeGreaterThan(20_000);
    }
  });

  await test.step("Camera mode opens and saves a picture", async () => {
    await (await openPause(page)).getByRole("button", { name: "Camera mode" }).click();
    const camera = page.getByRole("dialog", { name: "Camera mode" });
    await expect(camera).toBeVisible();
    const picture = await fileFrom(browser, () => camera.getByRole("button", { name: "Save picture" }).click());
    expect(picture).toMatch(/\.png$/);
    expect(statSync(picture).size).toBeGreaterThan(20_000);
    await camera.getByRole("button", { name: /^Exit/ }).click();
    await resume(page);
  });

  await test.step("a game exports to a file and comes back in", async () => {
    await quitToTitle(page);
    const load = await openLoadGame(page);
    const save = await fileFrom(browser, () => load.getByRole("button", { name: "Export" }).click());
    await page.locator("#import-file").setInputFiles(save);
    await expect(page.locator("#message")).toContainText("Imported");
    await expect(load.locator(".saved-game")).toHaveCount(2);
    await load.getByRole("button", { name: "Back" }).click();
    await expect(title(page)).toBeVisible();
  });

  await test.step("the speed test says what it ran on, and nobody's name (#417)", async () => {
    await page.goto("app://game/index.html?speed-test=0.05");
    await (await openSettings(page)).getByRole("button", { name: "Speed test" }).click();
    const speed = page.getByRole("dialog", { name: "Speed test" });
    await speed.getByRole("button", { name: "Start" }).click();
    await expect(speed.getByRole("button", { name: "Save as a file" })).toBeVisible({ timeout: 90_000 });
    const words = readFileSync(await fileFrom(browser, () => speed.getByRole("button", { name: "Save as a file" }).click()), "utf8");
    for (const line of [/^Earthstar \S+ \([0-9a-f]{7}\), /m, /^Processor: .+ threads/m, /^Memory: \d+ GB/m, /^graphics cards: /m, /^Screen: \d+x\d+ at /m, /^Drawn by: ANGLE/m, /^Large station, 10×: \d+ frames a second/m]) expect(words).toMatch(line);
    expect(words).not.toContain(homedir());
    await speed.getByRole("button", { name: "Copy results" }).click();
    await expect(speed).toContainText("Copied.");
    await page.goto("app://game/index.html");
    await expect(title(page)).toBeVisible();
  });

  await test.step("it can't be taken to another site, or reach the internet", async () => {
    // Refused by the page's own rules, which the browser reports as errors: these are meant.
    const before = faults.length;
    expect(await page.evaluate(() => fetch("https://example.com/").then(() => "reached", () => "refused"))).toBe("refused");
    await page.evaluate(() => void (location.href = "https://example.com/"));
    await page.waitForTimeout(1000);
    // Asked of the page itself: Playwright goes on waiting for the journey that was refused, until the page is opened again.
    expect(await page.evaluate(() => [location.href, document.querySelector("#view canvas") !== null])).toEqual(["app://game/index.html", true]);
    expect(await page.evaluate(() => window.open("http://example.com/"))).toBeNull();
    expect(page.context().pages()).toHaveLength(1);
    await page.reload();
    await expect(title(page)).toBeVisible();
    faults.length = before;
  });

  await test.step("the font's licence opens, and closes again", async () => {
    await title(page).getByRole("button", { name: "Credits" }).click();
    const [licence] = await Promise.all([page.context().waitForEvent("page"), creditsScreen(page).getByRole("link", { name: "SIL Open Font License" }).click()]);
    await expect(licence.locator("body")).toContainText("SIL OPEN FONT LICENSE");
    await licence.close();
    const [all] = await Promise.all([page.context().waitForEvent("page"), creditsScreen(page).getByRole("link", { name: "All licences" }).click()]);
    for (const words of ["Electron contributors", "Creative Commons Attribution 4.0 International Public License"]) await expect(all.locator("body")).toContainText(words);
    await all.close();
    // On Windows it would open a real browser on whoever runs this (#407).
    if (process.platform === "linux") {
      const at = page.url();
      await creditsScreen(page).getByRole("link", { name: "yannz.itch.io" }).click();
      await expect.poll(() => (existsSync(openedWeb) ? readFileSync(openedWeb, "utf8").trim() : "")).toBe("https://yannz.itch.io/");
      expect(page.context().pages()).toHaveLength(1);
      expect(page.url()).toBe(at);
      await expect(creditsScreen(page)).toBeVisible();
    }
    await creditsScreen(page).getByRole("button", { name: "Back" }).click();
  });

  await test.step("started twice, the second gives way to the window already open", async () => {
    expect(await ended(start(PORT + 1), 20_000)).toBe(true);
    expect(child.exitCode).toBeNull();
    await expect(title(page)).toBeVisible();
  });

  await test.step("closed in the middle of a game, it carries on from that moment", async () => {
    await carryOn(page);
    const from = await tick(page);
    await page.locator('[data-speed="3"]').click();
    await expect.poll(() => tick(page)).toBeGreaterThan(from + 3);
    const left = await tick(page);
    shut(child);
    expect(await ended(child, 20_000)).toBe(true);
    await browser.close().catch(() => undefined);
    ({ child, browser, page } = await play());
    await expect(title(page).getByRole("button", { name: /^Continue/ })).toContainText("Desk Check");
    await carryOn(page);
    expect(await tick(page)).toBeGreaterThanOrEqual(left);
  });

  const saves = join(kept, "saves");
  /** The saved games' files: each game's latest, without its Earlier points. */
  const games = () => readdirSync(saves).filter((name) => /^game\.[^.]+\.json$/.test(name));
  await test.step("saved games and settings are files, and nothing is in the browser's own storage (#404)", async () => {
    expect(games()).toHaveLength(2);
    expect(readFileSync(join(kept, "settings", "look.txt"), "utf8")).toBe("illustrated");
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  });

  await test.step("it fills the screen with Alt+Enter, opens that way next time, and Quit to desktop closes it saved (#406)", async () => {
    const width = () => page.evaluate(() => innerWidth);
    const inWindow = await width();
    const whole = await page.evaluate(() => screen.width);
    expect(inWindow).toBeLessThan(whole);
    await page.keyboard.press("Alt+Enter");
    await expect.poll(width).toBe(whole);
    const left = await tick(page);
    await (await openPause(page)).getByRole("button", { name: "Save and quit to desktop" }).click();
    expect(await ended(child, 20_000)).toBe(true);
    await browser.close().catch(() => undefined);
    ({ child, browser, page } = await play());
    await expect.poll(width).toBe(whole);
    await carryOn(page);
    expect(await tick(page)).toBeGreaterThanOrEqual(left);
    await page.keyboard.press("Alt+Enter");
    await expect.poll(width).toBe(inWindow);
  });

  await test.step("killed while it saves, it carries on from its last save", async () => {
    await page.locator('[data-speed="3"]').click();
    const from = await tick(page);
    const files = () => games().map((name) => statSync(join(saves, name)).mtimeMs);
    const before = files();
    await expect.poll(() => files().join()).not.toBe(before.join());
    child.kill("SIGKILL");
    expect(await ended(child, 20_000)).toBe(true);
    await browser.close().catch(() => undefined);
    ({ child, browser, page } = await play());
    await carryOn(page);
    expect(await tick(page)).toBeGreaterThanOrEqual(from);
    shut(child);
    expect(await ended(child, 20_000)).toBe(true);
    await browser.close().catch(() => undefined);
  });

  await test.step("a damaged saved game is said to be one, and isn't thrown away", async () => {
    for (const name of games()) writeFileSync(join(saves, name), "\0\0\0");
    ({ child, browser, page } = await play());
    const load = await openLoadGame(page);
    await expect(load.locator(".saved-game")).toHaveCount(2);
    // The list finds out as it draws the chosen game, and offers its Earlier points instead.
    await expect(load.getByRole("radio", { name: /^Latest/ })).toBeDisabled();
    await load.getByRole("button", { name: "Load", exact: true }).click();
    await expect(load).toBeHidden();
    await page.locator('[data-speed="3"]').click();
    await expect.poll(() => readdirSync(saves).filter((name) => name.endsWith(".unreadable.json"))).toHaveLength(1);
    shut(child);
    expect(await ended(child, 20_000)).toBe(true);
  });

  expect(faults).toEqual([]);

  await test.step("crashed, it notes what happened on what computer, and nobody's name (#408)", async () => {
    const log = join(kept, "logs", "log.txt");
    ({ child, browser, page } = await play());
    await expect.poll(() => readFileSync(log, "utf8"), { timeout: 20_000 }).toMatch(/The game is drawn by: ANGLE/);
    const cdp = await page.context().newCDPSession(page);
    void cdp.send("Page.crash").catch(() => undefined);
    await expect.poll(() => readFileSync(log, "utf8")).toContain("The game stopped: ");
    // It waits with a message of its own, which only a person can press.
    expect(await ended(child, 1500)).toBe(false);
    if (process.env.CHECK_PICTURE) spawnSync("import", ["-window", "root", process.env.CHECK_PICTURE]);
    const words = readFileSync(log, "utf8");
    expect(words).toMatch(/Started\. Earthstar \S+ \([0-9a-f]{7}\), /);
    expect(words).not.toContain(homedir());
    expect(words.length).toBeLessThan(20_000);
    child.kill();
    expect(await ended(child, 20_000)).toBe(true);
  });

  await test.step("and through all of it, it asked the internet for nothing", () => expect(fetched).toEqual([]));
});
