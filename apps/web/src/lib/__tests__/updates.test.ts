import { createTranslator } from "use-intl";
import { describe, expect, test } from "vite-plus/test";

import { MESSAGES, type Locale, type MessageKey } from "../i18n";
import { installerFile, installerUrl, isChannel } from "../../../../desktop/src/main/installer-url";
import {
  checkStatus,
  shortVersion,
  switchStatus,
  updateButton,
  type SwitchState,
  type UpdateState,
} from "../updates";

const buttonText = (update: UpdateState, locale: Locale = "en") => {
  const button = updateButton(update);
  if (!button) return null;
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "general" });
  return t(button.key, button.values);
};

const text = (line: { key: MessageKey; values: Record<string, string | number> } | null) => {
  if (!line) return null;
  const t = createTranslator({ locale: "en", messages: MESSAGES.en, namespace: "general" });
  return t(line.key, line.values);
};

describe("shortVersion", () => {
  test("folds the canary or legacy nightly number into a fourth part", () => {
    expect(shortVersion("0.1.3-canary.4")).toBe("0.1.3.4");
    expect(shortVersion("0.1.3-canary.12")).toBe("0.1.3.12");
    expect(shortVersion("0.1.3-nightly.4")).toBe("0.1.3.4");
  });

  test("keeps a stable version as it is", () => {
    expect(shortVersion("0.1.3")).toBe("0.1.3");
  });
});

describe("update button", () => {
  test("shows nothing while idle or checking", () => {
    expect(buttonText({ status: "idle" })).toBeNull();
    expect(buttonText({ status: "checking" })).toBeNull();
  });

  test("offers the new version and downloads it on click", () => {
    const update = { status: "available", version: "0.1.3-canary.5" } as const;
    expect(buttonText(update)).toBe("Update to 0.1.3-canary.5");
    expect(buttonText(update, "vi")).toBe("Cập nhật lên 0.1.3-canary.5");
    expect(updateButton(update)?.action).toBe("download");
  });

  test("shows progress and takes no click while downloading", () => {
    const update = { status: "downloading", progress: 42 } as const;
    expect(buttonText(update)).toBe("Downloading 42%");
    expect(updateButton(update)?.action).toBeUndefined();
  });

  test("restarts only when the update is ready", () => {
    const update = { status: "ready", version: "0.1.3-canary.5" } as const;
    expect(buttonText(update)).toBe("Restart to update");
    expect(updateButton(update)?.action).toBe("restart");
  });

  test("shows no button while the channel has no release", () => {
    expect(updateButton({ status: "unpublished" })).toBeNull();
  });

  test("retries the download after an error", () => {
    const update = { status: "error", message: "Failed to download update: offline" } as const;
    expect(buttonText(update)).toBe("Update failed. Retry");
    expect(updateButton(update)?.action).toBe("download");
  });
});

describe("About dialog update line", () => {
  const states: [UpdateState, boolean, string | null][] = [
    [{ status: "idle" }, false, null],
    [{ status: "idle" }, true, "You are up to date."],
    [{ status: "checking" }, true, "Checking for updates..."],
    [
      { status: "available", version: "0.1.3-canary.7" },
      true,
      "Version 0.1.3-canary.7 is available. Use the Update button in the title bar to download it.",
    ],
    [{ status: "downloading", progress: 7 }, true, "Downloading 7%"],
    [
      { status: "ready", version: "0.1.3-canary.7" },
      true,
      "The update is ready. Use Restart to update in the title bar.",
    ],
    [{ status: "error", message: "offline" }, true, "Update failed: offline"],
    [
      { status: "unpublished" },
      true,
      "No update has been published on this channel yet. Check again later.",
    ],
  ];
  test.each(states)("%j after asking=%s", (update, asked, expected) => {
    expect(text(checkStatus(update, asked))).toBe(expected);
  });
});

describe("About dialog switch line", () => {
  const states: [SwitchState, string | null][] = [
    [{ status: "idle" }, null],
    [{ status: "downloading", progress: 40 }, "Downloading the installer 40%"],
    [{ status: "starting" }, "Starting the installer. The app will close."],
    [
      { status: "error", reason: "not-published", message: "Not published yet: x" },
      "That channel has no installer published yet. This app stays on its current channel.",
    ],
    [
      { status: "error", reason: "failed", message: "The download was cut short" },
      "Could not switch channel: The download was cut short. This app stays on its current channel.",
    ],
  ];
  test.each(states)("%j", (switching, expected) => {
    expect(text(switchStatus(switching))).toBe(expected);
  });
});

describe("installer URL", () => {
  const canary = "https://faceid.tku.io.vn/canary";
  const stable = "https://faceid.tku.io.vn/stable/";
  const cases: [string, Parameters<typeof installerUrl>[1], string, string, string][] = [
    [
      canary,
      "stable",
      "win32",
      "x64",
      "https://faceid.tku.io.vn/stable/win-x64-Taekwondo-UIT-Face-ID-Setup.exe",
    ],
    [
      canary,
      "stable",
      "win32",
      "arm64",
      "https://faceid.tku.io.vn/stable/win-arm64-Taekwondo-UIT-Face-ID-Setup.exe",
    ],
    [
      stable,
      "canary",
      "win32",
      "x64",
      "https://faceid.tku.io.vn/canary/win-x64-Taekwondo-UIT-Face-ID-Setup.exe",
    ],
    [
      canary,
      "stable",
      "darwin",
      "arm64",
      "https://faceid.tku.io.vn/stable/macos-arm64-TaekwondoUITFaceID.dmg",
    ],
    [
      stable,
      "canary",
      "darwin",
      "x64",
      "https://faceid.tku.io.vn/canary/macos-x64-TaekwondoUITFaceID-canary.dmg",
    ],
    [
      canary,
      "stable",
      "linux",
      "x64",
      "https://faceid.tku.io.vn/stable/linux-x64-TaekwondoUITFaceID.AppImage",
    ],
    [
      stable,
      "canary",
      "linux",
      "arm64",
      "https://faceid.tku.io.vn/canary/linux-arm64-TaekwondoUITFaceID-canary.AppImage",
    ],
  ];
  test.each(cases)("%s -> %s on %s %s", (base, channel, platform, arch, expected) => {
    expect(installerUrl(base, channel, platform, arch)).toBe(expected);
  });

  test("refuses a build with no update server, an unknown CPU or an unknown system", () => {
    expect(() => installerUrl("", "stable", "win32", "x64")).toThrow("no update server");
    expect(() => installerFile("stable", "win32", "ia32")).toThrow("Unsupported CPU");
    expect(() => installerFile("stable", "freebsd", "x64")).toThrow("Unsupported system");
  });

  test("only stable and canary are channels", () => {
    expect([isChannel("stable"), isChannel("canary")]).toEqual([true, true]);
    expect([isChannel("dev"), isChannel(undefined), isChannel("Stable")]).toEqual([
      false,
      false,
      false,
    ]);
  });
});
