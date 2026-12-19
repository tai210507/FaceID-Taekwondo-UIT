import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const desktop = "apps/desktop/package.json";
const inputs = [
  "apps",
  "packages",
  "package.json",
  "bun.lock",
  "bunfig.toml",
  "tsconfig.json",
  "vite.config.ts",
];

/** Compares build inputs with the last reachable published canary, including tags on HEAD. */
export function hasCanaryChanges(cwd = ".", head = "HEAD") {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const tags = git("tag", "--merged", head, "--sort=-version:refname", "--list", "faceid@*").split(
    "\n"
  );
  const base =
    tags.find((tag) => /^faceid@\d+\.\d+\.\d+-(canary|nightly)\.\d+$/.test(tag)) ??
    tags.find((tag) => /^faceid@\d+\.\d+\.\d+$/.test(tag));
  if (!base) return true;

  const paths = git("diff", "--name-only", "--no-renames", "-z", base, head, "--", ...inputs).split(
    "\0"
  );
  const testOrDoc = /(?:^|\/)(?:__tests__|tests|docs)\/|\.(?:test|spec)\.[^/]+$|\.md$/i;
  if (paths.some((path) => path && path !== desktop && !testOrDoc.test(path))) return true;
  if (!paths.includes(desktop)) return false;

  // Stable promotion writes the version back to canary after publishing.
  const manifest = (ref) => {
    const { version: _version, ...rest } = JSON.parse(git("show", ref + ":" + desktop));
    return rest;
  };
  return !isDeepStrictEqual(manifest(base), manifest(head));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const changed = hasCanaryChanges();
  console.log(
    changed ? "Canary build inputs changed." : "No new canary build inputs. Skipping release."
  );
  appendFileSync(process.env.GITHUB_OUTPUT, "changed=" + changed + "\n");
}
