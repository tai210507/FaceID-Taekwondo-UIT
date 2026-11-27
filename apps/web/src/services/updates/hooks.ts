import { useSyncExternalStore } from "react";

import type { Channel, Updates } from "@/lib/updates";

type UpdateAction = "state" | "check" | "download" | "restart" | "cancel-switch";

export const sendUpdateAction = (action: UpdateAction) =>
  window.desktop?.send({ type: "update", action });

export const switchChannel = (channel: Channel) =>
  window.desktop?.send({ type: "update", action: "switch-channel", channel });

let snapshot: Updates | null = null;
const listeners = new Set<() => void>();
let unsubscribeHost: (() => void) | undefined;

// apps/desktop/src/main/updates.ts sends only this shape.
function receive(updates: unknown) {
  snapshot = updates as Updates;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    unsubscribeHost = window.desktop?.onUpdates(receive);
    // The host's first push can arrive before the page loads, so ask for the current state.
    sendUpdateAction("state");
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) unsubscribeHost?.();
  };
}

/** The installed app's version and update state. Null in a browser, which has no host. */
export const useUpdates = () => useSyncExternalStore(subscribe, () => snapshot);
