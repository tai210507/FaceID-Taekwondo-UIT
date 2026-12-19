import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hasCanaryChanges } from "./canary-changes.mjs";

test("scheduled builds require a net change to the app or build inputs", () => {
  const root = mkdtempSync(join(tmpdir(), "canary-changes-"));
  const git = (...args) => execFileSync("git", args, { cwd: root });
  const commit = (files) => {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(join(root, file, ".."), { recursive: true });
      writeFileSync(join(root, file), content);
    }
    git("add", "-A");
    git("commit", "--allow-empty", "-qm", "fixture");
  };
  const manifest = "apps/desktop/package.json";
  const app = "apps/web/src/app.tsx";
  try {
    git("init", "-q");
    git("config", "user.name", "test");
    git("config", "user.email", "test@example.com");
    git("config", "commit.gpgsign", "false");
    commit({ [manifest]: '{"version":"0.1.0"}', [app]: "original" });
    expect(hasCanaryChanges(root)).toBe(true);
    git("tag", "faceid@0.2.0-canary.9");
    commit({ [app]: "published" });
    git("tag", "-a", "faceid@0.2.0-canary.10", "-m", "published");
    expect(hasCanaryChanges(root)).toBe(false);
    commit({});
    commit({
      [manifest]: '{"version":"0.2.0"}',
      "apps/desktop/CHANGELOG.md": "notes",
      ".changeset/old.md": "change",
      "apps/web/src/app.test.ts": "test",
      "README.md": "docs",
    });
    expect(hasCanaryChanges(root)).toBe(false);
    commit({ [app]: "new" });
    expect(hasCanaryChanges(root)).toBe(true);
    commit({ [app]: "published" });
    expect(hasCanaryChanges(root)).toBe(false);
    commit({ [manifest]: '{"version":"0.2.0","main":"new.js"}' });
    expect(hasCanaryChanges(root)).toBe(true);
    git("tag", "faceid@0.2.0-canary.11");
    commit({ "bun.lock": "dependency update" });
    expect(hasCanaryChanges(root)).toBe(true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);
