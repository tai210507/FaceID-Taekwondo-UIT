import type { MessageKey } from "@/lib/i18n";

/** apps/desktop/src/main/updates.ts owns these and sends every change. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "unpublished" }
  | { status: "available"; version: string; releaseNotes?: string }
  | { status: "downloading"; progress: number; version?: string; releaseNotes?: string }
  | { status: "ready"; version: string; releaseNotes?: string }
  | { status: "error"; message: string };

export type AppInfo = { version: string; channel: string };

/** Windows switches in place. Other platforms open the installer download in the browser. */
export type SwitchState =
  | { status: "idle" }
  | { status: "downloading"; progress: number }
  | { status: "starting" }
  | { status: "opened" }
  | { status: "error"; reason: "not-published" | "failed"; message: string };

export type Updates = { app: AppInfo; update: UpdateState; switching: SwitchState };

export type Channel = "stable" | "canary";

/** 0.1.3-canary.4 becomes 0.1.3.4, which fits the sidebar. The canary backdrop carries the channel. */
export const shortVersion = (version: string) => version.replace(/-(?:canary|nightly)\./, ".");

export type UpdateButton = {
  key: MessageKey;
  values: Record<string, string | number>;
  action?: "download" | "restart";
};

/** The title bar's update button for a state, or null when it shows none. */
export function updateButton(update: UpdateState): UpdateButton | null {
  switch (update.status) {
    case "available":
      return { key: "updates.update_to", values: { version: update.version }, action: "download" };
    case "downloading":
      return { key: "updates.downloading", values: { progress: update.progress } };
    case "ready":
      return { key: "updates.restart", values: {}, action: "restart" };
    case "error":
      return { key: "updates.retry", values: {}, action: "download" };
    default:
      return null;
  }
}

type Text = { key: MessageKey; values: Record<string, string | number> };

/** The About dialog's line under "Check for updates". `asked` is whether staff clicked it, so idle means up to date. */
export function checkStatus(update: UpdateState, asked: boolean): Text | null {
  switch (update.status) {
    case "checking":
      return { key: "updates.checking", values: {} };
    case "unpublished":
      return { key: "updates.not_published", values: {} };
    case "available":
      return { key: "updates.available_hint", values: { version: update.version } };
    case "downloading":
      return { key: "updates.downloading", values: { progress: update.progress } };
    case "ready":
      return { key: "updates.ready_hint", values: {} };
    case "error":
      return { key: "updates.failed", values: { message: update.message } };
    case "idle":
      return asked ? { key: "updates.up_to_date", values: {} } : null;
  }
}

/** The About dialog's line about the channel switch, or null while nothing is happening. */
export function switchStatus(switching: SwitchState): Text | null {
  switch (switching.status) {
    case "downloading":
      return { key: "updates.switch_downloading", values: { progress: switching.progress } };
    case "starting":
      return { key: "updates.switch_starting", values: {} };
    case "opened":
      return { key: "updates.switch_opened", values: {} };
    case "error":
      return switching.reason === "not-published"
        ? { key: "updates.switch_not_published", values: {} }
        : { key: "updates.switch_failed", values: { message: switching.message } };
    case "idle":
      return null;
  }
}
