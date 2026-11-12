/// <reference types="vite/client" />
import { posix } from "node:path";

import { expect, test } from "vite-plus/test";

// Domain rules and shared helpers stay plain TypeScript: no Convex runtime, no database, no network.
// Only `convex/values` (validators and ConvexError) and other pure folders may be imported.
const pure = import.meta.glob(
  ["../convex/shared/**/*.ts", "../convex/*/domain/**/*.ts", "!../convex/**/*.test.ts"],
  { query: "?raw", import: "default", eager: true }
) as Record<string, string>;

const isPure = (path: string) => /\/convex\/(shared|[^/]+\/domain)\//.test(path);

test("finds the pure folders", () => {
  expect(Object.keys(pure).length).toBeGreaterThan(3);
});

test.each(Object.entries(pure))("%s imports only pure code", (file, source) => {
  for (const [, specifier] of source.matchAll(/from\s+"([^"]+)"/g)) {
    if (specifier === "convex/values") continue;
    const resolved = posix.join(posix.dirname(file), specifier!);
    expect(specifier!.startsWith(".") && isPure(resolved), `${file} imports ${specifier}`).toBe(
      true
    );
  }
  expect(source, `${file} calls fetch`).not.toMatch(/\bfetch\(/);
});
