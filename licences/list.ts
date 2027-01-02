// Everything the game ships that someone else made, and its licence (#409). One list, for the browser's version and the
// desktop's: Credits opens it in full as src/assets/licences.txt, which `npm run licences` writes from here. A build that
// ships a library or a file that isn't covered here stops (ships.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const read = (path: string): string => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n").trim();
const packaged = (name: string, file = "LICENSE"): string => read(`node_modules/${name}/${file}`);

/** Licences more than one thing has, in full once. */
const SHARED = { "CC BY 4.0": read("licences/CC-BY-4.0.txt"), "CC0 1.0": read("licences/CC0-1.0.txt") };

export interface Shipped {
  name: string;
  /** Who made it, and what was changed where the licence asks. */
  credit: string;
  licence: string;
  /** The licence in full; those in SHARED are written once. */
  text?: string;
  /** The npm packages it covers, as their code ships. */
  packages?: readonly string[];
  /** The files it covers, as paths from the project's folder. */
  files?: RegExp;
}

/** Vite writes a few lines of its own into what it builds, and so do the Rollup plugins it brings. */
function viteText(): string {
  const all = packaged("vite", "LICENSE.md");
  const own = all.slice(all.indexOf("MIT License"), all.indexOf("# Licenses of bundled dependencies")).trim();
  const plugins = /^## .*@rollup\/plugin-commonjs[\s\S]*?^((?:>.*\n)+)/m.exec(all)?.[1];
  if (!own || !plugins) throw new Error("Vite's licence file isn't laid out as it was: see viteText in licences/list.ts.");
  return `${own}\n\n${plugins.replace(/^> ?/gm, "").trim()}`;
}

const TRACKS = "src/assets/music/(desert|grassland|oasis|royal-palace|volcanic-ascent)\\.(mp3|ogg)";
/** In both versions. */
export const SHIPPED: readonly Shipped[] = [
  { name: "Earth, by day and by night", credit: "Blue Marble and Black Marble imagery by NASA (Reto Stöckli, NASA Earth Observatory). Compressed, and some of it made smaller, for the game.", licence: "Public domain", files: /^src\/assets\/earth\/(day(-low)?\.jpg|night\.jpg|water\.png)$/ },
  { name: "Clouds", credit: "Cloud map by Solar System Scope, https://www.solarsystemscope.com/textures/, based on NASA imagery. Made grey, compressed and, for Low detail, smaller for the game.", licence: "CC BY 4.0", files: /^src\/assets\/earth\/clouds(-low)?\.jpg$/ },
  { name: "Stars", credit: "The Yale Bright Star Catalogue, 5th revised edition, by Dorrit Hoffleit and Wayne H. Warren Jr.", licence: "Public domain", files: /^src\/assets\/earth\/stars\.json$/ },
  { name: "Music from Indie Meditations", credit: "By YannZ (Yanni Ziangos), https://yannz.itch.io, https://open.spotify.com/intl-it/artist/76CUcHd0t0XViSm9YBbHBw. Faded and evened in loudness for the game.", licence: "CC BY 4.0", files: new RegExp(`^${TRACKS}$`) },
  { name: "The music Insistent", credit: "By yd. Evened in loudness for the game.", licence: "CC0 1.0", files: /^src\/assets\/music\/insistent\.(mp3|ogg)$/ },
  { name: "The lettering, Chakra Petch", credit: "Copyright 2018 The Chakra Petch Project Authors, https://github.com/m4rc1e/Chakra-Petch.git", licence: "SIL Open Font License 1.1", text: read("src/assets/fonts/OFL.txt"), files: /^src\/assets\/fonts\/(chakra-petch-.*\.woff2|OFL\.txt)$/ },
  { name: "PixiJS", credit: "By the PixiJS team, https://pixijs.com", licence: "MIT", text: packaged("pixi.js"), packages: ["pixi.js"] },
  { name: "Three.js", credit: "By the three.js authors, https://threejs.org", licence: "MIT", text: packaged("three"), packages: ["three"] },
  { name: "Colord", credit: "By Vlad Shilov. Part of PixiJS.", licence: "MIT", text: packaged("colord", "LICENSE.md"), packages: ["colord"] },
  { name: "Earcut", credit: "By Mapbox. Part of PixiJS.", licence: "ISC", text: packaged("earcut"), packages: ["earcut"] },
  { name: "EventEmitter3", credit: "By Arnout Kazemier. Part of PixiJS.", licence: "MIT", text: packaged("eventemitter3"), packages: ["eventemitter3"] },
  { name: "isMobile", credit: "By Kai Mallea. Part of PixiJS.", licence: "MIT", text: packaged("ismobilejs"), packages: ["ismobilejs"] },
  { name: "parse-svg-path", credit: "By Jake Rosoman. Part of PixiJS.", licence: "MIT", text: packaged("parse-svg-path"), packages: ["parse-svg-path"] },
  { name: "Tiny LRU", credit: "By Jason Mulligan. Part of PixiJS.", licence: "BSD 3-Clause", text: packaged("tiny-lru"), packages: ["tiny-lru"] },
  { name: "Vite and Rollup", credit: "By VoidZero Inc., and the Vite and Rollup contributors. They put the game together.", licence: "MIT", text: viteText(), packages: ["vite", "@rollup/plugin-commonjs"] },
];

/** In the desktop version only. */
export const DESKTOP_ONLY: readonly Shipped[] = [
  { name: "Electron", credit: "By the Electron contributors, https://www.electronjs.org", licence: "MIT", text: packaged("electron"), packages: ["electron"] },
  { name: "Chromium, and all it's made with", credit: "By the Chromium authors and others.", licence: "Various: each is in LICENSES.chromium.html, in the game's folder" },
  { name: "Koffi", credit: "By Niels Martignène, https://koffi.dev", licence: "MIT", text: `${packaged("koffi", "LICENSE.txt")}\n\nWith node-addon-api:\n\n${packaged("koffi", "vendor/node-addon-api/LICENSE.md")}\n\nAnd node-api-headers:\n\n${packaged("koffi", "vendor/node-api-headers/LICENSE")}`, packages: ["koffi", `@koromix/koffi-win32-x64`, "@koromix/koffi-linux-x64"] },
  { name: "The Steamworks API", credit: "© Valve Corporation. Steam and Steamworks are trademarks of Valve Corporation.", licence: "Shipped as Valve's Steamworks SDK agreement allows", files: /^resources\/(steam_api64\.dll|libsteam_api\.so)$/ },
];

const entry = ({ name, credit, licence }: Shipped): string => `${name}\n  ${credit}\n  Licence: ${licence}`;
const RULE = "-".repeat(80);

/** All of it as one text. */
export function licencesText(): string {
  const all = [...SHIPPED, ...DESKTOP_ONLY];
  const full = [
    ...all.flatMap(({ name, licence, text }) => (text ? [`${name}: ${licence}\n\n${text}`] : [])),
    ...Object.entries(SHARED).map(([licence, text]) => `${all.filter((s) => s.licence === licence).map((s) => s.name).join(", ")}: ${licence}\n\n${text}`),
  ];
  return [
    "EARTHSTAR: WHAT IT'S MADE WITH\n\nThe pictures, music, lettering and programs in the game that other people made, with thanks. Each licence is in full below.",
    SHIPPED.map(entry).join("\n\n"),
    `In the desktop version only\n\n${DESKTOP_ONLY.map(entry).join("\n\n")}`,
    ...full,
  ].join(`\n\n${RULE}\n\n`) + "\n";
}
export const LICENCES_FILE = join(root, "src/assets/licences.txt");
