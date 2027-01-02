import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DESKTOP_ONLY, LICENCES_FILE, licencesText, SHIPPED } from "./list";
import { allLicensed, covered, fileCovered, packageOf } from "./ships";

const root = join(import.meta.dirname, "..");

describe("the licences of what ships (#409)", () => {
  it("are what the list says: run `npm run licences` if not", () => {
    expect(readFileSync(LICENCES_FILE, "utf8")).toBe(licencesText());
  });

  it("cover every picture, font and piece of music, even those small enough to go inside another file", () => {
    const files = readdirSync(join(root, "src/assets"), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !/README\.md$|LICENCE\.txt$/.test(f.name))
      .map((f) => join(f.parentPath, f.name).slice(root.length + 1).replaceAll("\\", "/"));
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => !fileCovered(file))).toEqual([]);
  });

  it("are there in full, each once", () => {
    const text = licencesText();
    for (const { name, licence, text: full } of [...SHIPPED, ...DESKTOP_ONLY]) {
      expect(text).toContain(name);
      if (full) expect(full, name).toMatch(/copyright/i);
      else expect(licence, name).toMatch(/^(Public domain|CC BY 4\.0|CC0 1\.0|Various|Shipped as)/);
    }
    for (const words of ["Creative Commons Attribution 4.0 International Public License", "Statement of Purpose", "SIL OPEN FONT LICENSE Version 1.1"]) expect(text.split(words).length, words).toBeGreaterThan(1);
  });

  it("stop a build that ships something else", () => {
    const build = (modules: object, originalFileNames: string[] = []) => {
      const plugin = allLicensed().generateBundle as unknown as (this: { error(why: string): never }, options: object, bundle: object) => void;
      const error = (why: string): never => {
        throw new Error(why);
      };
      plugin.call({ error }, {}, { a: { type: "chunk", modules }, b: { type: "asset", originalFileNames } });
    };
    expect(() => build({ "/x/node_modules/pixi.js/lib/a.js": { renderedLength: 5 }, "/x/src/main.ts": { renderedLength: 5 } }, ["src/assets/earth/day.jpg"])).not.toThrow();
    expect(() => build({ "/x/node_modules/left-pad/a.js": { renderedLength: 5 } })).toThrow(/left-pad/);
    // Left out of what was built.
    expect(() => build({ "/x/node_modules/left-pad/a.js": { renderedLength: 0 } })).not.toThrow();
    expect(() => build({}, ["src/assets/new.jpg"])).toThrow(/new\.jpg/);
  });

  it("knows a package from its files", () => {
    expect(packageOf("C:\\x\\node_modules\\@koromix\\koffi-win32-x64\\a.js")).toBe("@koromix/koffi-win32-x64");
    expect(packageOf("/x/node_modules/a/node_modules/b/c.js")).toBe("b");
    expect(packageOf("/x/src/a.ts")).toBeNull();
    expect(covered("koffi")).toBe(true);
  });
});
