import {
  closeSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { app, shell } from "electron";
import electronUpdater from "electron-updater";

import { installerUrl, isChannel, type Channel } from "./installer-url";
import { log } from "./log";

const { autoUpdater } = electronUpdater;

// scripts/build.ts defines both. FACEID_UPDATES_URL is the channel's folder, such as https://faceid.tku.io.vn/canary.
declare const FACEID_CHANNEL: Channel | "dev";
declare const FACEID_UPDATES_URL: string;

/** apps/web/src/lib/updates.ts renders these. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "unpublished" }
  | { status: "available"; version: string }
  | { status: "downloading"; progress: number }
  | { status: "ready"; version: string }
  | { status: "error"; message: string };

export type AppInfo = { version: string; channel: string };

/** The other channel's installer, from the About dialog's switch. Windows downloads and runs it, so it reports progress. */
export type SwitchState =
  | { status: "idle" }
  | { status: "downloading"; progress: number }
  | { status: "starting" }
  | { status: "opened" }
  | { status: "error"; reason: "not-published" | "failed"; message: string };

export type UpdateAction =
  | "state"
  | "check"
  | "download"
  | "restart"
  | "switch-channel"
  | "cancel-switch";

/** What the page sends along with an action. The host validates every field. */
export type HostMessage = { channel?: unknown; dark?: unknown };

const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 10 * 60_000;
// Gives the installer a moment to open its window before this app quits, so its files are free to replace.
const QUIT_AFTER_LAUNCH_MS = 800;

class NotPublished extends Error {}

/** Streams to `<path>.part` and renames when complete, so a cut-short download is never run. */
async function downloadFile(
  url: string,
  path: string,
  signal: AbortSignal,
  onProgress: (percent: number) => void
) {
  const response = await fetch(url, { signal });
  if (response.status === 404) throw new NotPublished(`Not published yet: ${url}`);
  if (!response.ok || !response.body) throw new Error(`The server answered ${response.status}`);
  const total = Number(response.headers.get("content-length")) || 0;
  const part = `${path}.part`;
  const file = openSync(part, "w");
  let received = 0;
  let shown = -1;
  try {
    for await (const chunk of response.body) {
      writeSync(file, chunk);
      received += chunk.length;
      const percent = total ? Math.floor((received / total) * 100) : 0;
      if (percent !== shown) onProgress((shown = percent));
    }
  } catch (error) {
    closeSync(file);
    rmSync(part, { force: true });
    throw error;
  }
  closeSync(file);
  if (total && received !== total) {
    rmSync(part, { force: true });
    throw new Error("The download was cut short");
  }
  renameSync(part, path);
}

// The version staff chose to restart into. The next launch compares it with its own version.
const pendingUpdatePath = () => join(app.getPath("userData"), "pending-update");

/** An error state when the last restart did not install its update, so staff know to try again. */
function notInstalled(): UpdateState | null {
  let pending: string;
  try {
    pending = readFileSync(pendingUpdatePath(), "utf8");
    rmSync(pendingUpdatePath(), { force: true });
  } catch {
    return null;
  }

  if (pending === app.getVersion()) return null;
  log(`[updater] ${pending} did not install. Still on ${app.getVersion()}.`);
  return { status: "error", message: `Version ${pending} did not install. Try the update again.` };
}

// electron-updater's messages go on to the stack and the response headers. The "error" event logs all of it.
function errorMessage(error: unknown) {
  const [firstLine = ""] = (error instanceof Error ? error.message : String(error)).split("\n");
  return firstLine;
}

/** The state after a failed check. A channel with no manifest yet has no release, which is not a failure. */
const checkFailed = (error: unknown): UpdateState =>
  (error as { code?: unknown } | null)?.code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND"
    ? { status: "unpublished" }
    : { status: "error", message: errorMessage(error) };

/**
 * Checks for updates on a timer and runs the page's update actions. It never downloads or restarts on its own,
 * because staff may be in the middle of taking attendance. `push` receives every state change.
 */
export function startUpdates(
  push: (updates: { app: AppInfo; update: UpdateState; switching: SwitchState }) => void,
  beforeRestart: () => void
): Record<UpdateAction, (message: HostMessage) => unknown> {
  const channel = FACEID_CHANNEL;
  const info = { version: app.getVersion(), channel };
  let state: UpdateState = notInstalled() ?? { status: "idle" };
  let switching: SwitchState = { status: "idle" };
  let abortSwitch: AbortController | null = null;
  const set = (next: UpdateState) => {
    state = next;
    push({ app: info, update: state, switching });
  };
  const setSwitching = (next: SwitchState) => {
    switching = next;
    push({ app: info, update: state, switching });
  };

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  // Windows and macOS manifests carry no CPU in their name, so arm64 builds publish their own (scripts/build.ts).
  if (process.arch === "arm64" && process.platform !== "linux") {
    autoUpdater.channel = "latest-arm64";
    autoUpdater.allowDowngrade = false;
  }

  async function check(manual: boolean) {
    if (channel === "dev" || ["checking", "downloading", "ready"].includes(state.status)) return;
    const before = state;
    if (manual) set({ status: "checking" });
    const started = state;
    let after: UpdateState;
    try {
      const result = await autoUpdater.checkForUpdates();
      after = result?.isUpdateAvailable
        ? { status: "available", version: result.updateInfo.version }
        : { status: "idle" };
    } catch (error) {
      after = checkFailed(error);
    }
    // Another action, such as a download, took over while the check ran.
    if (state !== started) return;
    // A failed background check, such as when the club is offline, keeps quiet. The next poll tries again.
    set(after.status === "error" && !manual ? before : after);
  }

  async function download() {
    if (channel === "dev" || (state.status !== "available" && state.status !== "error")) return;
    // An unsigned macOS app cannot replace itself, so staff get the new disk image in the browser.
    if (process.platform === "darwin") {
      // A retry after a failed check has to find the update before there is a disk image to open.
      if (state.status === "error") return check(true);
      try {
        await shell.openExternal(installerUrl(FACEID_UPDATES_URL, channel, "darwin", process.arch));
      } catch (error) {
        set({ status: "error", message: errorMessage(error) });
      }
      return;
    }

    set({ status: "downloading", progress: 0 });
    try {
      // A retry after a failed check has nothing to download yet, so check first every time.
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable) {
        set({ status: "idle" });
        return;
      }
      await autoUpdater.downloadUpdate();
      set({ status: "ready", version: result.updateInfo.version });
    } catch (error) {
      set(checkFailed(error));
    }
  }

  function restart() {
    if (state.status !== "ready") return;
    // Silent install, then relaunch. Staff already chose to restart, so the installer's pages add nothing.
    // Only the AppImage starts the new version before this one quits. Elsewhere a failed hand-off keeps the app serving.
    if (process.platform === "linux") beforeRestart();
    try {
      writeFileSync(pendingUpdatePath(), state.version);
    } catch (error) {
      log(`[updater] could not note the pending update: ${error}`);
    }
    autoUpdater.quitAndInstall(true, true);
  }

  async function switchChannel(target: unknown) {
    if (
      channel === "dev" ||
      !isChannel(target) ||
      target === channel ||
      switching.status === "downloading"
    ) {
      return;
    }
    const abort = (abortSwitch = new AbortController());
    try {
      const url = installerUrl(FACEID_UPDATES_URL, target, process.platform, process.arch);
      if (process.platform !== "win32") {
        await shell.openExternal(url);
        setSwitching({ status: "opened" });
        return;
      }
      setSwitching({ status: "downloading", progress: 0 });
      const installer = join(tmpdir(), `Taekwondo-UIT-Face-ID-Setup-${target}.exe`);
      await downloadFile(url, installer, abort.signal, (progress) =>
        setSwitching({ status: "downloading", progress })
      );
      // Normal installer UI, not /S, so staff see what replaces this install.
      const failure = await shell.openPath(installer);
      if (failure) throw new Error(`Could not start the installer: ${failure}`);
      setSwitching({ status: "starting" });
      setTimeout(() => app.quit(), QUIT_AFTER_LAUNCH_MS);
    } catch (error) {
      log(`[updater] switch to ${target} failed: ${error}`);
      setSwitching(
        abort.signal.aborted
          ? { status: "idle" }
          : {
              status: "error",
              reason: error instanceof NotPublished ? "not-published" : "failed",
              message: errorMessage(error),
            }
      );
    }
  }

  autoUpdater.on("download-progress", ({ percent }) => {
    const progress = Math.floor(percent);
    if (state.status === "downloading" && state.progress !== progress) {
      set({ status: "downloading", progress });
    }
  });
  // quitAndInstall reports a failed hand-off to the installer only here.
  autoUpdater.on("error", (error) => {
    log(`[updater] ${errorMessage(error)}`);
    if (state.status === "ready") set({ status: "error", message: errorMessage(error) });
  });

  if (channel !== "dev") {
    setTimeout(() => {
      void check(false);
      setInterval(() => void check(false), CHECK_EVERY_MS);
    }, FIRST_CHECK_MS);
  }

  return {
    state: () => push({ app: info, update: state, switching }),
    check: () => check(true),
    download,
    restart,
    "switch-channel": ({ channel: target }) => switchChannel(target),
    "cancel-switch": () => abortSwitch?.abort(),
  };
}
