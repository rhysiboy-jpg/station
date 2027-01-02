// Makes the desktop version: `npm run desktop:build` for Windows, or `-- linux` for this kind of computer.
// It takes the browser's build from dist/ as it is, adds the window round it, and leaves a folder that runs by itself in
// dist-desktop/. Run `npm run build` first. Nothing is installed: Steam copies the folder as it stands.
import { chmod, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { flipFuses, FuseV1Options, FuseVersion } from "@electron/fuses";
import { packager } from "@electron/packager";
import { build } from "vite";
import { iconSvgAt } from "../src/view/logo.ts";
import { icoOf } from "./icon.mjs";

const platform = process.argv[2] ?? "win32";
const root = join(import.meta.dirname, "..");
const out = join(root, "dist-desktop");
const staged = join(out, "app");
const { version, devDependencies } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
// The game's name, for the program, its window and its folder: this is the one place the desktop version says it.
const NAME = "Earthstar";

await rm(out, { recursive: true, force: true });
await mkdir(staged, { recursive: true });
await build({
  configFile: false,
  root,
  logLevel: "warn",
  build: {
    ssr: join(root, "desktop/main.ts"),
    outDir: staged,
    target: "node22",
    rollupOptions: { external: ["electron"], output: { format: "es", entryFileNames: "main.js" } },
  },
});
await cp(join(root, "dist"), join(staged, "game"), { recursive: true });
await writeFile(join(staged, "package.json"), JSON.stringify({ name: NAME.toLowerCase(), productName: NAME, version, type: "module", main: "main.js" }, null, 2));

const icon = join(out, "icon.ico");
await writeFile(icon, icoOf(iconSvgAt));

const [folder] = await packager({
  dir: staged,
  out,
  name: NAME,
  icon,
  platform,
  arch: "x64",
  electronVersion: devDependencies.electron,
  asar: true,
  overwrite: true,
  quiet: true,
});

// Turns off Electron's own ways in, which a game has no use for: running the program as plain Node, or with Node's options.
await flipFuses(join(folder, platform === "win32" ? `${NAME}.exe` : NAME), {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});
await rm(staged, { recursive: true });
await rm(icon);
// It comes out readable only by whoever built it.
await chmod(folder, 0o755);
console.log(folder);
