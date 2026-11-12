import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { backend } from "../../test/backend";
import { internal } from "../_generated/api";
import { LOCK_MS } from "./lease";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("sheet lock", () => {
  test("a second owner is blocked while the lease is held", async () => {
    const t = backend();
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "a" })).toBe(true);
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "b" })).toBe(false);
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "a" })).toBe(true);
  });

  test("another owner can take it once it is freed", async () => {
    const t = backend();
    await t.mutation(internal.sheets.lease.takeLock, { owner: "a" });
    await t.mutation(internal.sheets.lease.freeLock, { owner: "a" });
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "b" })).toBe(true);
  });

  test("only the holder can free it", async () => {
    const t = backend();
    await t.mutation(internal.sheets.lease.takeLock, { owner: "a" });
    await t.mutation(internal.sheets.lease.freeLock, { owner: "b" });
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "b" })).toBe(false);
  });

  test("another owner can take it after the lease expires", async () => {
    const t = backend();
    await t.mutation(internal.sheets.lease.takeLock, { owner: "a" });
    vi.advanceTimersByTime(LOCK_MS - 1_000);
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "b" })).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(await t.mutation(internal.sheets.lease.takeLock, { owner: "b" })).toBe(true);
  });
});

describe("sheet settings", () => {
  const target = { spreadsheetId: "sheet-1", tab: "Tab", updatedBy: "u" };

  test("saving a new target bumps the version", async () => {
    const t = backend();
    const first = await t.mutation(internal.sheets.mutations.saveSettings, {
      ...target,
      expectedVersion: 0,
    });
    expect(first).toEqual({ spreadsheetId: "sheet-1", tab: "Tab", version: 1 });
    const second = await t.mutation(internal.sheets.mutations.saveSettings, {
      ...target,
      tab: "Other",
      expectedVersion: 1,
    });
    expect(second).toMatchObject({ tab: "Other", version: 2 });
  });

  test("saving the target that is already set changes nothing", async () => {
    const t = backend();
    await t.mutation(internal.sheets.mutations.saveSettings, { ...target, expectedVersion: 0 });
    const again = await t.mutation(internal.sheets.mutations.saveSettings, {
      ...target,
      expectedVersion: 1,
    });
    expect(again.version).toBe(1);
    expect(await t.query(internal.sheets.queries.settings, {})).toMatchObject({ version: 1 });
  });

  test("a stale version is rejected and the saved target is kept", async () => {
    const t = backend();
    await t.mutation(internal.sheets.mutations.saveSettings, { ...target, expectedVersion: 0 });
    await expect(
      t.mutation(internal.sheets.mutations.saveSettings, {
        ...target,
        tab: "Other",
        expectedVersion: 0,
      })
    ).rejects.toMatchObject({ data: { key: "errors.sheet.settings_conflict" } });
    expect(await t.query(internal.sheets.queries.settings, {})).toMatchObject({
      tab: "Tab",
      version: 1,
    });
  });
});
