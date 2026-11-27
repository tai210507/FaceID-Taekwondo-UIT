import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname, join, normalize } from "node:path";

import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";

import { startUpdates, type HostMessage } from "./updates";

const DEV_SERVER_URL = "http://localhost:3001";
// Must match the desktop origin trusted in packages/backend/convex/auth/betterAuth.ts.
const DESKTOP_PORT = 47821;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  // ONNX Runtime compiles its .wasm with streaming compile, which needs this exact type.
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

let bundleServer: Server | undefined;

async function isFile(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * Serves the bundled web app on http://localhost:47821. Better Auth's CSRF check needs a real origin, and the
 * camera needs a secure context, which localhost is. Resolves once the port is open.
 */
function serveBundle(root: string): Promise<string> {
  const server = createServer(async (request, response) => {
    let path: string;
    try {
      path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname))
        // Matches either separator, since normalize uses backslashes on Windows.
        .replace(/^[/\\]+/, "");
    } catch {
      // A malformed escape such as /%E0%A4%A.
      response.writeHead(400).end();
      return;
    }
    const file = join(root, path);
    if (path && !path.startsWith("..") && (await isFile(file))) {
      response.writeHead(200, {
        "Content-Type": MIME_TYPES[extname(file)] ?? "application/octet-stream",
      });
      createReadStream(file).pipe(response);
      return;
    }

    // Client routes fall back to the app. no-cache keeps an old index.html from outliving an update.
    response.writeHead(200, { "Content-Type": MIME_TYPES[".html"], "Cache-Control": "no-cache" });
    createReadStream(join(root, "index.html")).pipe(response);
  });

  bundleServer = server;
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(DESKTOP_PORT, "127.0.0.1", () => resolve(`http://localhost:${DESKTOP_PORT}/`));
  });
}

async function mainViewUrl(): Promise<string> {
  if (!app.isPackaged) {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      console.log(`HMR enabled: Using web dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    } catch {
      console.log("Web dev server not running. Run dev:hmr for live reload.");
    }
  }

  // scripts/build.ts copies apps/web/dist into the app's resources folder.
  const root = app.isPackaged
    ? join(process.resourcesPath, "mainview")
    : join(app.getAppPath(), "../web/dist");
  return serveBundle(root);
}

function openExternal(url: string) {
  if (URL.parse(url)?.protocol === "https:") void shell.openExternal(url);
}

async function start() {
  const url = await mainViewUrl();
  const origin = new URL(url).origin;
  const window = new BrowserWindow({
    title: "Taekwondo UIT – Face ID",
    width: 1366,
    height: 820,
    // apps/web/src/components/app-shell/title-bar.tsx draws the title bar and, off macOS, the window buttons.
    titleBarStyle: "hidden",
    trafficLightPosition: { x: 16, y: 13 },
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs") },
  });

  // Links that open a new window go to the default browser instead of an in-app popup.
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    openExternal(target);
    return { action: "deny" };
  });

  const windowActions: Record<string, () => unknown> = {
    minimize: () => window.minimize(),
    "toggle-maximize": () => (window.isMaximized() ? window.unmaximize() : window.maximize()),
    close: () => window.close(),
  };
  const actions: Record<string, Record<string, (message: HostMessage) => unknown>> = {
    window: windowActions,
    update: startUpdates(
      (updates) => {
        if (!window.isDestroyed()) window.webContents.send("updates", updates);
      },
      // A Linux AppImage starts its new version before this one quits, and that copy needs the lock and the port.
      () => {
        app.releaseSingleInstanceLock();
        bundleServer?.close();
      }
    ),
  };

  ipcMain.on("host-message", (event, message: unknown) => {
    // Only the app's own page may drive the window and the updater.
    if (URL.parse(event.senderFrame?.url ?? "")?.origin !== origin) return;
    if (typeof message !== "object" || message === null) return;

    const { type, action, url: target } = message as Record<string, unknown>;
    if (type === "open-external" && typeof target === "string") {
      openExternal(target);
      return;
    }

    const handlers =
      typeof type === "string" && Object.hasOwn(actions, type) ? actions[type] : null;
    if (handlers && typeof action === "string" && Object.hasOwn(handlers, action)) {
      handlers[action]?.(message as HostMessage);
    }
  });

  app.on("second-instance", () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  // A page that redirects while loading rejects this, and the window still shows where it went.
  window.loadURL(url).catch((error: unknown) => console.log(`[window] load: ${error}`));
  console.log("Electron desktop shell started.");
}

// A second copy would find the port taken, so it hands over to the running one and quits.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("window-all-closed", () => app.quit());
  app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      dialog.showErrorBox("Taekwondo UIT Face ID could not start", String(error));
      app.quit();
    });
}
