import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { app, BrowserWindow, screen, shell, type Rectangle } from "electron";

import { log } from "./log";

/** What the window remembers between launches, in `window-state.json`. */
type WindowState = { bounds: Rectangle | null; maximized: boolean; dark: boolean };

const TITLE_BAR_HEIGHT = 40;
const COLORS = {
  light: { background: "#ffffff", symbol: "#171717" },
  dark: { background: "#070707", symbol: "#fafafa" },
};

const RELOAD_DELAY_MS = 500;
const RELOAD_WINDOW_MS = 60_000;
const MAX_RELOADS = 3;
const RECOVERABLE = new Set(["crashed", "oom", "killed", "abnormal-exit"]);

const statePath = () => join(app.getPath("userData"), "window-state.json");

function readState(): WindowState {
  try {
    const saved = JSON.parse(readFileSync(statePath(), "utf8")) as Partial<WindowState>;
    const bounds = saved.bounds;
    const valid =
      !!bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite);
    return {
      bounds: valid ? bounds : null,
      maximized: saved.maximized === true,
      dark: saved.dark === true,
    };
  } catch {
    return { bounds: null, maximized: false, dark: false };
  }
}

function writeState(state: WindowState) {
  try {
    writeFileSync(`${statePath()}.tmp`, JSON.stringify(state));
    renameSync(`${statePath()}.tmp`, statePath());
  } catch (error) {
    log(`[window] could not save its position: ${error}`);
  }
}

/** True when `bounds` lies wholly inside one of `screens`, so a window restored there can be seen and dragged. */
export function fitsOnScreen(bounds: Rectangle, screens: readonly Rectangle[]) {
  return screens.some(
    (area) =>
      bounds.x >= area.x &&
      bounds.y >= area.y &&
      bounds.x + bounds.width <= area.x + area.width &&
      bounds.y + bounds.height <= area.y + area.height
  );
}

/**
 * Plans the next reload of a crashed page. Reloads wait 500 ms, and at most three start in any minute, so a page
 * that keeps crashing backs off instead of spinning. `reloads` holds the start times of earlier reloads.
 */
export function planReload(reloads: readonly number[], now: number) {
  const recent = reloads.filter((at) => now - at < RELOAD_WINDOW_MS);
  const oldest = recent.length >= MAX_RELOADS ? recent[recent.length - MAX_RELOADS] : undefined;
  const delay =
    oldest === undefined
      ? RELOAD_DELAY_MS
      : Math.max(RELOAD_DELAY_MS, oldest + RELOAD_WINDOW_MS - now);
  return { delay, reloads: [...recent, now + delay] };
}

/** Opens https links in the default browser. Anything else could launch a program, so it is dropped. */
export function openExternal(url: string) {
  if (URL.parse(url)?.protocol === "https:") void shell.openExternal(url);
}

const titleBarOverlay = (dark: boolean) => ({
  color: "#00000000",
  symbolColor: COLORS[dark ? "dark" : "light"].symbol,
  height: TITLE_BAR_HEIGHT,
});

declare const FACEID_CHANNEL: string;
declare const FACEID_PRODUCT_NAME: string;

/**
 * Opens the app's one window on `url`. It remembers its position and theme, keeps the page on `url`'s origin,
 * and reloads the page after a crash.
 */
export function createMainWindow(url: string) {
  const origin = new URL(url).origin;
  const state = readState();
  const bounds =
    state.bounds &&
    fitsOnScreen(
      state.bounds,
      screen.getAllDisplays().map((display) => display.workArea)
    )
      ? state.bounds
      : { width: 1366, height: 820 };

  const iconRoot = FACEID_CHANNEL === "dev" ? app.getAppPath() : process.resourcesPath;
  const icon = join(iconRoot, "assets", process.platform === "win32" ? "icon.ico" : "icon.png");

  const window = new BrowserWindow({
    ...bounds,
    title: FACEID_PRODUCT_NAME,
    icon,
    minWidth: 800,
    minHeight: 600,
    show: false,
    backgroundColor: COLORS[state.dark ? "dark" : "light"].background,
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    ...(process.platform === "darwin"
      ? { trafficLightPosition: { x: 16, y: 13 } }
      : { titleBarOverlay: titleBarOverlay(state.dark) }),
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs") },
  });

  // With a hidden title bar on Windows the window reports itself a few pixels larger than it was opened at.
  // Saving the report as is would grow the window on every launch.
  const opened = window.getBounds();
  const extraWidth = opened.width - bounds.width;
  const extraHeight = opened.height - bounds.height;

  window.on("page-title-updated", (event) => event.preventDefault());
  // Shown before the page loads, in the remembered theme's color, so a switch never leaves an empty desktop.
  if (state.maximized) window.maximize();
  window.show();
  window.on("close", () => {
    const normal = window.getNormalBounds();
    state.bounds = {
      ...normal,
      width: normal.width - extraWidth,
      height: normal.height - extraHeight,
    };
    state.maximized = window.isMaximized();
    writeState(state);
  });

  // Links that open a new window, or move this one off the app, go to the default browser.
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    openExternal(target);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, target) => {
    if (URL.parse(target)?.origin === origin) return;
    event.preventDefault();
    openExternal(target);
  });

  let reloads: number[] = [];
  window.webContents.on("render-process-gone", (_event, { reason, exitCode }) => {
    if (!RECOVERABLE.has(reason)) {
      log(`[window] page stopped: ${reason} (${exitCode})`);
      return;
    }

    const plan = planReload(reloads, Date.now());
    reloads = plan.reloads;
    log(`[window] page ${reason} (${exitCode}). Reloading in ${plan.delay} ms.`);
    setTimeout(() => {
      if (window.isDestroyed()) return;
      window.loadURL(url).catch((error: unknown) => log(`[window] reload: ${error}`));
    }, plan.delay);
  });

  return {
    window,
    setDark(dark: boolean) {
      state.dark = dark;
      window.setBackgroundColor(COLORS[dark ? "dark" : "light"].background);
      if (process.platform !== "darwin") window.setTitleBarOverlay(titleBarOverlay(dark));
    },
  };
}
