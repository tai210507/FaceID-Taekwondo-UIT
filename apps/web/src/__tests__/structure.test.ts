import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { expect, test } from "vite-plus/test";

const SRC = join(import.meta.dirname, "..");

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return files(path);

    return path.endsWith(".tsx") ? [path] : [];
  });

const pascal = (kebab: string) => kebab.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

/** `app-sidebar.tsx` gives `App`; an `index.tsx` takes its folder's name. */
const familyOf = (file: string) => {
  const name = basename(file, ".tsx");
  return pascal((name === "index" ? basename(dirname(file)) : name).split("-")[0]!);
};

const EXPORT = /^export (?:default )?(?:function|const) ([A-Z][a-z]\w*)/gm;

test("every exported component starts with its file's family", () => {
  const roots = [join(SRC, "components"), join(SRC, "features")];
  const wrong = roots.flatMap(files).flatMap((file) => {
    const family = familyOf(file);
    return [...readFileSync(file, "utf8").matchAll(EXPORT)]
      .map((match) => match[1]!)
      .filter((name) => !name.startsWith(family))
      .map((name) => `${name} in ${relative(SRC, file)}: give it its own file, named after it`);
  });
  expect(wrong).toEqual([]);
});
