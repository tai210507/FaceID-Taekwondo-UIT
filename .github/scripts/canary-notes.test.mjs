import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { canaryNotes, subjectEntry } from "./canary-notes.mjs";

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
const released = commit("feat(web): shipped in the previous canary");
commit("fix(web): scan faces in dim light (#12)");
commit("chore(release): faceid@0.2.1");
commit("feat(desktop): export attendance", {
  ".changeset/export.md": changeset("**Export:** Old draft.", "**Xuất:** Bản nháp."),
});
git("checkout", "-q", "-b", "feature");
commit("wip: child commit that must not appear");
git("checkout", "-q", "canary");
git(
  "merge",
  "--no-ff",
  "-q",
  "feature",
  "-m",
  "Merge pull request #48 from someone/feature\n\nfeat(sidebar): show the *blueprint* backdrop"
);
commit("Merge branch 'canary' into feature");
commit("update the readme", {
  ".changeset/export.md": changeset("**Export:** Download a class.", "**Xuất:** Tải một lớp."),
});

test("lists one item per first-parent commit after the previous release, newest first", async () => {
  expect(await canaryNotes(released, git, root)).toBe(
    [
      "## English",
      "",
      "- **Other:** Update the readme.",
      "- **Sidebar:** Show the \\*blueprint\\* backdrop.",
      "- **Export:** Download a class.",
      "- **Web app:** Scan faces in dim light.",
      "",
      "## Tiếng Việt",
      "",
      "- **Khác:** Update the readme.",
      "- **Thanh bên:** Show the \\*blueprint\\* backdrop.",
      "- **Xuất:** Tải một lớp.",
      "- **Ứng dụng web:** Scan faces in dim light.",
    ].join("\n")
  );
});

test("a canary with only release automation gets a maintenance note, not GitHub's", async () => {
  const before = git("rev-parse", "HEAD");
  commit("chore(release): faceid@0.3.0");
  const notes = await canaryNotes(before, git, root);

  expect(notes).toContain("- **Maintenance:** Internal updates with no visible changes.");
  expect(notes).toContain("## Tiếng Việt");
});

test("labels by scope, then type, and keeps punctuation", () => {
  expect(subjectEntry({ subject: "perf: start faster!", body: "" })).toEqual({
    en: "**Performance:** Start faster!",
    vi: "**Hiệu năng:** Start faster!",
  });
  expect(subjectEntry({ subject: "fix(face-worker): stop leaks", body: "" })?.en).toBe(
    "**Face worker:** Stop leaks."
  );
  expect(subjectEntry({ subject: "Version Packages", body: "" })).toBeUndefined();
});
