declare global {
  interface Window {
    /** Set by apps/desktop/src/main/preload.ts. Only present inside the desktop shell. */
    desktop?: {
      send: (message: unknown) => void;
      /** Calls `listener` with each update state the host sends. Returns the unsubscribe. */
      onUpdates: (listener: (updates: unknown) => void) => () => void;
    };
  }
}

/**
 * In the desktop shell, every link to another origin opens in the user's default browser. Without this, a click
 * navigates the app away, with no way back. apps/desktop/src/main/index.ts receives the message. A normal browser keeps its own link behavior.
 */
export function routeExternalLinksToSystemBrowser() {
  document.addEventListener("click", (event) => {
    const send = window.desktop?.send;
    const anchor = (event.target as Element | null)?.closest?.("a[href]");
    if (!send || !(anchor instanceof HTMLAnchorElement) || anchor.origin === location.origin) {
      return;
    }
    event.preventDefault();
    send({ type: "open-external", url: anchor.href });
  });
}

/** Opens a URL from code, such as a command menu item, the same way a clicked external link opens. */
export function openExternal(url: string) {
  const send = window.desktop?.send;
  if (send) send({ type: "open-external", url });
  else window.open(url, "_blank", "noopener,noreferrer");
}

export const spreadsheetUrl = (spreadsheetId: string) =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
