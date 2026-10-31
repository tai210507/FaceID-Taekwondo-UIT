declare global {
  interface Window {
    /** Set by the Electrobun preload. Only present inside the desktop shell. */
    __electrobunSendToHost?: (message: unknown) => void;
  }
}

/**
 * In the desktop shell, every link to another origin opens in the user's default browser. Without this, CEF opens
 * it in an in-app popup window, or navigates the app away, with no way back. apps/desktop/src/bun/index.ts receives
 * the message. A normal browser keeps its own link behavior.
 */
export function routeExternalLinksToSystemBrowser() {
  document.addEventListener("click", (event) => {
    const send = window.__electrobunSendToHost;
    const anchor = (event.target as Element | null)?.closest?.("a[href]");
    if (!send || !(anchor instanceof HTMLAnchorElement) || anchor.origin === location.origin)
      return;
    event.preventDefault();
    send({ type: "open-external", url: anchor.href });
  });
}
