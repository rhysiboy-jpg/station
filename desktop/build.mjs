// Makes the desktop version: `npm run desktop:build` for Windows, or `-- linux` for this kind of computer.
// It takes the browser's build from dist/ as it is, adds the window round it, and leaves a folder that runs by itself in
// dist-desktop/. Run `npm run build` first. With `demo` as well, it makes the free demo (#414) in dist-desktop-demo/, from
// `npm run build:demo`. Nothing is installed: Steam copies the folder as it stands.
import { execFileSync } from "node:child_process";
import { access, chmod, cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { flipFuses, FuseV1Options, FuseVersion } from "@electron/fuses";
import { packager } from "@electron/packager";
import { build } from "vite";
import { allLicensed, covered, fileCovered } from "../licences/ships.ts";
import { iconSvgAt } from "../src/view/logo.ts";
import { icoOf } from "./icon.mjs";

const demo = process.argv.includes("demo", 2);
const platform = process.argv.slice(2).find((word) => word !== "demo") ?? "win32";
const root = join(import.meta.dirname, "..");
const out = join(root, demo ? "dist-desktop-demo" : "dist-desktop");
const staged = join(out, "app");
const { version, devDependencies } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
// The game's name, for the program, its window and its folder: this is the one place the desktop version says it.
const NAME = "Earthstar";
// The demo's program and folder say what it is, so the two are told apart. Inside it's called what the full game is, so
// they keep their files in one place: the full game opens with the demo's saved games there, and only one runs at a time.
const PROGRAM = demo ? `${NAME} Demo` : NAME;

await rm(out, { recursive: true, force: true });
await mkdir(staged, { recursive: true });
await build({
  configFile: false,
  plugins: [allLicensed()],
  root,
  logLevel: "warn",
  // Which build it is, for the log a player sends (#408).
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" })).slice(0, 7) + (demo ? ", demo" : "")) },
  build: {
    ssr: join(root, "desktop/main.ts"),
    outDir: staged,
    target: "node22",
    rollupOptions: { external: ["electron"], output: { format: "es", entryFileNames: "main.js" } },
  },
});
// What runs before the page is a file of its own, in the older form a sandboxed window takes.
await build({
  configFile: false,
  plugins: [allLicensed()],
  root,
  logLevel: "warn",
  build: { ssr: join(root, "desktop/preload.ts"), outDir: staged, emptyOutDir: false, target: "node22", rollupOptions: { external: ["electron"], output: { format: "cjs", entryFileNames: "preload.cjs" } } },
});
await cp(join(root, demo ? "dist-demo" : "dist"), join(staged, "game"), { recursive: true });

// What calls Valve's library (steam.ts), without its source and the other systems' copies.
const modules = join(root, "node_modules");
const linked = `@koromix/koffi-${platform}-x64`;
await access(join(modules, linked)).catch(() => {
  throw new Error(`${linked} isn't installed: npm adds only this computer's own. Build on ${platform}, or add that package by hand.`);
});
await cp(join(modules, "koffi"), join(staged, "node_modules/koffi"), { recursive: true, filter: (path) => !/[\\/](vendor|doc|cnoke\.cjs)$/.test(path) && (!extname(path) || /\.(cjs|js|json|txt)$/.test(path)) });
await cp(join(modules, linked), join(staged, "node_modules", linked), { recursive: true });
await writeFile(join(staged, "package.json"), JSON.stringify({ name: NAME.toLowerCase(), productName: NAME, version, type: "module", main: "main.js", dependencies: { koffi: devDependencies.koffi, [linked]: devDependencies.koffi } }, null, 2));

// Valve's library itself, as steamworks.js carries it.
const valves = join(modules, "steamworks.js/dist", platform === "win32" ? "win64/steam_api64.dll" : "linux64/libsteam_api.so");

const icon = join(out, "icon.ico");
await writeFile(icon, icoOf(iconSvgAt));

const [folder] = await packager({
  dir: staged,
  out,
  name: PROGRAM,
  icon,
  platform,
  arch: "x64",
  electronVersion: devDependencies.electron,
  asar: true,
  extraResource: [valves],
  overwrite: true,
  quiet: true,
});

// What ships beside the game's own code is on the list of licences too, and Electron's and Chromium's own are still there (#409).
for (const name of [...Object.keys(JSON.parse(await readFile(join(staged, "package.json"), "utf8")).dependencies)]) if (!covered(name)) throw new Error(`No licence on the list for ${name}: see licences/list.ts.`);
for (const name of await readdir(join(folder, "resources"))) if (!/^app\.asar(\.unpacked)?$/.test(name) && !fileCovered(`resources/${name}`)) throw new Error(`No licence on the list for ${name}: see licences/list.ts.`);
if (!/Electron contributors/.test(await readFile(join(folder, "LICENSE"), "utf8"))) throw new Error("Electron's licence isn't in the finished build.");
if ((await stat(join(folder, "LICENSES.chromium.html"))).size < 1_000_000) throw new Error("Chromium's licences aren't in the finished build.");

// Turns off Electron's own ways in, which a game has no use for: running the program as plain Node, or with Node's options.
await flipFuses(join(folder, platform === "win32" ? `${PROGRAM}.exe` : PROGRAM), {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});
await rm(staged, { recursive: true });
await rm(icon);
// A program missing this would still find the project's own copy while it's inside the project, and fail everywhere else.
await access(join(folder, "resources/app.asar.unpacked/node_modules", linked));
// It comes out readable only by whoever built it.
await chmod(folder, 0o755);
console.log(folder);
