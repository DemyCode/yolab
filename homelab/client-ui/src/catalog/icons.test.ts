import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG_ICONS } from "./icons";

const iconsDir = join(process.cwd(), "public/icons");
const fileName = (path: string) => path.slice("/icons/".length);

describe("CATALOG_ICONS", () => {
  it("points every service at its own icon file under /icons", () => {
    const wrong = Object.entries(CATALOG_ICONS)
      .filter(
        ([id, path]) => !new RegExp(`^/icons/${id}\\.(svg|png)$`).test(path),
      )
      .map(([id, path]) => `${id} -> ${path}`);
    expect(wrong).toEqual([]);
  });

  it("names only icon files that ship with the UI", () => {
    const missing = Object.values(CATALOG_ICONS).filter(
      (path) => !existsSync(join(iconsDir, fileName(path))),
    );
    expect(missing).toEqual([]);
  });

  it("has an entry for every icon file that ships with the UI", () => {
    const named = Object.values(CATALOG_ICONS).map(fileName).sort();
    expect(named).toEqual(readdirSync(iconsDir).sort());
  });
});
