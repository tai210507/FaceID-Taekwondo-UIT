import { copyFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { app, shell } from "electron";
import electronUpdater, { CancellationToken } from "electron-updater";

import { installerUrl, isChannel, type Channel } from "./installer-url";
import { log } from "./log";
import {
  channelOf,
  findKept,
  markInstalled,
  prepareBuild,
  pruneBuilds,
  readPrepared,
  readyDir,
} from "./prepare";
import {
  clearPendingUpdate,
  swapInto,
  syncRegistryMetadata,
  takePendingUpdate,
  writePendingUpdate,
} from "./swap";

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
  | {
      status: "downloading";
      channel: Channel;
      progress: number;
      version?: string;
      releaseNotes?: string;
    }
  | { status: "ready"; channel: Channel; version: string; releaseNotes?: string }
  | { status: "error"; channel: Channel; reason: "not-published" | "failed"; message: string };

export type AppInfo = { version: string; channel: string };

/** `kept` is the other channel's prepared version on this computer, so switching to it needs no download. */
export type Updates = { app: AppInfo; update: UpdateState; kept: string | null };

export type UpdateAction = "state" | "check" | "download" | "restart" | "switch-channel";

/** What the page sends along with an action. The host validates every field. */
export type HostMessage = { channel?: unknown; dark?: unknown };

const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 10 * 60_000;

function setFeed(target: Channel) {
  if (!FACEID_UPDATES_URL) throw new Error("This build has no update server");
  const url = new URL(`../${target}`, `${FACEID_UPDATES_URL.replace(/\/+$/, "")}/`).href;
  // R2 serves one byte range per request.
  autoUpdater.setFeedURL({ provider: "generic", url, useMultipleRangeRequest: false });
}

// electron-updater's messages include stack traces and headers; the first line is what staff read.
function errorMessage(error: unknown) {
  const [firstLine = ""] = (error instanceof Error ? error.message : String(error)).split("\n");
  return firstLine;
}

const isUnpublished = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND";

const failedState = (target: Channel, error: unknown): UpdateState => ({
  status: "error",
  channel: target,
  reason: isUnpublished(error) ? "not-published" : "failed",
  message: errorMessage(error),
});

function offered({ version, releaseNotes }: { version: string; releaseNotes?: unknown }) {
  if (typeof releaseNotes !== "string" || !releaseNotes.trim()) return { version };
  return { version, releaseNotes };
}

/**
 * Checks for updates on a timer and runs the page's update actions. It never downloads or restarts on its own,
 * because staff may be in the middle of taking attendance. `push` receives every state change.
 */
export function startUpdates(
  push: (updates: Updates) => void,
  beforeRestart: () => void
): Record<UpdateAction, (message: HostMessage) => unknown> {
  const channel = FACEID_CHANNEL;
  const info: AppInfo = { version: app.getVersion(), channel };
  const installDir = dirname(process.execPath);
  const exeName = basename(process.execPath);
  const sevenZip = join(process.resourcesPath ?? "", "7za.exe");
  const canSwap = process.platform === "win32" && channel !== "dev";

  const failedVersion = takePendingUpdate();
  // After a failed swap this session uses NSIS quitAndInstall so a repeated failure cannot loop.
  const useInstaller = failedVersion !== null;

  let kept: string | null = null;
  let downloaded: string | null = null;
  let job: { cancel: CancellationToken; unpack: AbortController } | null = null;
  let state: UpdateState = failedVersion
    ? {
        status: "error",
        channel: channelOf(failedVersion),
        reason: "failed",
        message: `Version ${failedVersion} did not install. Try the update again.`,
      }
    : { status: "idle" };

  const emit = () => push({ app: info, update: state, kept });
  const set = (next: UpdateState) => {
    state = next;
    emit();
  };
  const busy = () => state.status === "checking" || state.status === "downloading";

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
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
      if (!result?.isUpdateAvailable) return set({ status: "idle" });
      const offer = offered(result.updateInfo);
      const ready =
        canSwap && !useInstaller && (await readPrepared(readyDir(installDir, offer.version)));
      set(ready ? { status: "ready", channel, ...offer } : { status: "available", ...offer });
    } catch (error) {
      if (isUnpublished(error)) return set({ status: "unpublished" });
      set(manual ? failedState(channel, error) : before);
    }
  }

  async function unpackDownloaded(
    installer: string,
    sha512: string,
    version: string,
    target: Channel,
    signal: AbortSignal
  ) {
    // electron-updater replaces current.blockmap right after download; installer.exe must match it.
    await copyFile(installer, join(dirname(installer), "..", "installer.exe")).catch((error) =>
      log(`[updater] could not update cached installer: ${error}`)
    );
    if (useInstaller) return;
    try {
      await prepareBuild({ installer, sha512, version, installDir, exeName, sevenZip, signal });
      if (target !== channel) kept = version;
    } catch (error) {
      if (!signal.aborted) log(`[updater] could not unpack ${version}: ${error}`);
    }
  }

  async function prepare(target: Channel) {
    if (channel === "dev" || busy()) return;
    const known = state.status === "available" && target === channel ? offered(state) : undefined;
    const run = { cancel: new CancellationToken(), unpack: new AbortController() };
    job = run;
    set({ status: "downloading", channel: target, progress: 0, ...known });

    try {
      if (target !== channel) setFeed(target);
      autoUpdater.allowDowngrade = target !== channel;
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable && target === channel) return set({ status: "idle" });

      const infoResult = result?.updateInfo;
      if (!infoResult) throw new Error(`The ${target} channel has no update`);
      const offer = offered(infoResult);
      if (target !== channel && channelOf(offer.version) !== target) {
        throw new Error(`The ${target} channel offers version ${offer.version}`);
      }
      if (run.cancel.cancelled) return set({ status: "idle" });

      if (
        canSwap &&
        !useInstaller &&
        (await readPrepared(readyDir(installDir, offer.version), infoResult.sha512))
      ) {
        if (target !== channel) kept = offer.version;
        return set({ status: "ready", channel: target, ...offer });
      }

      if (known?.version !== offer.version || known.releaseNotes !== offer.releaseNotes) {
        set({ status: "downloading", channel: target, progress: 0, ...offer });
      }
      const [installer] = await autoUpdater.downloadUpdate(run.cancel);
      if (run.cancel.cancelled) return set({ status: "idle" });
      downloaded = offer.version;

      if (canSwap && installer) {
        if (!useInstaller) set({ status: "downloading", channel: target, progress: 100, ...offer });
        await unpackDownloaded(
          installer,
          infoResult.sha512,
          offer.version,
          target,
          run.unpack.signal
        );
      }
      set(
        run.cancel.cancelled ? { status: "idle" } : { status: "ready", channel: target, ...offer }
      );
    } catch (error) {
      log(`[updater] prepare ${target} failed: ${error}`);
      set(run.cancel.cancelled ? { status: "idle" } : failedState(target, error));
    } finally {
      job = null;
      autoUpdater.allowDowngrade = false;
      if (target !== channel && FACEID_UPDATES_URL) setFeed(channel);
    }
  }

  async function openExternalInstaller(target: Channel) {
    try {
      await shell.openExternal(
        installerUrl(FACEID_UPDATES_URL, target, process.platform, process.arch)
      );
    } catch (error) {
      log(`[updater] open ${target} failed: ${error}`);
      set(failedState(target, error));
    }
  }

  async function download() {
    if (channel === "dev" || busy()) return;
    if (state.status !== "available" && state.status !== "error") return;
    if (
      process.platform === "darwin" &&
      (state.status === "available" || state.channel === channel)
    ) {
      return state.status === "error" ? check(true) : openExternalInstaller(channel);
    }
    return prepare(state.status === "error" ? state.channel : channel);
  }

  async function restart(verified = false) {
    if (busy() || state.status !== "ready") return;
    const { version, channel: targetChannel } = state;
    writePendingUpdate(version);

    const ready =
      canSwap && !useInstaller && (verified || (await readPrepared(readyDir(installDir, version))));
    if (ready) {
      try {
        await markInstalled(installDir, app.getVersion(), exeName);
        await swapInto(
          installDir,
          readyDir(installDir, version),
          readyDir(installDir, app.getVersion()),
          exeName
        );
        beforeRestart();
        app.quit();
        return;
      } catch (error) {
        log(`[updater] could not start the swap: ${error}`);
      }
    }

    if (downloaded === version) {
      beforeRestart();
      autoUpdater.quitAndInstall(true, true);
      return;
    }
    clearPendingUpdate();
    set({
      status: "error",
      channel: targetChannel,
      reason: "failed",
      message: "The prepared build is gone. Try the update again.",
    });
  }

  async function switchChannel(target: unknown) {
    if (channel === "dev" || !isChannel(target)) return;
    if (process.platform !== "win32") {
      if (target !== channel) await openExternalInstaller(target);
      return;
    }

    if (target === channel) {
      job?.cancel.cancel();
      job?.unpack.abort();
      if (state.status === "ready" && state.channel !== channel) set({ status: "idle" });
      return;
    }
    if (busy()) return;
    if (kept && !useInstaller && (await readPrepared(readyDir(installDir, kept)))) {
      set({ status: "ready", channel: target, version: kept });
      return restart(true);
    }
    kept = null;
    return prepare(target);
  }

  autoUpdater.on("download-progress", ({ percent }) => {
    if (state.status !== "downloading") return;
    // Reserve 100 for the unpack phase so the UI switches to "Preparing…" once download finishes.
    const progress = Math.min(99, Math.floor(percent));
    if (state.progress !== progress) set({ ...state, progress });
  });
  autoUpdater.on("error", (error) => {
    log(`[updater] ${errorMessage(error)}`);
    if (state.status === "ready") set(failedState(state.channel, error));
  });

  if (canSwap) {
    void findKept(installDir, channel).then((version) => {
      if (!version) return;
      kept = version;
      emit();
    });
    void syncRegistryMetadata(installDir, app.getVersion());
  }
  if (channel !== "dev") {
    setTimeout(() => {
      if (canSwap) void pruneBuilds(installDir, app.getVersion(), channel, failedVersion);
      void check(false);
      setInterval(() => void check(false), CHECK_EVERY_MS);
    }, FIRST_CHECK_MS);
  }

  return {
    state: emit,
    check: () => check(true),
    download,
    restart: () => restart(false),
    "switch-channel": ({ channel: target }) => switchChannel(target),
  };
}
