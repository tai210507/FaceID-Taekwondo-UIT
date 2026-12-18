import { readChangesets } from "@changesets/read";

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

/** Reads one pair of release notes per desktop changeset in Changesets order. */
export async function readReleaseEntries(root = ".") {
  const changesets = await readChangesets(root);
  return changesets
    .filter(({ releases }) => releases.some(({ name }) => name === "faceid"))
    .map(({ id, summary }) => {
      const file = `.changeset/${id}.md`;
      const lines = summary.split(/\r?\n\s*\r?\n/);
      if (lines.length > 2) throw new Error(`${file} must contain exactly one EN and VI pair.`);

      return { en: entry(lines[0], "EN", file), vi: entry(lines[1], "VI", file) };
    });
}

/** Builds both language sections from the same ordered entries for the update manifest. */
export async function releaseNotes(root = ".") {
  const entries = await readReleaseEntries(root);
  if (!entries.length) return undefined;

  const section = (heading, locale) =>
    [`## ${heading}`, "", ...entries.map((item) => `- ${item[locale]}`)].join("\n");

  return `${section("English", "en")}\n\n${section("Tiếng Việt", "vi")}`;
}

if (import.meta.main) {
  await readReleaseEntries();
}
