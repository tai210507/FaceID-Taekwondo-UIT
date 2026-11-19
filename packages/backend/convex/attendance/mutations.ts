import { v } from "convex/values";

import { mutation } from "../_generated/server";
import { memberByStudentId } from "../members/mutations";
import { clubDate } from "../shared/clubDate";
import { userError } from "../shared/errors";
import { enqueue, enqueueClear, PENDING, retryFailed } from "../sheets/sync";
import { requireStaff } from "../staff/access";

/**
 * Marks a recognized member present for today. Idempotent per (club day, member): a repeat returns the
 * existing row, so a camera that keeps seeing the same face never writes twice. With `latest`, the existing row
 * takes the new time instead (registering a Face ID re-checks the member in now).
 */
export const mark = mutation({
  args: { studentId: v.string(), latest: v.optional(v.boolean()) },
  handler: async (ctx, { studentId, latest }) => {
    const staff = await requireStaff(ctx);
    const member = await memberByStudentId(ctx, studentId);

    if (!member) throw userError("errors.attendance.face_id_not_found");

    const date = clubDate();

    const existing = await ctx.db
      .query("attendance")
      .withIndex("by_date_student", (q) => q.eq("date", date).eq("studentId", studentId))
      .unique();

    if (existing && latest) {
      // The Sheet cell only holds a 1, so a new time needs no new Sheet write.
      await ctx.db.patch(existing._id, { markedBy: staff.userId, markedAt: Date.now() });
    }

    if (existing) return { id: existing._id, created: false };

    const id = await ctx.db.insert("attendance", {
      date,
      studentId,
      name: member.name,
      markedBy: staff.userId,
      markedAt: Date.now(),
      sheet: PENDING,
    });

    await enqueue(ctx, id);

    return { id, created: true };
  },
});

/** Removes today's mark for each member, and its 1 from the Sheet. A member with no mark today is skipped. */
export const unmark = mutation({
  args: { studentIds: v.array(v.string()) },
  handler: async (ctx, { studentIds }) => {
    await requireStaff(ctx, "manager");
    const date = clubDate();

    for (const studentId of studentIds) {
      const mark = await ctx.db
        .query("attendance")
        .withIndex("by_date_student", (q) => q.eq("date", date).eq("studentId", studentId))
        .unique();
      if (!mark) continue;

      await ctx.db.delete(mark._id);

      // A failed write never put a 1 in the Sheet, so there is nothing to clear.
      if (mark.sheet.status !== "failed") await enqueueClear(ctx, { date, studentId });
    }
  },
});

/** Re-queue a failed Sheet write, after a manager fixed the Sheet (added the MSSV row, cleared a cell). */
export const retrySheet = mutation({
  args: { id: v.id("attendance") },
  handler: async (ctx, { id }) => {
    await requireStaff(ctx, "manager");
    await retryFailed(ctx, id);
  },
});
