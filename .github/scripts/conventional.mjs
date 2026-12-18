import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const TYPES = new Set([
  "feat",
  "fix",
  "perf",
  "refactor",
  "build",
  "ci",
  "docs",
  "style",
  "test",
  "chore",
  "revert",
]);

const SUBJECT = /^([a-z]+)(?:\(([^()\s]+)\))?(!)?: (\S.*)$/;

// Git writes these subjects itself; autosquash prefixes vanish on rebase.
const GIT_SUBJECT = /^(Merge |(fixup|squash|amend)! )/;

/** Parses a Conventional Commits subject, or returns null when it does not match. */
export function parseSubject(subject) {
  const match = SUBJECT.exec(subject);
  if (!match || !TYPES.has(match[1])) return null;

  return {
    type: match[1],
    scope: match[2] ?? null,
    description: match[4],
    breaking: match[3] === "!",
  };
}

/** Returns the subject of a commit message file as git keeps it: the first non-comment line. */
export function messageSubject(message) {
  return message.split(/\r?\n/).find((line) => line.trim() && !line.startsWith("#")) ?? "";
}

function commitSubjects(range) {
  const log = execFileSync("git", ["log", "--no-merges", "--format=%h %s", range], {
    encoding: "utf8",
  });
  return log.split("\n").filter(Boolean);
}

function subjectsToCheck([mode, value]) {
  if (mode === "--file") {
    const subject = messageSubject(readFileSync(value, "utf8"));
    return GIT_SUBJECT.test(subject) ? [] : [{ label: "commit message", subject }];
  }

  if (mode === "--title") {
    return [{ label: "PR title", subject: process.env.PR_TITLE ?? "" }];
  }

  if (mode === "--range") {
    return commitSubjects(value).map((line) => ({
      label: `commit ${line.slice(0, line.indexOf(" "))}`,
      subject: line.slice(line.indexOf(" ") + 1),
    }));
  }

  throw new Error("Usage: conventional.mjs --file <path> | --title | --range <base>..<head>");
}

if (import.meta.main) {
  const failures = subjectsToCheck(process.argv.slice(2)).filter(
    ({ subject }) => !parseSubject(subject)
  );

  for (const { label, subject } of failures) {
    console.error(`${label}: ${JSON.stringify(subject)} is not a Conventional Commits subject.`);
  }

  if (failures.length) {
    console.error(`Use "type(scope)!: description" with type one of ${[...TYPES].join(", ")}.`);
    process.exit(1);
  }
}
