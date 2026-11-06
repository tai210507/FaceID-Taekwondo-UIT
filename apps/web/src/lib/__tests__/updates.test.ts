import { createTranslator } from "use-intl";
import { describe, expect, test } from "vite-plus/test";

import { MESSAGES, type Locale } from "../i18n";
import { shortVersion, updateButton, type UpdateState } from "../updates";

const buttonText = (update: UpdateState, locale: Locale = "en") => {
  const button = updateButton(update);
  if (!button) return null;
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "general" });
  return t(button.key, button.values);
};

describe("shortVersion", () => {
  test("folds the nightly number into a fourth part", () => {
    expect(shortVersion("0.1.3-nightly.4")).toBe("0.1.3.4");
    expect(shortVersion("0.1.3-nightly.12")).toBe("0.1.3.12");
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
    const update = { status: "available", version: "0.1.3-nightly.5" } as const;
    expect(buttonText(update)).toBe("Update to 0.1.3-nightly.5");
    expect(buttonText(update, "vi")).toBe("Cập nhật lên 0.1.3-nightly.5");
    expect(updateButton(update)?.action).toBe("download");
  });

  test("shows progress and takes no click while downloading", () => {
    const update = { status: "downloading", progress: 42 } as const;
    expect(buttonText(update)).toBe("Downloading 42%");
    expect(updateButton(update)?.action).toBeUndefined();
  });

  test("restarts only when the update is ready", () => {
    const update = { status: "ready", version: "0.1.3-nightly.5" } as const;
    expect(buttonText(update)).toBe("Restart to update");
    expect(updateButton(update)?.action).toBe("restart");
  });

  test("retries the download after an error", () => {
    const update = { status: "error", message: "Failed to download update: offline" } as const;
    expect(buttonText(update)).toBe("Update failed. Retry");
    expect(updateButton(update)?.action).toBe("download");
  });
});
