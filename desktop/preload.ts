// Runs before the game in its window, and hands the page the few things src/ui/desktop.ts names, each a message to
// main.ts. The page is still sandboxed: it gets these, and no way to the rest of the computer.
import { contextBridge, ipcRenderer } from "electron";
import type { Desktop } from "../src/ui/desktop";

// Answered at once, as the browser's own storage is: the game's last save comes as its window closes.
const ask = <T>(what: string, ...rest: unknown[]): T => ipcRenderer.sendSync(what, ...rest) as T;

const desktop: Desktop = {
  computer: () => ask("computer"),
  log: {
    note: (text) => ask("log:note", text),
    open: () => ask("log:open"),
  },
  files: {
    all: () => ask("files:all"),
    write: (key, text) => ask("files:write", key, text),
    forget: (key) => ask("files:forget", key),
    settle: () => ask("files:settle"),
  },
  window: {
    fullscreen: (on) => ask("window:fullscreen", on),
    onFullscreen: (changed) => void ipcRenderer.on("window:fullscreen", (_event, on: boolean) => changed(on)),
    onClose: (closing) => void ipcRenderer.on("window:close", () => closing()),
    asking: (open) => ask("window:asking", open),
    quit: () => ask("window:quit"),
  },
  achieved: (achievements) => ask("steam:achieved", achievements),
};
contextBridge.exposeInMainWorld("desktop", desktop);
