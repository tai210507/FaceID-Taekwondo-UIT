import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, jest, mock, test } from "bun:test";

import type { SwitchState, UpdateState } from "./updates";

const userData = mkdtempSync(join(tmpdir(), "faceid-updates-"));
const openExternal = mock(async (_url: string) => {});

class FakeToken {
  cancelled = false;
  cancel() {
    this.cancelled = true;
  }
}

type Feed = {
  provider: string;
  url?: string;
  useMultipleRangeRequest?: boolean;
};

/** electron-updater's autoUpdater, reduced to what updates.ts drives. */
class FakeUpdater extends EventEmitter {
  allowDowngrade = false;
  autoDownload = true;
  autoInstallOnAppQuit = true;
  channel: string | null = null;
  feeds: Feed[] = [];
  offered = "0.3.0-canary.1";
  notes: string | null = null;
  checkForUpdates = mock(async () => ({
    isUpdateAvailable: true,
    updateInfo: { version: this.offered, ...(this.notes && { releaseNotes: this.notes }) },
  }));
  downloadUpdate = mock(async (_token?: FakeToken) => [] as string[]);
  quitAndInstall = mock((_isSilent: boolean, _isForceRunAfter: boolean) => {});
  setFeedURL(feed: Feed) {
    this.feeds.push(feed);
  }
  feed() {
    return this.feeds.at(-1);
  }
}
const autoUpdater = new FakeUpdater();

// Bun keeps module mocks across test files, so this one also covers what window.test.ts loads.
mock.module("electron", () => ({
  app: { getVersion: () => "0.2.0", getPath: () => userData },
  BrowserWindow: class {},
  screen: {},
  shell: { openExternal },
}));
mock.module("electron-updater", () => ({
  default: { autoUpdater },
  CancellationToken: FakeToken,
}));
mock.module("./log", () => ({ log: () => {} }));

const { startUpdates } = await import("./updates");

const platform = process.platform;
const setPlatform = (value: string) => Object.defineProperty(process, "platform", { value });

function start() {
  const switches: SwitchState[] = [];
  const updates: UpdateState[] = [];
  const actions = startUpdates(
    ({ update, switching }) => {
      if (switches.at(-1) !== switching) switches.push(switching);
      if (updates.at(-1) !== update) updates.push(update);
    },
    () => {}
  );
  return { actions, switches, updates };
}

beforeEach(() => {
  Object.assign(globalThis, {
    FACEID_CHANNEL: "stable",
    FACEID_UPDATES_URL: "https://faceid.example/stable",
  });

  jest.useFakeTimers();
  jest.clearAllTimers();
  setPlatform("win32");
  autoUpdater.removeAllListeners();
  autoUpdater.feeds = [];
  autoUpdater.allowDowngrade = false;
  autoUpdater.offered = "0.3.0-canary.1";
  autoUpdater.notes = null;
  autoUpdater.checkForUpdates.mockClear();
  autoUpdater.downloadUpdate.mockClear();
  autoUpdater.quitAndInstall.mockClear();
  openExternal.mockClear();
});

afterAll(() => {
  jest.useRealTimers();
  setPlatform(platform);
  rmSync(userData, { recursive: true, force: true });
});

