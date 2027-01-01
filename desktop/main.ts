// The desktop version (ADR 0010): the same build the browser gets, in a window of its own. The game's code knows
// nothing of it. The page is sandboxed: it has no way to reach Node, the computer's files or the internet.
import { app, BrowserWindow, Menu, protocol, session, shell, type WebPreferences } from "electron";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkSpeed } from "./speedCheck";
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

function open(): void {
  game = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 600,
    useContentSize: true,
    backgroundColor: "#05080f",
    show: false,
    webPreferences: PAGE,
  });
  game.once("ready-to-show", () => game?.show());
  // Closing the game closes it all, whatever else it has open.
  game.on("closed", () => app.quit());
  void game.loadURL(START);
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
    open();
  });
}
