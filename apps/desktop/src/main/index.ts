import { once } from "node:events";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { app, clipboard, dialog, ipcMain, session, type BrowserWindow } from "electron";

import { log } from "./log";
import { recoverFromReadyFolder } from "./swap";
import { startUpdates, type HostMessage } from "./updates";
import { createMainWindow, openExternal } from "./window";

// Dev runs from a renamed electron.exe, which app.isPackaged counts as packaged.
declare const FACEID_CHANNEL: string;
const DEV = FACEID_CHANNEL === "dev";

const DEV_SERVER_URL = "http://localhost:3001";
// Must match the desktop origin trusted in packages/backend/convex/auth/betterAuth.ts.
const DESKTOP_PORT = 47821;
// Dev listens on its own port, so it runs next to an installed build.
const LISTEN_PORT = DEV ? 47822 : DESKTOP_PORT;
const PORT_WAIT_MS = 3_000;
const PORT_RETRY_MS = 25;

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
let mainWindow: BrowserWindow | undefined;

if (DEV) {
  // Electron keeps the single-instance lock in this folder, so sharing it would make dev quit.
  app.setPath("userData", join(app.getPath("appData"), "faceid-dev"));
  // The page keeps the origin Better Auth trusts while its requests reach the dev port.
  app.commandLine.appendSwitch(
    "host-resolver-rules",
    `MAP localhost:${DESKTOP_PORT} 127.0.0.1:${LISTEN_PORT}`
  );
}

class MissingBundle extends Error {
  constructor(root: string) {
    super(`The app's files are missing from ${root}`);
  }
}

async function isFile(path: string) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Opens the port, retrying briefly while the previous copy finishes exiting during a swap. */
async function listen(server: Server) {
  const deadline = Date.now() + PORT_WAIT_MS;

  for (;;) {
    try {
      server.listen(LISTEN_PORT, "127.0.0.1");
      await once(server, "listening");
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE" || Date.now() > deadline) {
        throw error;
      }
    }

    await sleep(PORT_RETRY_MS);
  }
}

/**
 * Serves the bundled web app on http://localhost:47821. Better Auth's CSRF check needs a real origin, and the
 * camera needs a secure context, which localhost is. Resolves once the port is open.
 */
async function serveBundle(root: string): Promise<string> {
  if (!(await isFile(join(root, "index.html")))) throw new MissingBundle(root);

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
        // Vite puts a content hash in every name under assets/, so Chromium may keep the file and its compiled code.
        ...(/^assets[/\\]/.test(path) && {
          "Cache-Control": "public, max-age=31536000, immutable",
        }),
      });
      createReadStream(file).pipe(response);
      return;
    }

    // Client routes fall back to the app. no-cache keeps an old index.html from outliving an update.
    response.writeHead(200, { "Content-Type": MIME_TYPES[".html"], "Cache-Control": "no-cache" });
    createReadStream(join(root, "index.html")).pipe(response);
  });

  bundleServer = server;
  await listen(server);
  return `http://localhost:${DESKTOP_PORT}/`;
}

async function mainViewUrl(): Promise<string> {
  if (DEV) {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      log(`HMR enabled: Using web dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    } catch {
      log("Web dev server not running. Run dev:hmr for live reload.");
    }
  }

  // scripts/build.ts copies apps/web/dist into the app's resources folder.
  const root = DEV
    ? join(app.getAppPath(), "../web/dist")
    : join(process.resourcesPath, "mainview");
  return serveBundle(root);
}

function killAppTree() {
  for (const { pid } of app.getAppMetrics()) {
    if (pid === process.pid) continue;
    try {
      process.kill(pid);
    } catch {
      // It already exited.
    }
  }
  process.kill(process.pid);
}

/**
 * Ends every process of the app once Electron's quit steps finish. Chromium's teardown can hold the install
 * folder for seconds after that, blocking the Windows folder rename.
 */
function endProcessesOnQuit() {
  // Local storage holds the session and flushes a few seconds late unless requested.
  session.defaultSession.flushStorageData();
  app.once("quit", killAppTree);
  // If a busy renderer stalls Electron's quit sequence, force exit so the swap helper does not time out.
  setTimeout(killAppTree, 1_500).unref();
}

async function start(url: string) {
  const origin = new URL(url).origin;
  const { window, setDark } = createMainWindow(url);
  mainWindow = window;

  const actions: Record<string, Record<string, (message: HostMessage) => unknown>> = {
    window: { theme: ({ dark }) => setDark(dark === true) },
    update: startUpdates(
      (updates) => {
        if (!window.isDestroyed()) window.webContents.send("updates", updates);
      },
      () => {
        if (process.platform === "win32") endProcessesOnQuit();
        if (process.platform !== "linux") return;
        // A Linux AppImage starts its new version before this one quits, so it needs the lock and port.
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

  // A page that redirects while loading rejects this, and the window still shows where it went.
  window.loadURL(url).catch((error: unknown) => log(`[window] load: ${error}`));
  log(`Started ${app.getVersion()}.`);
}

function describeStartupFailure(error: unknown) {
  if (error instanceof MissingBundle) return `${error.message}. Reinstall the app.`;
  if (error instanceof Error && "code" in error && error.code === "EADDRINUSE") {
    return `Port ${LISTEN_PORT} is taken. Another copy of Face ID may be running, such as the other channel or an older version. Close it, then retry.`;
  }
  return String(error);
}

/** Tells staff why the app could not start and lets them retry, copy the details, or quit. */
async function failStartup(error: unknown) {
  const detail = describeStartupFailure(error);
  log(`[startup] ${error instanceof Error ? error.stack : error}`);
  await app.whenReady();

  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: "error",
      title: "Taekwondo UIT Face ID",
      message: "Taekwondo UIT Face ID could not start",
      detail,
      buttons: ["Retry", "Copy details", "Quit"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 1) {
      clipboard.writeText(`${detail}\n\n${error instanceof Error ? error.stack : ""}`);
      continue;
    }
    if (response === 0) app.relaunch();
    app.exit(0);
    return;
  }
}

async function boot() {
  if (process.platform === "win32" && !DEV) {
    // Move cwd outside the install folder so child processes never inherit it and block a swap rename.
    try {
      process.chdir(homedir());
    } catch {
      // Best effort.
    }
    if (await recoverFromReadyFolder()) return;
  }

  // A second copy would find the port taken, so it hands over to the running one and quits.
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  // Registered before startup, so a second launch while this one is still loading is not lost.
  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  app.on("window-all-closed", () => app.quit());

  // The local bundle server binds while Chromium starts, so the window's first request never waits for it.
  Promise.all([mainViewUrl(), app.whenReady()])
    .then(([url]) => start(url))
    .catch(failStartup);
}

void boot();
