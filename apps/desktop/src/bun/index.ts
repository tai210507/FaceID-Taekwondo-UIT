import { dlopen, FFIType, ptr } from "bun:ffi";
import { join, normalize } from "node:path";

import Electrobun, { BrowserWindow, PATHS, Updater, Utils } from "electrobun/main";

import { startUpdates, type HostMessage } from "./updates";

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
        ""
      );
      const file = Bun.file(join(root, path));
      if (!path.startsWith("..") && path !== "" && (await file.exists())) return new Response(file);
      // Without this, WebView2 can keep showing the old index.html after an update.
      return new Response(Bun.file(join(root, "index.html")), {
        headers: { "Cache-Control": "no-cache" },
      });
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
  title: "Taekwondo UIT – Face ID",
  url: await getMainViewUrl(),
  frame: { width: 1366, height: 820, x: 120, y: 120 },
  titleBarStyle: "hiddenInset",
  // An offset from AppKit's default (x 8, centered in a 28 pt bar). It puts the lights at x 16, centered in the web
  // app's 40 px title bar. Ignored on Windows and Linux.
  trafficLightOffset: { x: 8, y: 6 },
});

// Electrobun leaves the window without an icon, so the taskbar falls back to Windows' per-path icon cache,
// which keeps showing an old icon after a rebuild. mainWindow.ptr is the HWND on Windows.
if (process.platform === "win32" && mainWindow.ptr) {
  const { symbols: user32 } = dlopen("user32.dll", {
    LoadImageW: {
      args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.i32, FFIType.i32, FFIType.u32],
      returns: FFIType.ptr,
    },
    SendMessageW: {
      args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.ptr],
      returns: FFIType.ptr,
    },
  });
  const icoPath = Buffer.from(`${join(PATHS.RESOURCES_FOLDER, "app.ico")}\0`, "utf16le");
  const IMAGE_ICON = 1,
    LR_LOADFROMFILE = 0x10,
    WM_SETICON = 0x80;
  for (const [iconKind, size] of [
    [1, 256],
    [0, 32],
  ] as const) {
    const icon = user32.LoadImageW(null, ptr(icoPath), IMAGE_ICON, size, size, LR_LOADFROMFILE);
    if (icon) user32.SendMessageW(mainWindow.ptr, WM_SETICON, iconKind, icon);
  }
}

const GWL_STYLE = -16;
const WS_SYSMENU = 0x00080000n;
const WS_MINIMIZEBOX = 0x00020000n;
const WS_MAXIMIZEBOX = 0x00010000n;
// SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED
const SWP_REFRESH_FRAME = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020;
const SW_MAXIMIZE = 3;
const SW_MINIMIZE = 6;
const SW_RESTORE = 9;

const user32 =
  process.platform === "win32"
    ? dlopen("user32.dll", {
        GetWindowLongPtrW: { args: [FFIType.ptr, FFIType.i32], returns: FFIType.i64 },
        SetWindowLongPtrW: { args: [FFIType.ptr, FFIType.i32, FFIType.i64], returns: FFIType.i64 },
        SetWindowPos: {
          args: [
            FFIType.ptr,
            FFIType.ptr,
            FFIType.i32,
            FFIType.i32,
            FFIType.i32,
            FFIType.i32,
            FFIType.u32,
          ],
          returns: FFIType.i32,
        },
        ShowWindow: { args: [FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
        IsZoomed: { args: [FFIType.ptr], returns: FFIType.i32 },
      }).symbols
    : null;

/** Call once after the window exists. Idempotent. */
export function enableNativeCaptionStyles() {
  if (!user32 || !mainWindow.ptr) return;
  const style = user32.GetWindowLongPtrW(mainWindow.ptr, GWL_STYLE) as bigint;
  user32.SetWindowLongPtrW(
    mainWindow.ptr,
    GWL_STYLE,
    style | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX
  );
  // Make Windows re-read the frame so the new style takes effect.
  user32.SetWindowPos(mainWindow.ptr, null, 0, 0, 0, 0, SWP_REFRESH_FRAME);
}

function toggleMaximize() {
  if (!user32 || !mainWindow.ptr) {
    return mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  }
  user32.ShowWindow(mainWindow.ptr, user32.IsZoomed(mainWindow.ptr) ? SW_RESTORE : SW_MAXIMIZE);
}

const WINDOW_ACTIONS: Record<string, () => unknown> = {
  minimize: () =>
    user32 && mainWindow.ptr
      ? user32.ShowWindow(mainWindow.ptr, SW_MINIMIZE)
      : mainWindow.minimize(),
  "toggle-maximize": toggleMaximize,
  close: () => mainWindow.close(),
};

const ACTIONS: Record<string, Record<string, (message: HostMessage) => unknown>> = {
  window: WINDOW_ACTIONS,
  // apps/web/src/lib/updates.ts listens for this event.
  update: await startUpdates((app, update, switching) =>
    mainWindow.webview.executeJavascript(
      `window.dispatchEvent(new CustomEvent("faceid:updates", { detail: ${JSON.stringify({ app, update, switching })} }))`
    )
  ),
};

Electrobun.events.on("host-message", (event: { data: { detail: unknown } }) => {
  const message = event.data.detail as
    | (HostMessage & { type?: unknown; url?: unknown; action?: unknown })
    | null;
  const actions =
    typeof message?.type === "string" && Object.hasOwn(ACTIONS, message.type)
      ? ACTIONS[message.type]
      : undefined;
  if (actions && typeof message?.action === "string" && Object.hasOwn(actions, message.action))
    actions[message.action]?.(message);
  if (message?.type !== "open-external" || typeof message.url !== "string") return;
  const url = URL.parse(message.url);
  if (url?.protocol === "https:") Utils.openExternal(url.href);
});

mainWindow.webview.on("dom-ready", () => {
  enableNativeCaptionStyles();
  const { width, height } = mainWindow.getSize();
  mainWindow.setSize(width, height - 1);
  mainWindow.setSize(width, height);
});

console.log("Electrobun desktop shell started.");
