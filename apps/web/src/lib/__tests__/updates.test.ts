import { createTranslator } from "use-intl";
import { describe, expect, test } from "vite-plus/test";

import { installerFile, installerUrl, isChannel } from "../../../../desktop/src/main/installer-url";
import { MESSAGES, type Locale, type MessageKey } from "../i18n";
import {
  CHANNEL_LABELS,
  checkStatus,
  shortVersion,
  switchStatus,
  updateButton,
  type Channel,
  type UpdateState,
} from "../updates";

const labelOf = (locale: Locale) => {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "general" });
  return (channel: Channel) => t(CHANNEL_LABELS[channel] ?? "updates.dev");
};

const buttonText = (update: UpdateState, current = "canary", locale: Locale = "en") => {
  const button = updateButton(update, current, labelOf(locale));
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
    expect(buttonText(update, "canary", "vi")).toBe("Cập nhật lên 0.1.3-canary.5");
    expect(updateButton(update, "canary")?.action).toBe("download");
  });

  test("shows progress, unpack state, and switch labels while downloading", () => {
    const same = { status: "downloading", channel: "canary", progress: 42 } as const;
    expect(buttonText(same, "canary")).toBe("Downloading 42%");
    expect(updateButton(same, "canary")?.action).toBeUndefined();

    const other = { status: "downloading", channel: "stable", progress: 42 } as const;
    expect(buttonText(other, "canary")).toBe("Downloading Stable 42%");

    const unpacking = { status: "downloading", channel: "stable", progress: 100 } as const;
    expect(buttonText(unpacking, "canary")).toBe("Preparing the update…");
  });

  test("restarts only when the update or switch build is ready", () => {
    const same = { status: "ready", channel: "canary", version: "0.1.3-canary.5" } as const;
    expect(buttonText(same, "canary")).toBe("Restart to update");
    expect(updateButton(same, "canary")?.action).toBe("restart");

    const other = { status: "ready", channel: "stable", version: "0.2.1" } as const;
    expect(buttonText(other, "canary")).toBe("Restart to switch to Stable");
    expect(updateButton(other, "canary")?.action).toBe("restart");
  });

  test("shows no button while the channel has no release", () => {
    expect(updateButton({ status: "unpublished" }, "canary")).toBeNull();
  });

  test("retries the download after an error", () => {
    const update = {
      status: "error",
      channel: "canary",
      reason: "failed",
      message: "Failed to download update: offline",
    } as const;
    expect(buttonText(update)).toBe("Update failed. Retry");
    expect(updateButton(update, "canary")?.action).toBe("download");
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
    [{ status: "downloading", channel: "canary", progress: 7 }, true, "Downloading 7%"],
    [{ status: "downloading", channel: "canary", progress: 100 }, true, "Preparing the update…"],
    [{ status: "downloading", channel: "stable", progress: 7 }, true, null],
    [
      { status: "ready", channel: "canary", version: "0.1.3-canary.7" },
      true,
      "The update is ready. Use Restart to update in the title bar.",
    ],
    [
      { status: "error", channel: "canary", reason: "failed", message: "offline" },
      true,
      "Update failed: offline",
    ],
    [
      { status: "unpublished" },
      true,
      "No update has been published on this channel yet. Check again later.",
    ],
  ];
  test.each(states)("%j after asking=%s", (update, asked, expected) => {
    expect(text(checkStatus(update, "canary", asked))).toBe(expected);
  });
});

describe("About dialog switch line", () => {
  const states: [UpdateState, boolean, string | null][] = [
    [{ status: "idle" }, false, null],
    [
      { status: "idle" },
      true,
      "The installer download opened in your browser. Install it to switch, then sign in again.",
    ],
    [{ status: "downloading", channel: "stable", progress: 40 }, false, "Downloading Stable 40%"],
    [{ status: "downloading", channel: "stable", progress: 100 }, false, "Preparing the update…"],
    [
      { status: "ready", channel: "stable", version: "0.2.1" },
      false,
      "Restart to switch to Stable",
    ],
    [
      {
        status: "error",
        channel: "stable",
        reason: "not-published",
        message: "Not published yet: x",
      },
      false,
      "That channel has no installer published yet. This app stays on its current channel.",
    ],
    [
      {
        status: "error",
        channel: "stable",
        reason: "failed",
        message: "The download was cut short",
      },
      false,
      "Could not switch channel: The download was cut short. This app stays on its current channel.",
    ],
  ];
  test.each(states)("%j opened=%s", (update, opened, expected) => {
    expect(text(switchStatus(update, "canary", opened, labelOf("en")))).toBe(expected);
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
