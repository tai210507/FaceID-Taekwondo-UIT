import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canaryNotes } from "./canary-notes.mjs";
import { releaseNotes } from "./check-changesets.mjs";

const TAG = /^faceid@(\d+)\.(\d+)\.(\d+)(?:-(?:canary|nightly)\.(\d+))?$/;

const comparePrerelease = (a, b) =>
  a.base[0] - b.base[0] || a.base[1] - b.base[1] || a.base[2] - b.base[2] || a.n - b.n;

// n is undefined for a stable tag.
function parseTags(tags) {
  return tags.flatMap(({ name, sha }) => {
    const m = TAG.exec(name);
    if (!m) return [];
    return [{ name, sha, base: m.slice(1, 4).map(Number), n: m[4] && Number(m[4]) }];
  });
}

/**
 * The newest canary or nightly tag reachable from HEAD that is not on HEAD itself, so a rerun keeps the same range.
 * Falls back to the newest reachable stable tag, then to undefined for the whole history.
 * @param {{ name: string, sha: string }[]} tags
 * @param {string} headSha
 * @param {(sha: string) => boolean} isAncestor
 */
export function previousRelease(tags, headSha, isAncestor) {
  const earlier = parseTags(tags).filter((tag) => tag.sha !== headSha);
  const newest = (list) => list.sort(comparePrerelease).findLast((tag) => isAncestor(tag.sha));

  return (
    newest(earlier.filter((tag) => tag.n !== undefined)) ??
    newest(earlier.filter((tag) => tag.n === undefined))
  );
}

/**
 * @param {{ channel: "canary" | "stable", packageVersion: string, tags: { name: string, sha: string }[], headSha: string }} input
 * @returns {{ version: string, tag: string, sha: string, prerelease: boolean, canaryTag?: string }}
 */
export function planRelease({ channel, packageVersion, tags, headSha }) {
  const parsed = parseTags(tags);
  const stables = new Set(parsed.filter((t) => t.n === undefined).map((t) => t.base.join(".")));
  const canaries = parsed.filter((t) => t.n !== undefined);
  const latest = canaries.sort(comparePrerelease).at(-1);

  if (channel === "stable") {
    if (!latest) throw new Error("No canary to promote: there is no faceid@*-canary.* tag");
    const version = latest.base.join(".");
    return {
      version,
      tag: `faceid@${version}`,
      sha: latest.sha,
      prerelease: false,
      canaryTag: latest.name,
    };
  }
  if (channel !== "canary") {
    throw new Error(`Unknown channel "${channel}", expected canary or stable`);
  }

  // The workflow then skips this canary, or builds only its missing installers.
  if (latest?.sha === headSha) {
    return {
      version: latest.name.replace(/^faceid@/, ""),
      tag: latest.name,
      sha: headSha,
      prerelease: true,
    };
  }

  const base = packageVersion.split(".").map(Number);
  if (base.length !== 3 || base.some((part) => !Number.isInteger(part))) {
    throw new Error(`package.json version "${packageVersion}" is not x.y.z`);
  }
  while (stables.has(base.join("."))) base[2] += 1;
  const n =
    1 + Math.max(0, ...canaries.filter((t) => t.base.join(".") === base.join(".")).map((t) => t.n));
  const version = `${base.join(".")}-canary.${n}`;
  return {
    version,
    tag: `faceid@${version}`,
    sha: headSha,
    prerelease: true,
  };
}

/** Tags with the commit each points at, from `git ls-remote --tags` output. */
export function parseLsRemote(text) {
  const tags = new Map();
  for (const line of text.split("\n").filter(Boolean)) {
    const [sha, ref] = line.trim().split("\t");
    const name = ref.replace("refs/tags/", "");
    // ls-remote lists an annotated tag twice: the tag object, then its commit under "<name>^{}".
    if (name.endsWith("^{}")) tags.set(name.slice(0, -3), sha);
    else if (!tags.has(name)) tags.set(name, sha);
  }
  return [...tags].map(([name, sha]) => ({ name, sha }));
}

/** The body of the "## <version>" section of a changesets CHANGELOG.md, or undefined when it is missing or empty. */
export function changelogSection(markdown, version) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) return undefined;
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  const body = lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
  return body || undefined;
}

if (import.meta.main) {
  const channel = process.argv[2];
  const git = (...args) => {
    const { stdout, exitCode, stderr } = Bun.spawnSync(["git", ...args]);
    if (exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${stderr}`);
    return stdout.toString().trim();
  };
  const changesetVersion = () => {
    const { exitCode } = Bun.spawnSync(["bunx", "changeset", "version"], {
      stdio: ["inherit", "inherit", "inherit"],
    });
    if (exitCode !== 0) throw new Error("changeset version failed");
  };

  const tags = parseLsRemote(git("ls-remote", "--tags", "origin", "refs/tags/faceid@*"));
  const headSha = git("rev-parse", "HEAD");
  const isAncestor = (sha) =>
    Bun.spawnSync(["git", "merge-base", "--is-ancestor", sha, headSha]).exitCode === 0;

  // A canary lists the commits since the previous published release; Changesets then bumps the version.
  let notes;
  if (channel === "canary") {
    notes = await canaryNotes(previousRelease(tags, headSha, isAncestor)?.sha, git);
    changesetVersion();
  }
  const plan = planRelease({
    channel,
    packageVersion: JSON.parse(readFileSync("apps/desktop/package.json", "utf8")).version,
    tags,
    headSha,
  });
  const outputs = {
    version: plan.version,
    tag: plan.tag,
    sha: plan.sha,
    prerelease: String(plan.prerelease),
  };
  if (plan.canaryTag) {
    outputs.canary_tag = plan.canaryTag;
    git("checkout", "--detach", plan.sha);
    notes = await releaseNotes();
    changesetVersion();
    notes ??= changelogSection(readFileSync("apps/desktop/CHANGELOG.md", "utf8"), plan.version);
  }

  if (notes) {
    outputs.notes_file = join(process.env.RUNNER_TEMP ?? ".", "release-notes.md");
    writeFileSync(outputs.notes_file, `${notes}\n`);
  }

  const text = Object.entries(outputs)
    .map(([key, value]) => `${key}=${value}\n`)
    .join("");
  console.log(text.trimEnd());
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, text);
}
