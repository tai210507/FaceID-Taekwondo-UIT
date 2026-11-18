import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TAG = /^faceid@(\d+)\.(\d+)\.(\d+)(?:-nightly\.(\d+))?$/;

const compareNightly = (a, b) =>
  a.base[0] - b.base[0] || a.base[1] - b.base[1] || a.base[2] - b.base[2] || a.n - b.n;

/**
 * @param {{ channel: "nightly" | "stable", packageVersion: string, tags: { name: string, sha: string }[], headSha: string }} input
 * @returns {{ version: string, tag: string, sha: string, fileVersion: string, prerelease: boolean, nightlyTag?: string }}
 */
export function planRelease({ channel, packageVersion, tags, headSha }) {
  const stables = new Set();
  const nightlies = [];
  for (const { name, sha } of tags) {
    const m = TAG.exec(name);
    if (!m) continue;
    const base = m.slice(1, 4).map(Number);
    if (m[4] === undefined) stables.add(base.join("."));
    else nightlies.push({ name, sha, base, n: Number(m[4]) });
  }
  const latest = nightlies.sort(compareNightly).at(-1);

  if (channel === "stable") {
    if (!latest) throw new Error("No nightly to promote: there is no faceid@*-nightly.* tag");
    const version = latest.base.join(".");
    return {
      version,
      tag: `faceid@${version}`,
      sha: latest.sha,
      fileVersion: `${version}.0`,
      prerelease: false,
      nightlyTag: latest.name,
    };
  }
  if (channel !== "nightly") {
    throw new Error(`Unknown channel "${channel}", expected nightly or stable`);
  }

  // The workflow then skips this nightly, or builds only its missing installers.
  if (latest?.sha === headSha) {
    const version = `${latest.base.join(".")}-nightly.${latest.n}`;
    return {
      version,
      tag: latest.name,
      sha: headSha,
      fileVersion: `${latest.base.join(".")}.${latest.n}`,
      prerelease: true,
    };
  }

  const base = packageVersion.split(".").map(Number);
  if (base.length !== 3 || base.some((part) => !Number.isInteger(part))) {
    throw new Error(`package.json version "${packageVersion}" is not x.y.z`);
  }
  while (stables.has(base.join("."))) base[2] += 1;
  const n =
    1 +
    Math.max(0, ...nightlies.filter((t) => t.base.join(".") === base.join(".")).map((t) => t.n));
  const version = `${base.join(".")}-nightly.${n}`;
  return {
    version,
    tag: `faceid@${version}`,
    sha: headSha,
    fileVersion: `${base.join(".")}.${n}`,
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

  // Pending changesets decide the next nightly's base version. Stable versions at the nightly's commit below.
  if (channel === "nightly") changesetVersion();
  const plan = planRelease({
    channel,
    packageVersion: JSON.parse(readFileSync("apps/desktop/package.json", "utf8")).version,
    tags: parseLsRemote(git("ls-remote", "--tags", "origin", "refs/tags/faceid@*")),
    headSha: git("rev-parse", "HEAD"),
  });
  const outputs = {
    version: plan.version,
    tag: plan.tag,
    sha: plan.sha,
    file_version: plan.fileVersion,
    prerelease: String(plan.prerelease),
  };
  if (plan.nightlyTag) {
    outputs.nightly_tag = plan.nightlyTag;
    git("checkout", "--detach", plan.sha);
    changesetVersion();
    const notes = changelogSection(readFileSync("apps/desktop/CHANGELOG.md", "utf8"), plan.version);
    if (notes) {
      outputs.notes_file = join(process.env.RUNNER_TEMP ?? ".", "release-notes.md");
      writeFileSync(outputs.notes_file, `${notes}\n`);
    }
  }
  const text = Object.entries(outputs)
    .map(([key, value]) => `${key}=${value}\n`)
    .join("");
  console.log(text.trimEnd());
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, text);
}
