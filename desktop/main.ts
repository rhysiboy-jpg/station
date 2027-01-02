// The desktop version (ADR 0010): the same build the browser gets, in a window of its own. The page
// is sandboxed: it has no way to reach Node, the computer's files or the internet, but for the few things preload.ts
// hands it.
import { app, BrowserWindow, ipcMain, Menu, protocol, screen, session, shell, type WebPreferences } from "electron";
import { appendFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkSpeed } from "./speedCheck";
import { connect, type Steam } from "./steam";
import type { Files } from "../src/ui/desktop";
import { keeper } from "./keeper";
import { fitted, LEAST, readLeft, WINDOW_KEY } from "./window";
import { fileFor, isGame, opensOutside, POLICY, START, typeOf } from "./game";

const FOLDER = join(app.getAppPath(), "game");

// An address of its own rather than file://, so storage, workers and modules behave as they do on a website.
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
app.enableSandbox();

const asked = (name: string): string => app.commandLine.getSwitchValue(name);
// On a computer with two graphics cards, Windows gives a program it doesn't know the slow one. Games ask for the fast one.
if (!app.commandLine.hasSwitch("usual-graphics")) app.commandLine.appendSwitch("force_high_performance_gpu");

// No spelling checker either: Chromium fetches its dictionary from Google.
const PAGE: WebPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, devTools: !app.isPackaged, spellcheck: false };

let game: BrowserWindow | null = null;
let steam: Steam | null = null;
/** Set once the window may close: until then the page is asked to save first. */
let leaving = false;

/** For a tester's report (try-steam.bat): what happened with Steam, and how long after the start. */
function tellReport(words: string): void {
  const report = asked("steam-report");
  if (report) appendFileSync(report, `${process.uptime().toFixed(1)} s  ${words}\r\n`);
}

/**
 * Connects to Steam, if Steam started the game (#402). It has to come before Electron is ready: the overlay can only
 * draw over the game if it's there first, and if Chromium draws within this program and straight to the window.
 * `--no-steam-overlay` leaves those two settings out, for a computer where they do harm.
 */
function startSteam(): void {
  const library = join(app.isPackaged ? process.resourcesPath : app.getAppPath(), process.platform === "win32" ? "steam_api64.dll" : "libsteam_api.so");
  steam = connect(library, process.env, tellReport);
  if (!steam || app.commandLine.hasSwitch("no-steam-overlay")) return;
  app.commandLine.appendSwitch("in-process-gpu");
  app.commandLine.appendSwitch("disable-direct-composition");
}

/** The overlay is drawn only when the window is, and a paused game draws nothing (#317): so the window is, all the time it can be seen. */
function keepDrawing(window: BrowserWindow): void {
  const timer = setInterval(() => {
    if (window.isVisible() && !window.isMinimized()) window.webContents.invalidate();
  }, 1000 / 60);
  window.on("closed", () => clearInterval(timer));
}

/** Tries an achievement out, for a tester: taken away first, then unlocked once there's time to see it. */
function tryAchievement(name: string): void {
  steam?.forget(name);
  setTimeout(() => {
    tellReport(steam?.overlayReady() ? "overlay ready" : "overlay not ready");
    steam?.unlock(name);
  }, 12_000);
}

/** What the page may ask for (preload.ts). Only the game's own window is answered. */
function lend(files: Files): void {
  const offer = (what: string, give: (...asked: unknown[]) => unknown): void =>
    void ipcMain.on(what, (event, ...rest: unknown[]) => {
      event.returnValue = event.sender === game?.webContents && isGame(event.senderFrame?.url ?? "") ? give(...rest) : null;
    });
  offer("files:all", () => files.all());
  offer("files:write", (key, text) => (typeof key === "string" && typeof text === "string" ? files.write(key, text) : "blocked"));
  offer("files:forget", (key) => void (typeof key === "string" && files.forget(key)));
  offer("files:settle", () => files.settle());
  offer("window:fullscreen", (on) => void game?.setFullScreen(on === true));
  offer("window:asking", (open) => {
    clearTimeout(unanswered);
    asking = open === true;
  });
  offer("window:quit", leave);
  app.on("will-quit", () => files.settle());
  // Windows shutting down or signing out doesn't wait for the rest.
  app.on("browser-window-created", (_event, window) => window.on("session-end", () => files.settle()));
}

/** The page has been asked to save and close, or is asking the player. */
let asking = false;
let unanswered: NodeJS.Timeout | undefined;
function leave(): void {
  clearTimeout(unanswered);
  leaving = true;
  game?.close();
}

