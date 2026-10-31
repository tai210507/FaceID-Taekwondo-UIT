import { join, normalize } from "node:path";

import Electrobun, { BrowserWindow, PATHS, Updater, Utils } from "electrobun/main";

const DEV_SERVER_URL = "http://localhost:3001";
// Must match the desktop origin trusted in packages/backend/convex/auth.ts.
const DESKTOP_PORT = 47821;

/**
 * Serves the bundled web app over http://localhost instead of views://. CEF gives views:// pages an opaque
 * ("null") origin, which Better Auth's CSRF check rejects on sign-in, and it serves .wasm with a JavaScript
 * MIME type, which breaks ONNX Runtime's streaming compile. A real localhost origin fixes both and is still a
 * secure context for the camera.
 */
function serveBundle(): string {
  const root = join(PATHS.VIEWS_FOLDER, "mainview");
  Bun.serve({
    hostname: "127.0.0.1",
    port: DESKTOP_PORT,
    async fetch(request) {
      const path = normalize(decodeURIComponent(new URL(request.url).pathname)).replace(
        /^([/\\])+/,
        "",
      );
      const file = Bun.file(join(root, path));
      if (!path.startsWith("..") && path !== "" && (await file.exists())) return new Response(file);
      return new Response(Bun.file(join(root, "index.html")));
    },
  });
  return `http://localhost:${DESKTOP_PORT}/`;
}

async function getMainViewUrl(): Promise<string> {
  if ((await Updater.localInfo.channel()) === "dev") {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      console.log(`HMR enabled: Using web dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    } catch {
      console.log("Web dev server not running. Run dev:hmr for live reload.");
    }
  }
  return serveBundle();
}

const mainWindow = new BrowserWindow({
  title: "Taekwondo UIT · Điểm danh Face ID",
  url: await getMainViewUrl(),
  frame: { width: 1280, height: 820, x: 120, y: 120 },
  // The page draws its own title bar (apps/web/src/components/title-bar.tsx); "hiddenInset" drops the native one
  // on Windows and Linux but keeps the resize edges. macOS keeps its native bar, which the page leaves alone.
  titleBarStyle: process.platform === "darwin" ? "default" : "hiddenInset",
});

const WINDOW_ACTIONS: Record<string, () => unknown> = {
  minimize: () => mainWindow.minimize(),
  "toggle-maximize": () =>
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize(),
  close: () => mainWindow.close(),
};

// apps/web/src/lib/external-links.ts sends external links here. Left to CEF, a target=_blank link opens an
// in-app popup window with no way back instead of the user's browser. The title bar sends window actions.
Electrobun.events.on("host-message", (event: { data: { detail: unknown } }) => {
  const message = event.data.detail as { type?: unknown; url?: unknown; action?: unknown } | null;
  if (
    message?.type === "window" &&
    typeof message.action === "string" &&
    Object.hasOwn(WINDOW_ACTIONS, message.action)
  )
    WINDOW_ACTIONS[message.action]?.();
  if (message?.type !== "open-external" || typeof message.url !== "string") return;
  const url = URL.parse(message.url);
  if (url?.protocol === "https:") Utils.openExternal(url.href);
});

// On Windows the first webview takes the outer window size, title bar and borders included, so the page's
// bottom edge and scrollbar sit outside the window until it is resized. A resize makes Electrobun fit the webview
// to the client area, so nudge one as soon as the page exists.
mainWindow.webview.on("dom-ready", () => {
  const { width, height } = mainWindow.getSize();
  mainWindow.setSize(width, height - 1);
  mainWindow.setSize(width, height);
});

console.log("Electrobun desktop shell started.");
