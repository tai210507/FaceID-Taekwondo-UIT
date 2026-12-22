import { execFile, spawn } from "node:child_process";
import * as nodeFs from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";

import { app, shell } from "electron";

import { log } from "./log";
import { readPrepared, removeFolder } from "./prepare";
import swapTemplate from "./swap.cmd" with { type: "text" };

const { existsSync } = nodeFs;
const fs = (() => {
  try {
    return (createRequire(import.meta.url)("original-fs") as typeof nodeFs).promises;
  } catch {
    return nodeFs.promises;
  }
})();

const execFileAsync = promisify(execFile);

declare const FACEID_INSTALL_NAME: string;
declare const FACEID_UNINSTALL_GUID: string;

const SWAP_TRIES = "3000";
const UNINSTALL_ROOT = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall";

// Kept as a bare version string so older 0.2.x builds read the same file.
const pendingUpdatePath = () => join(app.getPath("userData"), "pending-update");

/** Records the target version before restart so the next launch can detect a failed swap. */
export function writePendingUpdate(version: string) {
  try {
    nodeFs.writeFileSync(pendingUpdatePath(), version);
  } catch (error) {
    log(`[updater] could not note the pending update: ${error}`);
  }
}

/** Removes the pending-update marker when a restart aborts before hand-off. */
export function clearPendingUpdate() {
  nodeFs.rmSync(pendingUpdatePath(), { force: true });
}

/** Consumes the pending-update marker and returns the version if the previous restart failed to apply it. */
export function takePendingUpdate(): string | null {
  try {
    const pending = nodeFs.readFileSync(pendingUpdatePath(), "utf8").trim();
    nodeFs.rmSync(pendingUpdatePath(), { force: true });
    if (!pending || pending === app.getVersion()) return null;
    log(`[updater] ${pending} did not install. Still on ${app.getVersion()}.`);
    return pending;
  } catch {
    return null;
  }
}

/** Spawns the detached cmd helper that swaps `nextDir` into `installDir` once this process exits. */
export async function swapInto(
  installDir: string,
  nextDir: string,
  asideDir: string,
  exeName: string
) {
  await removeFolder(asideDir);

  const userData = app.getPath("userData");
  const scriptPath = join(userData, "swap.cmd");
  const lockPath = join(userData, "swap.lock");
  // cmd.exe requires CRLF line endings for reliable label jumps.
  await fs.writeFile(scriptPath, swapTemplate.replace(/\r?\n/g, "\r\n"), "utf8");

  const comspec = process.env.ComSpec || "cmd.exe";
  await new Promise<void>((resolve, reject) => {
    const child = spawn(comspec, ["/d", "/v:on", "/s", "/c", '""!SWAP_SCRIPT!""'], {
      cwd: dirname(installDir),
      detached: true,
      windowsHide: true,
      windowsVerbatimArguments: true,
      stdio: "ignore",
      env: {
        ...process.env,
        SWAP_SCRIPT: scriptPath,
        SWAP_INSTALL: basename(installDir),
        SWAP_NEXT: basename(nextDir),
        SWAP_ASIDE: basename(asideDir),
        SWAP_EXE: exeName,
        SWAP_LOCK: lockPath,
        SWAP_TRIES,
      },
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

function repairShortcut(installDir: string, exeName: string) {
  const appData = process.env.APPDATA;
  if (!appData) return;

  const shortcut = join(
    appData,
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    `${FACEID_INSTALL_NAME}.lnk`
  );
  if (!existsSync(shortcut)) return;

  const target = join(installDir, exeName);
  try {
    const existing = shell.readShortcutLink(shortcut);
    shell.writeShortcutLink(shortcut, "update", {
      ...existing,
      target,
      icon: target,
      iconIndex: 0,
    });
  } catch (error) {
    log(`[swap] could not repair shortcut: ${error}`);
  }
}

/**
 * If a crash happened mid-swap and Windows started the app from a `.ready-*` sibling folder,
 * repairs the shortcut and moves the build back (or launches the real install), then quits.
 */
export async function recoverFromReadyFolder(): Promise<boolean> {
  if (process.platform !== "win32") return false;

  const currentDir = dirname(process.execPath);
  const match = /^(.+)\.ready-(.+)$/.exec(basename(currentDir));
  if (!match?.[1]) return false;

  const installDir = join(dirname(currentDir), match[1]);
  const exeName = basename(process.execPath);
  repairShortcut(installDir, exeName);

  const targetExe = join(installDir, exeName);
  if (existsSync(targetExe)) {
    const child = spawn(targetExe, [], { cwd: homedir(), detached: true, stdio: "ignore" });
    child.unref();
    app.exit(0);
    return true;
  }

  try {
    await swapInto(installDir, currentDir, `${installDir}.aside-${process.pid}`, exeName);
  } catch (error) {
    log(`[swap] recovery swap failed: ${error}`);
    return false;
  }

  app.exit(0);
  return true;
}

async function estimateSizeKb(installDir: string) {
  const manifest = await readPrepared(installDir);
  if (manifest) {
    const bytes = manifest.files.reduce((sum, [, size]) => sum + size, 0);
    return Math.max(1, Math.round(bytes / 1024));
  }

  let bytes = 0;
  for (const entry of await fs.readdir(installDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    bytes += (await fs.stat(join(entry.parentPath, entry.name))).size;
  }
  return Math.max(1, Math.round(bytes / 1024));
}

/** Updates Windows Uninstall metadata after a folder swap so Settings > Apps shows the running version. */
export async function syncRegistryMetadata(installDir: string, version: string) {
  if (process.platform !== "win32") return;

  const key = `${UNINSTALL_ROOT}\\${FACEID_UNINSTALL_GUID}`;
  try {
    const { stdout } = await execFileAsync("reg.exe", ["query", key, "/v", "DisplayVersion"], {
      windowsHide: true,
    });
    if (stdout.trim().endsWith(` ${version}`)) return;
  } catch {
    return;
  }

  try {
    const sizeKb = await estimateSizeKb(installDir);
    const displayName = `${FACEID_INSTALL_NAME} ${version}`;
    await Promise.all([
      execFileAsync(
        "reg.exe",
        ["add", key, "/v", "DisplayName", "/t", "REG_SZ", "/d", displayName, "/f"],
        { windowsHide: true }
      ),
      execFileAsync(
        "reg.exe",
        ["add", key, "/v", "DisplayVersion", "/t", "REG_SZ", "/d", version, "/f"],
        { windowsHide: true }
      ),
      execFileAsync(
        "reg.exe",
        ["add", key, "/v", "EstimatedSize", "/t", "REG_DWORD", "/d", String(sizeKb), "/f"],
        { windowsHide: true }
      ),
    ]);
  } catch (error) {
    log(`[swap] could not update uninstall registry: ${error}`);
  }
}
