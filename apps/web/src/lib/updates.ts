import type { MessageKey } from "@/lib/i18n";

export type Channel = "stable" | "canary";

/** `date` is when the release was published, as an ISO string. */
export type ReleaseNote = { version: string; markdown: string; date?: string };

/** apps/desktop/src/main/updates.ts owns these and sends every change. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "unpublished" }
  | { status: "available"; version: string; releaseNotes?: ReleaseNote[] }
  | {
      status: "downloading";
      channel: Channel;
      progress: number;
      version?: string;
      releaseNotes?: ReleaseNote[];
    }
  | { status: "ready"; channel: Channel; version: string; releaseNotes?: ReleaseNote[] }
  | { status: "error"; channel: Channel; reason: "not-published" | "failed"; message: string };

export type AppInfo = { version: string; channel: string };

/** `kept` is the other channel's prepared version on this computer, so switching to it needs no download. */
export type Updates = { app: AppInfo; update: UpdateState; kept: string | null };

export const CHANNEL_LABELS: Record<string, MessageKey> = {
  stable: "updates.stable",
  canary: "updates.canary",
  dev: "updates.dev",
};

/** 0.1.3-canary.4 becomes 0.1.3.4, which fits the sidebar. The canary backdrop carries the channel. */
export const shortVersion = (version: string) => version.replace(/-(?:canary|nightly)\./, ".");

export type UpdateButton = {
  key: MessageKey;
  values: Record<string, string | number>;
  action?: "download" | "restart";
};

type LabelOf = (channel: Channel) => string;

/** The title bar's update button for a state, or null when it shows none. */
export function updateButton(
  update: UpdateState,
  currentChannel: string,
  labelOf: LabelOf = (channel) => channel
): UpdateButton | null {
  switch (update.status) {
    case "available":
      return { key: "updates.update_to", values: { version: update.version }, action: "download" };
    case "downloading":
      if (update.progress >= 100) return { key: "updates.preparing", values: {} };
      if (update.channel !== currentChannel) {
        return {
          key: "updates.switch_downloading",
          values: { channel: labelOf(update.channel), progress: update.progress },
        };
      }
      return { key: "updates.downloading", values: { progress: update.progress } };
    case "ready":
      if (update.channel !== currentChannel) {
        return {
          key: "updates.switch_restart",
          values: { channel: labelOf(update.channel) },
          action: "restart",
        };
      }
      return { key: "updates.restart", values: {}, action: "restart" };
    case "error":
      return { key: "updates.retry", values: {}, action: "download" };
    default:
      return null;
  }
}

type Text = { key: MessageKey; values: Record<string, string | number> };

/** The About dialog's line under "Check for updates". `asked` is whether staff clicked it, so idle means up to date. */
export function checkStatus(
  update: UpdateState,
  currentChannel: string,
  asked: boolean
): Text | null {
  switch (update.status) {
    case "checking":
      return { key: "updates.checking", values: {} };
    case "unpublished":
      return { key: "updates.not_published", values: {} };
    case "available":
      return { key: "updates.available_hint", values: { version: update.version } };
    case "downloading":
      if (update.channel !== currentChannel) return null;
      return update.progress >= 100
        ? { key: "updates.preparing", values: {} }
        : { key: "updates.downloading", values: { progress: update.progress } };
    case "ready":
      return update.channel === currentChannel ? { key: "updates.ready_hint", values: {} } : null;
    case "error":
      return update.channel === currentChannel
        ? { key: "updates.failed", values: { message: update.message } }
        : null;
    case "idle":
      return asked ? { key: "updates.up_to_date", values: {} } : null;
  }
}

/** The About dialog's line about the channel switch, or null while nothing is happening. */
export function switchStatus(
  update: UpdateState,
  currentChannel: string,
  opened: boolean,
  labelOf: LabelOf = (channel) => channel
): Text | null {
  if (update.status === "downloading" && update.channel !== currentChannel) {
    return update.progress >= 100
      ? { key: "updates.preparing", values: {} }
      : {
          key: "updates.switch_downloading",
          values: { channel: labelOf(update.channel), progress: update.progress },
        };
  }
  if (update.status === "ready" && update.channel !== currentChannel) {
    return { key: "updates.switch_restart", values: { channel: labelOf(update.channel) } };
  }
  if (update.status === "error" && update.channel !== currentChannel) {
    return update.reason === "not-published"
      ? { key: "updates.switch_not_published", values: {} }
      : { key: "updates.switch_failed", values: { message: update.message } };
  }
  return opened ? { key: "updates.switch_opened", values: {} } : null;
}
