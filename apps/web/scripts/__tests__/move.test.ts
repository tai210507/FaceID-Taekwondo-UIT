import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { applyMoves } from "../move";

let repo: string;
const write = (path: string, text: string) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
};
const read = (path: string) => readFileSync(join(repo, path), "utf8");

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "move-"));
  write(
    "apps/web/src/face/engine.ts",
    'import { cosine } from "./match";\nimport { clock } from "../lib/clock";\n'
  );
  write("apps/web/src/face/match.ts", "export const cosine = 1;\n");
  write("apps/web/src/lib/clock.ts", "export const clock = 1;\n");
  write("apps/web/src/lib/data.json", "{}\n");
  write("apps/web/src/face/data.ts", 'import data from "../lib/data.json";\n');
  write(
    "apps/web/src/components/view.tsx",
    'import { cosine } from "@/lib/face/match";\nimport type { E } from "../face/engine";\n'
  );
  write("docs/plan.md", "See `apps/web/src/face/match.ts` and apps/web/src/face-other.\n");
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["-c", "core.autocrlf=false", "add", "."], { cwd: repo });
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

test("moves a folder and rewrites alias, relative and Markdown references", () => {
  applyMoves(repo, [["src/face", "src/lib/face"]], () => {});
  expect(read("apps/web/src/lib/face/match.ts")).toBe("export const cosine = 1;\n");
  expect(read("apps/web/src/components/view.tsx")).toBe(
    'import { cosine } from "@/lib/face/match";\nimport type { E } from "../lib/face/engine";\n'
  );
  expect(read("apps/web/src/lib/face/engine.ts")).toBe(
    'import { cosine } from "./match";\nimport { clock } from "../clock";\n'
  );
  expect(read("apps/web/src/lib/face/data.ts")).toBe('import data from "../data.json";\n');
  expect(read("docs/plan.md")).toBe(
    "See `apps/web/src/lib/face/match.ts` and apps/web/src/face-other.\n"
  );
});

test("a second run changes nothing", () => {
  applyMoves(repo, [["src/face", "src/lib/face"]], () => {});
  const logs: string[] = [];
  expect(applyMoves(repo, [["src/face", "src/lib/face"]], (line) => logs.push(line))).toEqual([]);
  expect(logs).toEqual(["nothing to move"]);
});
