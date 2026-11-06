import { useSyncExternalStore } from "react";

import type { MessageKey } from "@/lib/i18n";

/** apps/desktop/src/bun/updates.ts owns these and sends every change. Keep both copies in step. */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "downloading"; progress: number }
  | { status: "ready"; version: string }
  | { status: "error"; message: string };

export type AppInfo = { version: string; channel: string };

export type Updates = { app: AppInfo; update: UpdateState };

type UpdateAction = "state" | "check" | "download" | "restart";

const EVENT = "faceid:updates";

export const sendUpdateAction = (action: UpdateAction) =>
  window.__electrobunSendToHost?.({ type: "update", action });

let snapshot: Updates | null = null;
const listeners = new Set<() => void>();

function receive(event: Event) {
  snapshot = (event as CustomEvent<Updates>).detail;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener(EVENT, receive);
    // The host's first push can arrive before the page loads, so ask for the current state.
    sendUpdateAction("state");
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener(EVENT, receive);
  };
}

/** The installed app's version and update state. Null in a browser, which has no host. */
export const useUpdates = () => useSyncExternalStore(subscribe, () => snapshot);

/** 0.1.3-nightly.4 becomes 0.1.3.4, which fits the sidebar. The Nightly pill carries the channel. */
export const shortVersion = (version: string) => version.replace("-nightly.", ".");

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
