import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  addedChangesets,
  checkPullRequest,
  readReleaseEntries,
  releaseNotes,
} from "./check-changesets.mjs";

const root = mkdtempSync(join(tmpdir(), "faceid-canary-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const git = (...args) => {
  const { stdout, exitCode, stderr } = Bun.spawnSync(["git", ...args], { cwd: root });
  if (exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${stderr}`);
  return stdout.toString().trim();
};

const commit = (message, files = {}) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  git("add", "-A");
  git("commit", "--allow-empty", "-q", "-m", message);
  return git("rev-parse", "HEAD");
};

const changeset = (en, vi) => `---\n"faceid": patch\n---\n\nEN: ${en}\n\nVI: ${vi}\n`;

git("init", "-q", "-b", "canary");
git("config", "user.name", "test");
git("config", "user.email", "test@example.com");
git("config", "commit.gpgsign", "false");
const released = commit("feat: earlier change", {
  ".changeset/old.md": changeset("**Earlier:** Old.", "**Trước đây:** Cũ."),
});
const internal = commit("refactor: internal details", {
  ".changeset/old.md": changeset("**Earlier:** Edited.", "**Trước đây:** Đã sửa."),
  ".changeset/README.md": "Instructions",
  ".changeset/web.md": "---\nweb: patch\n---\n\nOther package",
});
commit("feat: developer title", {
  ".changeset/export.md": changeset(
    "**Export:** Download a class.",
    "**Xuất:** Tải một lớp."
  ).replace("patch", "minor"),
  ".changeset/fix.md": changeset("**Camera:** Retry.", "**Camera:** Thử lại."),
});

test("one PR can publish two bilingual entries without older notes or commit subjects", async () => {
  const notes = await releaseNotes(root, released + "..HEAD");
  expect(notes.match(/^- /gm)).toHaveLength(4);
  for (const text of ["Download a class.", "Tải một lớp.", "Retry.", "Thử lại."]) {
    expect(notes).toContain(text);
  }
  expect(notes).not.toMatch(/Earlier|Trước đây|internal details|developer title/);
  expect(await releaseNotes(root)).toContain("Earlier");
});

test("internal releases get bilingual maintenance notes", async () => {
  const notes = await releaseNotes(root, released + ".." + internal);
  expect(notes).toContain("**Maintenance:**");
  expect(notes).toContain("**Bảo trì:**");
  expect(notes).not.toContain("internal details");
});

test.each(["feat", "fix", "perf"])("%s needs a new faceid note unless exempt", async (type) => {
  const title = type + "(web)!: update";
  const entries = await readReleaseEntries(root);
  const unrelated = addedChangesets(released + "..." + internal, root);
  expect(() => checkPullRequest(title, false, entries, unrelated)).toThrow("no-release-note");
  checkPullRequest(title, true, entries, unrelated);
  checkPullRequest(title, false, entries, addedChangesets(released + "...HEAD", root));
});

test("internal PRs need no note", () => {
  checkPullRequest("refactor: simplify", false, new Map(), new Set());
});
