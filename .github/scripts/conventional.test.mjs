import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { messageSubject, parseSubject } from "./conventional.mjs";

const script = join(import.meta.dir, "conventional.mjs");

test("parses type, scope, breaking mark and description", () => {
  expect(parseSubject("feat(web)!: preview update notes")).toEqual({
    type: "feat",
    scope: "web",
    description: "preview update notes",
    breaking: true,
  });
  expect(parseSubject("chore: bump deps")).toEqual({
    type: "chore",
    scope: null,
    description: "bump deps",
    breaking: false,
  });
});

test("rejects subjects outside the convention", () => {
  for (const subject of [
    "Add feature",
    "feature: unknown type",
    "Feat: capitalized type",
    "feat:missing space",
    "feat: ",
    "feat(): empty scope",
    "feat(a b): spaced scope",
    "fix!(web): mark before scope",
    "",
  ]) {
    expect(parseSubject(subject)).toBeNull();
  }
});

test("reads the subject git keeps from a commit message", () => {
  expect(messageSubject("# comment\r\n\r\nfix: one\n\nbody")).toBe("fix: one");
});

function runHook(message) {
  const dir = mkdtempSync(join(tmpdir(), "faceid-commit-msg-"));
  const file = join(dir, "COMMIT_EDITMSG");
  try {
    writeFileSync(file, message);
    return spawnSync(process.execPath, [script, "--file", file], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("commit-msg check fails bad subjects and allows temporary autosquash commits", () => {
  expect(runHook("fix(release): pair notes\n").status).toBe(0);
  expect(runHook("Merge branch 'canary'\n").status).toBe(1);
  expect(runHook("fixup! feat: x\n").status).toBe(0);

  const result = runHook("update stuff\n");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('"update stuff"');
});

test("PR title check reads the title from the environment, not the command line", () => {
  const run = (title) =>
    spawnSync(process.execPath, [script, "--title"], {
      encoding: "utf8",
      env: { ...process.env, PR_TITLE: title },
    });

  expect(run("ci: check commit subjects").status).toBe(0);
  expect(run('$(touch pwned) "; exit 0').status).toBe(1);
});