/**
 * Closing the window saves the game first, as Quit to desktop does, and the page may have something to ask the player.
 * It always closes in the end: if the page doesn't answer, or the player presses its button again while it waits for them.
 */
function saveThenClose(window: BrowserWindow): void {
  window.on("close", (event) => {
    if (leaving || asking || window.webContents.isCrashed() || window.webContents.isLoadingMainFrame()) return;
    event.preventDefault();
    asking = true;
    unanswered = setTimeout(leave, 3000);
    window.webContents.send("window:close");
  });
}

/** Keeps the window's size and place as it's moved about, for next time. */
function rememberPlace(window: BrowserWindow, files: Files): void {
  let soon: NodeJS.Timeout | undefined;
  const keep = (): void => {
    clearTimeout(soon);
    files.write(WINDOW_KEY, JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() }));
  };
  const later = (): void => {
    clearTimeout(soon);
    soon = setTimeout(() => {
      if (!window.isDestroyed()) keep();
    }, 500);
  };
  for (const event of ["resize", "move", "maximize", "unmaximize"] as const) window.on(event as "resize", later);
  window.on("close", keep);
  // A screen has gone: Windows brings most windows back by itself.
  screen.on("display-removed", () => {
    if (window.isDestroyed() || fitted(window.getBounds(), areas())) return;
    const [first] = areas();
    if (first) window.setBounds(fitted({ ...window.getNormalBounds(), x: first.x, y: first.y }, [first]) ?? first);
  });
}
const areas = () => screen.getAllDisplays().map((display) => display.workArea);

async function answer(request: Request): Promise<Response> {
  const file = request.method === "GET" ? fileFor(request.url, FOLDER) : null;
  if (!file) return new Response(null, { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(file)), {
      headers: { "Content-Type": typeOf(file), "Content-Security-Policy": POLICY, "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function open(files: Files): void {
  const kept = files.all();
  const left = readLeft(kept[WINDOW_KEY]);
  const place = left && fitted(left, areas());
  game = new BrowserWindow({
    ...(place ?? { width: 1600, height: 900, useContentSize: true }),
    minWidth: LEAST.width,
    minHeight: LEAST.height,
    // The Settings screen's choice (src/ui/settings.ts).
    fullscreen: kept["orbitwright.screen"] === "fullscreen",
    backgroundColor: "#05080f",
    show: false,
    webPreferences: { ...PAGE, preload: join(app.getAppPath(), "preload.cjs") },
  });
  game.once("ready-to-show", () => {
    if (left?.maximized && !game?.isFullScreen()) game?.maximize();
    game?.show();
  });
  game.on("enter-full-screen", () => game?.webContents.send("window:fullscreen", true));
  game.on("leave-full-screen", () => game?.webContents.send("window:fullscreen", false));
  rememberPlace(game, files);
  saveThenClose(game);
  // Closing the game closes it all, whatever else it has open.
  game.on("closed", () => app.quit());
  void game.loadURL(START);
  if (steam && !app.commandLine.hasSwitch("no-steam-overlay")) keepDrawing(game);
  const achievement = asked("steam-try");
  if (achievement) tryAchievement(achievement);
  const report = asked("check-speed");
  if (report) void checkSpeed(game, report, asked("check-name"));
}

// Whatever page there is, it can only be the game.
app.on("web-contents-created", (_event, page) => {
  page.on("will-navigate", (event) => {
    if (!isGame(event.url)) event.preventDefault();
  });
  page.on("will-redirect", (event) => {
    if (!isGame(event.url)) event.preventDefault();
  });
  page.on("will-attach-webview", (event) => event.preventDefault());
  page.setWindowOpenHandler(({ url }) => {
    // The font's licence, from Credits: a page of the game's own, in a small window over it.
    if (isGame(url)) return { action: "allow", overrideBrowserWindowOptions: { width: 800, height: 700, minWidth: 400, minHeight: 300, show: true, backgroundColor: "#ffffff", webPreferences: PAGE } };
    if (opensOutside(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
});

// Started twice, it's the window already open that comes forward: two games would write over each other's saves.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  startSteam();
  app.on("will-quit", () => steam?.close());
  app.on("second-instance", () => {
    if (!game || game.isDestroyed()) return;
    if (game.isMinimized()) game.restore();
    game.show();
    game.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(() => {
    // No menu bar, nor the keys that come with one: Ctrl+R would start the game again, and Ctrl+W close it.
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_page, _permission, allow) => allow(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    protocol.handle("app", answer);
    const files = keeper(app.getPath("userData"));
    lend(files);
    open(files);
  });
}
