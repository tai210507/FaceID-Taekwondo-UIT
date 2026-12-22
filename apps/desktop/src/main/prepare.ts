import { execFile, spawn } from "node:child_process";
import * as nodeFs from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import type { Channel } from "./installer-url";
import { readInstaller } from "./nsis-blocks";

// Electron's own fs treats app.asar as a folder, which breaks its size, flush and removal.
const realFs = (() => {
  try {
    return (createRequire(import.meta.url)("original-fs") as typeof nodeFs).promises;
  } catch {
    return nodeFs.promises;
  }
})();

const { copyFile, mkdir, open, readdir, readFile, rename, rm, stat, statfs, writeFile } = realFs;

const MARKER = "prepared.json";
const SPACE_MARGIN = 200 * 1024 * 1024;
const READY_TAG = ".ready-";
const PARTIAL_TAG = ".partial-";

type FileEntry = [path: string, size: number];

/** Manifest written last into a prepared build folder so its completeness can be checked before swapping. */
export type PreparedBuild = { version: string; sha512: string; exe: string; files: FileEntry[] };

export type PrepareOptions = {
  installer: string;
  sha512: string;
  version: string;
  installDir: string;
  exeName: string;
  sevenZip: string;
  signal?: AbortSignal;
};

/** Derives the release channel from a semver string. Canary builds always end in `-canary.N`. */
export const channelOf = (version: string): Channel =>
  /-canary\.\d+$/.test(version) ? "canary" : "stable";

/** Sibling folder next to `installDir` that holds a ready-to-swap build of `version`. */
export const readyDir = (installDir: string, version: string) =>
  `${installDir}${READY_TAG}${version}`;

function parseVersion(version: string) {
  const [core = "0.0.0", pre] = version.split("-");
  const [major = 0, minor = 0, patch = 0] = core.split(".").map(Number);
  const canary = pre ? Number(pre.split(".")[1] ?? 0) : null;
  return { major, minor, patch, canary };
}

/** Positive when `a` is newer than `b`, negative when older, zero when equal. Stable beats canary of the same core. */
export function compareVersions(a: string, b: string) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  if (left.canary === right.canary) return 0;
  if (left.canary === null) return 1;
  if (right.canary === null) return -1;
  return left.canary - right.canary;
}

/** Removes a build folder with retries for transient Defender or indexer handles. */
export async function removeFolder(path: string) {
  await rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// Retries for up to 5 s because Defender or Search can hold a newly written file briefly.
async function renameWhenFree(from: string, to: string) {
  for (let tries = 0; ; tries++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (tries >= 50 || !["EPERM", "EACCES", "EBUSY"].includes(code)) throw error;
      await sleep(100);
    }
  }
}

// Normal priority on purpose: idle priority stretched unpack up to 6x without helping camera inference.
function run7za(sevenZip: string, args: string[], signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(sevenZip, args, {
      windowsHide: true,
      signal,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let errors = "";
    child.stderr.setEncoding("utf8").on("data", (text: string) => {
      errors += text;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`7za exited with ${code}: ${errors.trim().slice(0, 500)}`));
    });
  });
}

async function listFiles(root: string, flush: boolean) {
  const files: FileEntry[] = [];
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name === MARKER) continue;
    const path = join(entry.parentPath, entry.name);
    if (!flush) {
      files.push([path.slice(root.length + 1), (await stat(path)).size]);
      continue;
    }

    const file = await open(path, "r+");
    try {
      await file.sync();
      files.push([path.slice(root.length + 1), (await file.stat()).size]);
    } finally {
      await file.close();
    }
  }

  return files;
}

async function writeMarker(root: string, build: PreparedBuild) {
  const marker = await open(join(root, MARKER), "w");
  try {
    await marker.writeFile(JSON.stringify(build));
    await marker.sync();
  } finally {
    await marker.close();
  }
}

/** Returns the manifest at `target` if every listed file exists with its recorded size, else null. */
export async function readPrepared(target: string, sha512?: string): Promise<PreparedBuild | null> {
  try {
    const build = JSON.parse(await readFile(join(target, MARKER), "utf8")) as PreparedBuild;
    if (sha512 && build.sha512 !== sha512) return null;
    if (!Array.isArray(build.files) || build.files.length === 0) return null;

    const sizes = await Promise.all(build.files.map(([path]) => stat(join(target, path))));
    return sizes.every(({ size }, i) => size === build.files[i]?.[1]) ? build : null;
  } catch {
    return null;
  }
}

/** Writes `prepared.json` into a running NSIS install that lacks one, so it stays valid as a kept build. */
export async function markInstalled(installDir: string, version: string, exeName: string) {
  if (await readPrepared(installDir)) return;
  const files = await listFiles(installDir, false);
  await writeMarker(installDir, { version, sha512: "", exe: exeName, files });
}

