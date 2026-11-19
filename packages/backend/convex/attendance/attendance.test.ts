import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { backend, signedInAs } from "../../test/backend";
import { api } from "../_generated/api";
import { clubDate } from "../shared/clubDate";

// The workpool schedules the Sheet write; fake timers keep it from running during the test.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const member = { studentId: "22520001", name: "Nguyen Van An", embeddings: [], updatedBy: "u" };

describe("attendance.mark", () => {
  test("rejects a caller who is not signed in", async () => {
    const t = backend();
    await expect(
      t.mutation(api.attendance.mutations.mark, { studentId: "1" })
    ).rejects.toMatchObject({
      data: { key: "errors.not_signed_in" },
    });
  });

  test("rejects a signed-in account with no staff role", async () => {
    const staff = await signedInAs(backend(), null);
    await expect(
      staff.mutation(api.attendance.mutations.mark, { studentId: "1" })
    ).rejects.toMatchObject({
      data: { key: "errors.no_access" },
    });
  });

  test("rejects a student ID with no Face ID", async () => {
    const staff = await signedInAs(backend(), "attendance");
    await expect(
      staff.mutation(api.attendance.mutations.mark, { studentId: "99999999" })
    ).rejects.toMatchObject({ data: { key: "errors.attendance.face_id_not_found" } });
  });

  test("marks a member once per day, however many times it is called", async () => {
    const t = backend();
    await t.run((ctx) => ctx.db.insert("members", member));
    const staff = await signedInAs(t, "attendance");

    const first = await staff.mutation(api.attendance.mutations.mark, {
      studentId: member.studentId,
    });
    const second = await staff.mutation(api.attendance.mutations.mark, {
      studentId: member.studentId,
    });

    expect(first.created).toBe(true);
    expect(second).toEqual({ id: first.id, created: false });
    const rows = await staff.query(api.attendance.queries.byDate, { date: clubDate() });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      studentId: member.studentId,
      name: member.name,
      sheet: { status: "pending", attempts: 0 },
    });
  });

  test("with latest, moves today's mark to the newest time", async () => {
    const t = backend();
    await t.run((ctx) => ctx.db.insert("members", member));
    const staff = await signedInAs(t, "attendance");

    const first = await staff.mutation(api.attendance.mutations.mark, {
      studentId: member.studentId,
    });
    const later = Date.now() + 60_000;
    vi.setSystemTime(later);
    const second = await staff.mutation(api.attendance.mutations.mark, {
      studentId: member.studentId,
      latest: true,
    });

    expect(second).toEqual({ id: first.id, created: false });
    const rows = await staff.query(api.attendance.queries.byDate, { date: clubDate() });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.markedAt).toBe(later);
  });
});