describe("switching channels on Windows", () => {
  test("updates in place from the other channel's folder and relaunches silently", async () => {
    const { actions, switches } = start();
    let downgradeDuringSwitch = false;
    autoUpdater.downloadUpdate.mockImplementationOnce(async () => {
      downgradeDuringSwitch = autoUpdater.allowDowngrade;
      autoUpdater.emit("download-progress", { percent: 42.7 });
      return [];
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(switches).toEqual([
      { status: "downloading", progress: 0 },
      { status: "downloading", progress: 42 },
      { status: "starting" },
    ]);
    expect(downgradeDuringSwitch).toBe(true);
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(readFileSync(join(userData, "pending-update"), "utf8")).toBe("0.3.0-canary.1");
  });

  test("requests single ranges from the canary feed", async () => {
    const { actions } = start();
    let feed: Feed | undefined;
    autoUpdater.checkForUpdates.mockImplementationOnce(async () => {
      feed = autoUpdater.feed();
      return { isUpdateAvailable: true, updateInfo: { version: "0.3.0-canary.1" } };
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(feed).toEqual({
      provider: "generic",
      url: "https://faceid.example/canary",
      useMultipleRangeRequest: false,
    });
  });

  test("can switch back to an older stable build", async () => {
    Object.assign(globalThis, {
      FACEID_CHANNEL: "canary",
      FACEID_UPDATES_URL: "https://faceid.example/canary",
    });
    const { actions } = start();
    autoUpdater.offered = "0.1.9";

    await actions["switch-channel"]({ channel: "stable" });

    expect(autoUpdater.feeds[0]?.url).toBe("https://faceid.example/stable");
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("refuses a feed whose version belongs to the other channel, then restores normal updates", async () => {
    const { actions, switches } = start();
    autoUpdater.offered = "0.2.1";

    await actions["switch-channel"]({ channel: "canary" });

    expect(switches.at(-1)).toMatchObject({ status: "error", reason: "failed" });
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();
    expect(autoUpdater.feed()).toEqual({
      provider: "generic",
      url: "https://faceid.example/stable",
      useMultipleRangeRequest: false,
    });
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("reports a channel with no release as not published", async () => {
    const { actions, switches } = start();
    autoUpdater.checkForUpdates.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Cannot find channel"), {
        code: "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND",
      });
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(switches.at(-1)).toMatchObject({ status: "error", reason: "not-published" });
  });

  test("goes back to idle when staff cancel the download", async () => {
    const { actions, switches } = start();
    autoUpdater.downloadUpdate.mockImplementationOnce(async (token) => {
      actions["cancel-switch"]({});
      expect(token?.cancelled).toBe(true);
      return [];
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(switches.at(-1)).toEqual({ status: "idle" });
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    expect(autoUpdater.feed()?.provider).toBe("generic");
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("keeps a downloaded update available for restart until installed", async () => {
    const { actions } = start();
    autoUpdater.offered = "0.2.1";
    await actions.check({});
    await actions.download({});
    await actions["switch-channel"]({ channel: "canary" });

    expect(autoUpdater.feeds).toHaveLength(0);
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    actions.restart({});
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
  });

  test("keeps the background check and manual updates off the updater while it switches", async () => {
    const { actions } = start();
    const check = Promise.withResolvers<{
      isUpdateAvailable: boolean;
      updateInfo: { version: string };
    }>();
    autoUpdater.checkForUpdates.mockImplementationOnce(() => check.promise);

    const switched = actions["switch-channel"]({ channel: "canary" });
    jest.advanceTimersByTime(15_000);
    await actions.check({});
    await actions.download({});
    check.resolve({ isUpdateAvailable: true, updateInfo: { version: "0.3.0-canary.1" } });
    await switched;

    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  });
});

test("opens the other channel's installer in the browser on Linux", async () => {
  setPlatform("linux");
  const { actions, switches } = start();

  await actions["switch-channel"]({ channel: "canary" });

  expect(openExternal).toHaveBeenCalledWith(
    `https://faceid.example/canary/linux-${process.arch}-TaekwondoUITFaceID-canary.AppImage`
  );
  expect(switches).toEqual([{ status: "opened" }]);
  expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
});

describe("release notes", () => {
  test("follow the update from available through download to ready", async () => {
    const { actions, updates } = start();
    autoUpdater.offered = "0.2.1";
    autoUpdater.notes = "## Fixes\n- Faster check-in";
    autoUpdater.downloadUpdate.mockImplementationOnce(async () => {
      autoUpdater.emit("download-progress", { percent: 55.2 });
      return [];
    });

    await actions.check({});
    await actions.download({});

    const notes = { version: "0.2.1", releaseNotes: "## Fixes\n- Faster check-in" };
    expect(updates).toEqual([
      { status: "checking" },
      { status: "available", ...notes },
      { status: "downloading", progress: 0, ...notes },
      { status: "downloading", progress: 55, ...notes },
      { status: "ready", ...notes },
    ]);
  });

  test("replaces old notes if the offer changes before download", async () => {
    const { actions, updates } = start();
    autoUpdater.notes = "Old notes";
    await actions.check({});

    autoUpdater.offered = "0.3.0-canary.2";
    autoUpdater.notes = "New notes";
    await actions.download({});

    const latest = { version: "0.3.0-canary.2", releaseNotes: "New notes" };
    expect(updates.at(-2)).toEqual({ status: "downloading", progress: 0, ...latest });
    expect(updates.at(-1)).toEqual({ status: "ready", ...latest });
  });

  test("clears the previous release's notes when a later manifest has none", async () => {
    const { actions, updates } = start();
    autoUpdater.notes = "First";
    await actions.check({});

    autoUpdater.offered = "0.3.0-canary.2";
    autoUpdater.notes = null;
    await actions.check({});

    expect(updates.at(-1)).toEqual({ status: "available", version: "0.3.0-canary.2" });
  });
});
