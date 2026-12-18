import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { app, shell } from "electron";
import electronUpdater, { CancellationToken } from "electron-updater";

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
  | { status: "available"; version: string; releaseNotes?: string }
  | { status: "downloading"; progress: number; version?: string; releaseNotes?: string }
  | { status: "ready"; version: string; releaseNotes?: string }
  | { status: "error"; message: string };

export type AppInfo = { version: string; channel: string };

/** The About dialog's switch to the other channel. Windows updates in place to it, so it reports progress. */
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

function setFeed(url: string) {
  // R2 serves one byte range per request.
  autoUpdater.setFeedURL({ provider: "generic", url, useMultipleRangeRequest: false });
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

const isUnpublished = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND";

/** The state after a failed check. An unpublished channel is not a failure. */
const checkFailed = (error: unknown): UpdateState =>
  isUnpublished(error)
    ? { status: "unpublished" }
    : { status: "error", message: errorMessage(error) };

function offered({ version, releaseNotes }: { version: string; releaseNotes?: unknown }) {
  if (typeof releaseNotes !== "string" || !releaseNotes.trim()) return { version };

  return { version, releaseNotes };
}

function install(version: string) {
  try {
    writeFileSync(pendingUpdatePath(), version);
  } catch (error) {
    log(`[updater] could not note the pending update: ${error}`);
  }
  autoUpdater.quitAndInstall(true, true);
}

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
  let cancelSwitch: CancellationToken | null = null;
  const set = (next: UpdateState) => {
    state = next;
    push({ app: info, update: state, switching });
  };
  const setSwitching = (next: SwitchState) => {
    switching = next;
    push({ app: info, update: state, switching });
  };

  // electron-updater keeps one feed and one downloaded file, so polls, manual updates and switches take turns.
  const busy = () =>
    state.status === "checking" ||
    state.status === "downloading" ||
    switching.status === "downloading" ||
    switching.status === "starting";

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  // Windows and macOS manifests carry no CPU in their name, so arm64 builds publish their own (scripts/build.ts).
  // Setting the channel allows downgrades, which only a channel switch may do.
  if (process.arch === "arm64" && process.platform !== "linux") {
    autoUpdater.channel = "latest-arm64";
    autoUpdater.allowDowngrade = false;
  }

  async function check(manual: boolean) {
    if (channel === "dev" || busy() || state.status === "ready") return;
    const before = state;
    set({ status: "checking" });
    try {
      const result = await autoUpdater.checkForUpdates();
      set(
        result?.isUpdateAvailable
          ? { status: "available", ...offered(result.updateInfo) }
          : { status: "idle" }
      );
    } catch (error) {
      const after = checkFailed(error);
      // A failed background check, such as when the club is offline, keeps quiet. The next poll tries again.
      set(after.status === "error" && !manual ? before : after);
    }
  }

  async function download() {
    if (channel === "dev" || busy()) return;
    if (state.status !== "available" && state.status !== "error") return;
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

    const known = state.status === "available" ? offered(state) : undefined;
    set({ status: "downloading", progress: 0, ...known });
    try {
      // A retry after a failed check has nothing to download yet, so check first every time.
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable) {
        set({ status: "idle" });
        return;
      }

      const update = offered(result.updateInfo);
      if (known?.version !== update.version || known.releaseNotes !== update.releaseNotes) {
        set({ status: "downloading", progress: 0, ...update });
      }
      await autoUpdater.downloadUpdate();
      set({ status: "ready", ...update });
    } catch (error) {
      set(checkFailed(error));
    }
  }

  function restart() {
    if (busy() || state.status !== "ready") return;
    // Only the AppImage starts the new version before this one quits. Elsewhere a failed hand-off keeps the app serving.
    if (process.platform === "linux") beforeRestart();
    install(state.version);
  }

  async function switchInPlace(target: Channel) {
    const cancel = new CancellationToken();
    cancelSwitch = cancel;
    setSwitching({ status: "downloading", progress: 0 });
    try {
      if (!FACEID_UPDATES_URL) throw new Error("This build has no update server");
      setFeed(new URL(`../${target}`, `${FACEID_UPDATES_URL}/`).href);
      autoUpdater.allowDowngrade = true;
      const result = await autoUpdater.checkForUpdates();
      const version = result?.updateInfo.version ?? "none";
      const expected = target === "canary" ? /-canary\.\d+$/ : /^\d+\.\d+\.\d+$/;
      if (!result?.isUpdateAvailable || !expected.test(version)) {
        throw new Error(`The ${target} channel offers version ${version}`);
      }
      if (!cancel.cancelled) await autoUpdater.downloadUpdate(cancel);
      if (cancel.cancelled) {
        setSwitching({ status: "idle" });
        return;
      }
      setSwitching({ status: "starting" });
      install(version);
    } catch (error) {
      log(`[updater] switch to ${target} failed: ${error}`);
      setSwitching(
        cancel.cancelled
          ? { status: "idle" }
          : {
              status: "error",
              reason: isUnpublished(error) ? "not-published" : "failed",
              message: errorMessage(error),
            }
      );
    } finally {
      cancelSwitch = null;
      autoUpdater.allowDowngrade = false;
      if (FACEID_UPDATES_URL) setFeed(FACEID_UPDATES_URL);
    }
  }

  async function switchChannel(target: unknown) {
    if (channel === "dev" || !isChannel(target) || target === channel) return;
    if (process.platform === "win32") {
      if (busy() || state.status === "ready") return;
      return switchInPlace(target);
    }

    try {
      await shell.openExternal(
        installerUrl(FACEID_UPDATES_URL, target, process.platform, process.arch)
      );
      setSwitching({ status: "opened" });
    } catch (error) {
      log(`[updater] switch to ${target} failed: ${error}`);
      setSwitching({ status: "error", reason: "failed", message: errorMessage(error) });
    }
  }

  autoUpdater.on("download-progress", ({ percent }) => {
    const progress = Math.floor(percent);
    if (switching.status === "downloading") {
      if (switching.progress !== progress) setSwitching({ status: "downloading", progress });
      return;
    }
    if (state.status === "downloading" && state.progress !== progress) {
      set({ ...state, progress });
    }
  });
  // quitAndInstall reports a failed hand-off to the installer only here.
  autoUpdater.on("error", (error) => {
    log(`[updater] ${errorMessage(error)}`);
    if (switching.status === "starting") {
      setSwitching({ status: "error", reason: "failed", message: errorMessage(error) });
      return;
    }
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
    "cancel-switch": () => cancelSwitch?.cancel(),
  };
}
