import { Updater } from "electrobun/main";

/** apps/web/src/lib/updates.ts renders these. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "downloading"; progress: number }
  | { status: "ready"; version: string }
  | { status: "error"; message: string };

export type AppInfo = { version: string; channel: string };

export type UpdateAction = "state" | "check" | "download" | "restart";

const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 10 * 60_000;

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
  push: (app: AppInfo, update: UpdateState) => void
): Promise<Record<UpdateAction, () => unknown>> {
  const { version, channel } = await Updater.getLocalInfo();
  const app = { version, channel };
  let state: UpdateState = { status: "idle" };
  const set = (next: UpdateState) => {
    state = next;
    push(app, state);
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

  Updater.onStatusChange(({ status, message, details }) => {
    console.log(`[updater] ${status}: ${message}`);
    if (
      status === "download-progress" &&
      state.status === "downloading" &&
      typeof details?.progress === "number"
    )
      set({ status: "downloading", progress: details.progress });
  });

  if (channel !== "dev") {
    setTimeout(() => {
      void check(false);
      setInterval(() => void check(false), CHECK_EVERY_MS);
    }, FIRST_CHECK_MS);
  }

  return {
    state: () => push(app, state),
    check: () => check(true),
    download,
    restart,
  };
}
