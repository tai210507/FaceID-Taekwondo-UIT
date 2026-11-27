import { describe, expect, mock, test } from "bun:test";

// The rules under test are plain functions. The rest of the module needs a running Electron.
mock.module("electron", () => ({ app: {}, BrowserWindow: class {}, screen: {}, shell: {} }));
const { fitsOnScreen, planReload } = await import("./window");

describe("planReload", () => {
  test("reloads soon after the first crashes", () => {
    const first = planReload([], 0);
    const second = planReload(first.reloads, 10_000);
    const third = planReload(second.reloads, 20_000);
    expect([first.delay, second.delay, third.delay]).toEqual([500, 500, 500]);
  });

  test("waits for the oldest reload to leave the minute once three have run", () => {
    let reloads: number[] = [];
    for (const at of [0, 1_000, 2_000]) reloads = planReload(reloads, at).reloads;

    const fourth = planReload(reloads, 3_000);
    expect(fourth.delay).toBe(500 + 60_000 - 3_000);
  });

  test("forgets reloads older than a minute", () => {
    let reloads: number[] = [];
    for (const at of [0, 1_000, 2_000]) reloads = planReload(reloads, at).reloads;

    expect(planReload(reloads, 120_000).delay).toBe(500);
  });
});

describe("fitsOnScreen", () => {
  const laptop = { x: 0, y: 0, width: 1920, height: 1040 };
  const projector = { x: 1920, y: 0, width: 1280, height: 720 };

  test("keeps a window that lies on a connected screen", () => {
    expect(fitsOnScreen({ x: 2000, y: 50, width: 1000, height: 600 }, [laptop, projector])).toBe(
      true
    );
  });

  test("drops a window left on a screen that is no longer connected", () => {
    expect(fitsOnScreen({ x: 2000, y: 50, width: 1000, height: 600 }, [laptop])).toBe(false);
  });

  test("drops a window that hangs off the screen's edge", () => {
    expect(fitsOnScreen({ x: 1500, y: 0, width: 1000, height: 600 }, [laptop])).toBe(false);
  });
});
