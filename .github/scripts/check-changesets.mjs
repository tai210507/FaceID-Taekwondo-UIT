import { readChangesets } from "@changesets/read";
import { execFileSync } from "node:child_process";
import { parseSubject } from "./conventional.mjs";

const ENTRY = /^\*\*([^*:\r\n]+):\*\* (\S.*)$/;

function entry(line, language, file) {
  const prefix = language + ": ";
  const text = line?.startsWith(prefix) ? line.slice(prefix.length) : "";
  const match = ENTRY.exec(text);

  if (!match || !match[1].trim() || match[1].trim() !== match[1]) {
    throw new Error(
      `${file} must include "${prefix}**Title:** Description." on one line. See .changeset/README.md.`
    );
  }

  return text;
}

/** Parses one changeset summary into its EN and VI entries, or throws naming the file. */
function parseSummary(summary, file) {
  const lines = summary.split(/\r?\n\s*\r?\n/);
  if (lines.length > 2) throw new Error(`${file} must contain exactly one EN and VI pair.`);

  return { en: entry(lines[0], "EN", file), vi: entry(lines[1], "VI", file) };
}

/** Reads one pair of release notes per desktop changeset in Changesets order. */
export async function readReleaseEntries(root = ".") {
  const changesets = await readChangesets(root);
  return new Map(
    changesets
      .filter(({ releases }) => releases.some(({ name }) => name === "faceid"))
      .map(({ id, summary }) => {
        const file = `.changeset/${id}.md`;
        return [file, parseSummary(summary, file)];
      })
  );
}

/** Builds both language sections from the same ordered entries for the update manifest. */
export function formatReleaseNotes(entries) {
  const section = (heading, locale) =>
    [`## ${heading}`, "", ...entries.map((item) => `- ${item[locale]}`)].join("\n");

  return `${section("English", "en")}\n\n${section("Tiếng Việt", "vi")}`;
}

/** Returns files added in a release or PR, excluding edits to older notes. */
export function addedChangesets(range, root = ".") {
  const paths = execFileSync(
    "git",
    ["diff", "--name-only", "-z", "--diff-filter=A", range, "--", ".changeset"],
    { cwd: root, encoding: "utf8" }
  );
  return new Set(paths.split("\0").filter(Boolean));
}

/** Returns bilingual notes for both channels, limited to new files for canaries. */
export async function releaseNotes(root = ".", range) {
  const entries = await readReleaseEntries(root);
  const added = range && addedChangesets(range, root);
  const selected = [...entries]
    .filter(([file]) => !added || added.has(file))
    .map(([, note]) => note);
  if (selected.length) return formatReleaseNotes(selected);

  return formatReleaseNotes([
    {
      en: "**Maintenance:** Internal improvements with no user-facing changes.",
      vi: "**Bảo trì:** Cải tiến nội bộ, không có thay đổi đối với người dùng.",
    },
  ]);
}

/** Requires a new validated desktop note for feature, fix and performance PRs. */
export function checkPullRequest(title, exempt, entries, added) {
  const type = parseSubject(title)?.type;
  if (exempt || !["feat", "fix", "perf"].includes(type)) return;
  if ([...added].some((file) => entries.has(file))) return;

  throw new Error(
    type +
      " PRs require a new bilingual faceid Changeset. Run bunx changeset or use the no-release-note label for internal work. See .changeset/README.md."
  );
}

if (import.meta.main) {
  const entries = await readReleaseEntries();
  if (process.argv[2] === "--pr") {
    const { PR_TITLE, EXEMPT, BASE_SHA, HEAD_SHA } = process.env;
    checkPullRequest(
      PR_TITLE,
      EXEMPT === "true",
      entries,
      addedChangesets(BASE_SHA + "..." + HEAD_SHA)
    );
  }
}