// dlopen maps each DLL and rejects it because none is a Node addon; mapping is what triggers Defender's scan.
const LOAD_DLLS = `
for (const name of require("node:fs").readdirSync(process.argv[1])) {
  if (!name.endsWith(".dll")) continue;
  try { process.dlopen({ exports: {} }, require("node:path").join(process.argv[1], name)); } catch {}
}`;

// CreateProcess blocks while Defender scans a new exe; a second copy of the already-scanned running exe calls it.
const START_NEW_EXE = `
const [exe, root, script] = process.argv.slice(1);
require("node:child_process").execFileSync(exe, ["-e", script, root], { stdio: "ignore", windowsHide: true });`;

async function warmUp(root: string, exeName: string, signal?: AbortSignal) {
  await promisify(execFile)(
    process.execPath,
    ["-e", START_NEW_EXE, join(root, exeName), root, LOAD_DLLS],
    {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      timeout: 60_000,
      windowsHide: true,
      signal,
    }
  );
}

/** Unpacks a verified NSIS installer into a sibling `.ready-<version>` folder without running it. */
export async function prepareBuild(options: PrepareOptions): Promise<PreparedBuild> {
  const { installer, sha512, version, installDir, exeName, sevenZip, signal } = options;
  const target = readyDir(installDir, version);
  const existing = await readPrepared(target, sha512);
  if (existing) return existing;

  const { uninstaller } = await readInstaller(installer);
  const parent = dirname(installDir);
  await mkdir(parent, { recursive: true });

  // The unpacked tree is about 2.7x the installer size.
  const { bavail, bsize } = await statfs(parent);
  const needed = (await stat(installer)).size * 3 + SPACE_MARGIN;
  if (bavail * bsize < needed) throw new Error("Not enough disk space to prepare the build");

  const partial = `${installDir}${PARTIAL_TAG}${version}-${process.pid}-${Date.now()}`;
  try {
    await run7za(sevenZip, ["x", "-y", "-bso0", "-bsp0", `-o${partial}`, installer], signal);
    // NSIS writes these two files outside the 7z payload.
    await writeFile(join(partial, `Uninstall ${exeName}`), uninstaller);
    await copyFile(
      join(partial, "resources/assets/icon.ico"),
      join(partial, "uninstallerIcon.ico")
    );
    await stat(join(partial, "resources/app.asar"));
    await warmUp(partial, exeName, signal);

    const build: PreparedBuild = {
      version,
      sha512,
      exe: exeName,
      files: await listFiles(partial, true),
    };
    await writeMarker(partial, build);
    signal?.throwIfAborted();

    await removeFolder(target);
    await renameWhenFree(partial, target);
    return build;
  } catch (error) {
    await removeFolder(partial).catch(() => {});
    throw error;
  }
}

async function listSiblings(installDir: string) {
  const parent = dirname(installDir);
  const base = basename(installDir);
  const readyPrefix = `${base}${READY_TAG}`;
  const partialPrefix = `${base}${PARTIAL_TAG}`;
  const names = await readdir(parent).catch(() => []);

  const ready: { version: string; path: string }[] = [];
  const partials: string[] = [];
  for (const name of names) {
    if (name.startsWith(readyPrefix)) {
      ready.push({ version: name.slice(readyPrefix.length), path: join(parent, name) });
    } else if (name.startsWith(partialPrefix)) {
      partials.push(join(parent, name));
    }
  }

  return { ready, partials };
}

/** Returns the newest valid kept version for the other channel, or null if none is ready. */
export async function findKept(installDir: string, runningChannel: Channel) {
  const { ready } = await listSiblings(installDir);
  const candidates = ready
    .filter(({ version }) => channelOf(version) !== runningChannel)
    .toSorted((a, b) => compareVersions(b.version, a.version));

  for (const item of candidates) {
    if (await readPrepared(item.path)) return item.version;
  }

  return null;
}

/** Deletes half-written folders and stale ready builds, keeping only the newest other channel and newer same channel. */
export async function pruneBuilds(
  installDir: string,
  runningVersion: string,
  runningChannel: Channel,
  failedVersion: string | null
) {
  const { ready, partials } = await listSiblings(installDir);
  await Promise.all(partials.map((path) => removeFolder(path).catch(() => {})));

  const keptByChannel = new Set<Channel>();
  const sorted = ready.toSorted((a, b) => compareVersions(b.version, a.version));

  for (const item of sorted) {
    const itemChannel = channelOf(item.version);
    const wanted =
      item.version !== failedVersion &&
      !keptByChannel.has(itemChannel) &&
      (itemChannel !== runningChannel || compareVersions(item.version, runningVersion) > 0);

    if (wanted && (await readPrepared(item.path))) {
      keptByChannel.add(itemChannel);
      continue;
    }

    await removeFolder(item.path).catch(() => {});
  }
}
