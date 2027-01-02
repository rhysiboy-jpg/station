// Stops a build that ships something whose licence isn't on the list (#409), for every build: the game's, its workers',
// and the desktop version's.
import type { Plugin } from "vite";
import { DESKTOP_ONLY, SHIPPED } from "./list.ts";

const ALL = [...SHIPPED, ...DESKTOP_ONLY];
const packages = new Set(ALL.flatMap((s) => s.packages ?? []));
/** The game's own files, which need nobody's licence. */
const OURS = /^(index\.html|src\/assets\/licences\.txt)$/;

/** The package a module of a build comes from; null for the game's own code. */
export function packageOf(module: string): string | null {
  if (module.startsWith("\0vite/")) return "vite";
  if (module.startsWith("\0commonjs")) return "@rollup/plugin-commonjs";
  const inside = module.replaceAll("\\", "/").split("node_modules/").at(-1)!;
  return module.includes("node_modules") ? inside.split("/").slice(0, inside.startsWith("@") ? 2 : 1).join("/").split("?")[0]! : null;
}
export const covered = (name: string): boolean => packages.has(name);
export const fileCovered = (path: string): boolean => OURS.test(path) || ALL.some((s) => s.files?.test(path));

export const allLicensed = (): Plugin => ({
  name: "all-licensed",
  generateBundle(_options, bundle) {
    const missing = new Set<string>();
    for (const made of Object.values(bundle)) {
      if (made.type === "asset") for (const file of made.originalFileNames) if (!fileCovered(file.replaceAll("\\", "/"))) missing.add(file);
      if (made.type === "chunk")
        for (const [module, { renderedLength }] of Object.entries(made.modules)) {
          const name = renderedLength > 0 ? packageOf(module) : null;
          if (name && !covered(name)) missing.add(name);
        }
    }
    if (missing.size > 0) this.error(`No licence on the list for ${[...missing].join(", ")}. Add it to licences/list.ts, then run \`npm run licences\`.`);
  },
});
