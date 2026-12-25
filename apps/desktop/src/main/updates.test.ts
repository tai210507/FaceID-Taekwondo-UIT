import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, jest, mock, test } from "bun:test";

import { channelOf, compareVersions } from "./prepare";
import type { UpdateState } from "./updates";

const userData = mkdtempSync(join(tmpdir(), "faceid-updates-"));
const openExternal = mock(async (_url: string) => {});

let installed = "0.2.0";
let published: { tag_name: string; body: string | null }[] = [];
const netFetch = mock(async (_url: string, _init?: RequestInit) => Response.json(published));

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
    updateInfo: {
      version: this.offered,
      sha512: "fake-sha512",
      ...(this.notes && { releaseNotes: this.notes }),
    },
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
  app: { getVersion: () => installed, getPath: () => userData, quit: () => {} },
  BrowserWindow: class {},
  net: { fetch: netFetch },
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
  const updates: UpdateState[] = [];
  const actions = startUpdates(
    ({ update }) => {
      if (updates.at(-1) !== update) updates.push(update);
    },
    () => {}
  );
  return { actions, updates };
}

beforeEach(() => {
  Object.assign(globalThis, {
    FACEID_CHANNEL: "stable",
    FACEID_UPDATES_URL: "https://faceid.example/stable",
    FACEID_INSTALL_NAME: "Taekwondo UIT Face ID",
    FACEID_UNINSTALL_GUID: "d0e1224e-26ba-4d95-a45e-40a69e44ffc3",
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
  netFetch.mockClear();
  installed = "0.2.0";
  published = [];
});

afterAll(() => {
  jest.useRealTimers();
  setPlatform(platform);
  rmSync(userData, { recursive: true, force: true });
});

describe("version helpers", () => {
  test("detects channel from semver string", () => {
    expect(channelOf("0.2.2-canary.1")).toBe("canary");
    expect(channelOf("0.2.2")).toBe("stable");
  });

  test("orders stable above canary of the same base and compares canary numbers numerically", () => {
    expect(compareVersions("0.2.2", "0.2.2-canary.9")).toBeGreaterThan(0);
    expect(compareVersions("0.2.2-canary.10", "0.2.2-canary.2")).toBeGreaterThan(0);
    expect(compareVersions("0.2.3-canary.1", "0.2.2")).toBeGreaterThan(0);
    expect(compareVersions("0.2.2", "0.2.2")).toBe(0);
  });
});

describe("switching channels on Windows", () => {
  test("downloads in the background and waits for restart before installing", async () => {
    const { actions, updates } = start();
    let downgradeDuringSwitch = false;
    autoUpdater.downloadUpdate.mockImplementationOnce(async () => {
      downgradeDuringSwitch = autoUpdater.allowDowngrade;
      autoUpdater.emit("download-progress", { percent: 42.7 });
      return [];
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(updates).toEqual([
      { status: "downloading", channel: "canary", progress: 0 },
      { status: "downloading", channel: "canary", progress: 0, version: "0.3.0-canary.1" },
      { status: "downloading", channel: "canary", progress: 42, version: "0.3.0-canary.1" },
      { status: "ready", channel: "canary", version: "0.3.0-canary.1" },
    ]);
    expect(downgradeDuringSwitch).toBe(true);
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();

    await actions.restart({});
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(readFileSync(join(userData, "pending-update"), "utf8")).toBe("0.3.0-canary.1");
  });

  test("requests single ranges from the canary feed", async () => {
    const { actions } = start();
    let feed: Feed | undefined;
    autoUpdater.checkForUpdates.mockImplementationOnce(async () => {
      feed = autoUpdater.feed();
      return {
        isUpdateAvailable: true,
        updateInfo: { version: "0.3.0-canary.1", sha512: "fake-sha512" },
      };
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
    await actions.restart({});

    expect(autoUpdater.feeds[0]?.url).toBe("https://faceid.example/stable");
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("refuses a feed whose version belongs to the other channel, then restores normal updates", async () => {
    const { actions, updates } = start();
    autoUpdater.offered = "0.2.1";

    await actions["switch-channel"]({ channel: "canary" });

    expect(updates.at(-1)).toMatchObject({ status: "error", channel: "canary", reason: "failed" });
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();
    expect(autoUpdater.feed()).toEqual({
      provider: "generic",
      url: "https://faceid.example/stable",
      useMultipleRangeRequest: false,
    });
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("reports a channel with no release as not published", async () => {
    const { actions, updates } = start();
    autoUpdater.checkForUpdates.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Cannot find channel"), {
        code: "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND",
      });
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(updates.at(-1)).toMatchObject({
      status: "error",
      channel: "canary",
      reason: "not-published",
    });
  });

  test("goes back to idle when staff choose the running channel to cancel", async () => {
    const { actions, updates } = start();
    autoUpdater.downloadUpdate.mockImplementationOnce(async (token) => {
      await actions["switch-channel"]({ channel: "stable" });
      expect(token?.cancelled).toBe(true);
      return [];
    });

    await actions["switch-channel"]({ channel: "canary" });

    expect(updates.at(-1)).toEqual({ status: "idle" });
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    expect(autoUpdater.feed()?.provider).toBe("generic");
    expect(autoUpdater.allowDowngrade).toBe(false);
  });

  test("keeps the background check and manual updates off the updater while it switches", async () => {
    const { actions } = start();
    const check = Promise.withResolvers<{
      isUpdateAvailable: boolean;
      updateInfo: { version: string; sha512: string };
    }>();
    autoUpdater.checkForUpdates.mockImplementationOnce(() => check.promise);

    const switched = actions["switch-channel"]({ channel: "canary" });
    jest.advanceTimersByTime(5_000);
    await actions.check({});
    await actions.download({});
    check.resolve({
      isUpdateAvailable: true,
      updateInfo: { version: "0.3.0-canary.1", sha512: "fake-sha512" },
    });
    await switched;

    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  });
});

test("opens the other channel's installer in the browser on Linux", async () => {
  setPlatform("linux");
  const { actions } = start();

  await actions["switch-channel"]({ channel: "canary" });

  expect(openExternal).toHaveBeenCalledWith(
    `https://faceid.example/canary/linux-${process.arch}-TaekwondoUITFaceID-canary.AppImage`
  );
  expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
});

describe("release notes", () => {
  const note = (version: string, markdown: string) => ({ version, markdown });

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

    const notes = { version: "0.2.1", releaseNotes: [note("0.2.1", autoUpdater.notes)] };
    expect(updates).toEqual([
      { status: "checking" },
      { status: "available", ...notes },
      { status: "downloading", channel: "stable", progress: 0, ...notes },
      { status: "downloading", channel: "stable", progress: 55, ...notes },
      { status: "ready", channel: "stable", ...notes },
    ]);
  });

  test("replaces old notes if the offer changes before download", async () => {
    const { actions, updates } = start();
    autoUpdater.notes = "Old notes";
    await actions.check({});

    autoUpdater.offered = "0.3.0-canary.2";
    autoUpdater.notes = "New notes";
    await actions.download({});

    const version = "0.3.0-canary.2";
    const latest = { version, releaseNotes: [note(version, "New notes")] };
    expect(updates.at(-2)).toEqual({
      status: "downloading",
      channel: "stable",
      progress: 0,
      ...latest,
    });
    expect(updates.at(-1)).toEqual({ status: "ready", channel: "stable", ...latest });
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

  test("list every canary after the installed one, newest first", async () => {
    Object.assign(globalThis, { FACEID_CHANNEL: "canary" });
    installed = "0.2.2-canary.2";
    published = [4, 3, 2].map((n) => ({
      tag_name: `faceid@0.2.2-canary.${n}`,
      body: `Notes ${n}`,
    }));
    autoUpdater.offered = "0.2.2-canary.4";
    autoUpdater.notes = "Notes 4";
    const { actions, updates } = start();

    await actions.check({});

    expect(updates.at(-1)).toMatchObject({
      releaseNotes: [note("0.2.2-canary.4", "Notes 4"), note("0.2.2-canary.3", "Notes 3")],
    });
  });
});
