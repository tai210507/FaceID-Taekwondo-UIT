import { closeSync, openSync, renameSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Updater, Utils } from "electrobun/main";

import { installerUrl, isChannel } from "./installer-url";

/** apps/web/src/lib/updates.ts renders these. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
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
export type HostMessage = { channel?: unknown };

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

function fromUpdateInfo(): UpdateState {
  const { version, updateAvailable, updateReady, error } = Updater.updateInfo();
  if (error) return { status: "error", message: error };
  if (updateReady) return { status: "ready", version };
  if (updateAvailable) return { status: "available", version };
  return { status: "idle" };
}

/**
 * Checks for updates on a timer and runs the page's update actions. It never downloads or restarts on its own,
 * because staff may be in the middle of taking attendance. `push` receives every state change.
 */
export async function startUpdates(
  push: (app: AppInfo, update: UpdateState, switching: SwitchState) => void
): Promise<Record<UpdateAction, (message: HostMessage) => unknown>> {
  const { version, channel } = await Updater.getLocalInfo();
  const app = { version, channel };
  let state: UpdateState = { status: "idle" };
  let switching: SwitchState = { status: "idle" };
  let abortSwitch: AbortController | null = null;
  const set = (next: UpdateState) => {
    state = next;
    push(app, state, switching);
  };
  const setSwitching = (next: SwitchState) => {
    switching = next;
    push(app, state, switching);
  };

  async function check(manual: boolean) {
    if (channel === "dev" || ["checking", "downloading", "ready"].includes(state.status)) return;
    const before = state;
    if (manual) set({ status: "checking" });
    const started = state;
    await Updater.checkForUpdate();
    // Another action, such as a download, took over while the check ran.
    if (state !== started) return;
    const after = fromUpdateInfo();
    // A failed background check, such as when the club is offline, keeps quiet. The next poll tries again.
    set(after.status === "error" && !manual ? before : after);
  }

  async function download() {
    if (state.status !== "available" && state.status !== "error") return;
    set({ status: "downloading", progress: 0 });
    try {
      await Updater.downloadUpdate();
      set(fromUpdateInfo());
    } catch (error) {
      set({ status: "error", message: String(error) });
    }
  }

  async function restart() {
    if (state.status !== "ready") return;
    // On success Electrobun hands off to its update helper and quits, so this only returns on failure or cancel.
    await Updater.applyUpdate();
    const { error } = Updater.updateInfo();
    if (error) set({ status: "error", message: error });
  }

  async function switchChannel(target: unknown) {
    if (!isChannel(target) || target === channel || switching.status === "downloading") return;
    const abort = (abortSwitch = new AbortController());
    try {
      const url = installerUrl(
        (await Updater.getLocalInfo()).baseUrl,
        target,
        process.platform,
        process.arch
      );
      if (process.platform !== "win32") {
        if (!Utils.openExternal(url)) throw new Error("Could not open the browser");
        setSwitching({ status: "opened" });
        return;
      }
      setSwitching({ status: "downloading", progress: 0 });
      const installer = join(tmpdir(), `Taekwondo-UIT-Face-ID-Setup-${target}.exe`);
      await downloadFile(url, installer, abort.signal, (progress) =>
        setSwitching({ status: "downloading", progress })
      );
      // Normal installer UI, not /S, so staff see what replaces this install.
      if (!Utils.openPath(installer)) throw new Error("Could not start the installer");
      setSwitching({ status: "starting" });
      setTimeout(() => Utils.quit(), QUIT_AFTER_LAUNCH_MS);
    } catch (error) {
      console.log(`[updater] switch to ${target} failed: ${error}`);
      setSwitching(
        abort.signal.aborted
          ? { status: "idle" }
          : {
              status: "error",
              reason: error instanceof NotPublished ? "not-published" : "failed",
              message: error instanceof Error ? error.message : String(error),
            }
      );
    }
  }

  Updater.onStatusChange(({ status, message, details }) => {
    console.log(`[updater] ${status}: ${message}`);
    if (
      status === "download-progress" &&
      state.status === "downloading" &&
      typeof details?.progress === "number"
    ) {
      set({ status: "downloading", progress: details.progress });
    }
  });

  if (channel !== "dev") {
    setTimeout(() => {
      void check(false);
      setInterval(() => void check(false), CHECK_EVERY_MS);
    }, FIRST_CHECK_MS);
  }

  return {
    state: () => push(app, state, switching),
    check: () => check(true),
    download,
    restart,
    "switch-channel": ({ channel: target }) => switchChannel(target),
    "cancel-switch": () => abortSwitch?.abort(),
  };
}
