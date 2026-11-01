import { Workpool, vOnCompleteArgs } from "@convex-dev/workpool";
import { v } from "convex/values";

import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { clubDate } from "./lib/clubDate";
import { userError } from "./lib/errors";
import { sheetStatus } from "./schema";
import { requireStaff } from "./staff";

// One writer at a time: concurrent writes would race on creating today's date column.
const sheetPool = new Workpool(components.sheetWrites, {
  maxParallelism: 1,
  retryActionsByDefault: true,
  defaultRetryBehavior: { maxAttempts: 5, initialBackoffMs: 15_000, base: 2 },
});

const enqueueWrite = (ctx: MutationCtx, id: Id<"attendance">) =>
  sheetPool.enqueueAction(
    ctx,
    internal.sheets.writeAttendance,
    { id },
    {
      onComplete: internal.attendance.writeFinished,
      onCompleteExcludeKinds: ["success"],
      context: { id },
    }
  );

/**
 * Marks a recognized member present for today. Idempotent per (club day, member): a repeat returns the
 * existing row, so a camera that keeps seeing the same face never writes twice.
 */
export const mark = mutation({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    const staff = await requireStaff(ctx);
    const member = await ctx.db
      .query("members")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .unique();
    if (!member) throw userError("errors.attendance.face_id_not_found");
    const date = clubDate();
    const existing = await ctx.db
      .query("attendance")
      .withIndex("by_date_student", (q) => q.eq("date", date).eq("studentId", studentId))
      .unique();
    if (existing) return { id: existing._id, created: false };
    const id = await ctx.db.insert("attendance", {
      date,
      studentId,
      name: member.name,
      markedBy: staff.userId,
      markedAt: Date.now(),
      sheet: { status: "pending", attempts: 0 },
    });
    await enqueueWrite(ctx, id);
    return { id, created: true };
  },
});

export const byDate = query({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    await requireStaff(ctx);
    const rows = await ctx.db
      .query("attendance")
      .withIndex("by_date_student", (q) => q.eq("date", date))
      .collect();
    return rows
      .sort((a, b) => b.markedAt - a.markedAt)
      .map(({ _id, studentId, name, markedAt, sheet }) => ({
        id: _id,
        studentId,
        name,
        markedAt,
        sheet,
      }));
  },
});

/** Re-queue a failed Sheet write, after a manager fixed the Sheet (added the MSSV row, cleared a cell). */
export const retrySheet = mutation({
  args: { id: v.id("attendance") },
  handler: async (ctx, { id }) => {
    await requireStaff(ctx, "manager");
    const row = await ctx.db.get(id);
    if (!row || row.sheet.status !== "failed") return;
    await ctx.db.patch(id, { sheet: { status: "pending", attempts: 0 } });
    await enqueueWrite(ctx, id);
  },
});

export const get = internalQuery({
  args: { id: v.id("attendance") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const setSheetStatus = internalMutation({
  args: { id: v.id("attendance"), sheet: sheetStatus },
  handler: (ctx, { id, sheet }) => ctx.db.patch(id, { sheet }),
});

/** Runs when the pool gave up (retries exhausted or canceled), so no row stays pending forever. */
export const writeFinished = internalMutation({
  args: vOnCompleteArgs(v.object({ id: v.id("attendance") })),
  handler: async (ctx, { context, result }) => {
    const row = await ctx.db.get(context.id);
    if (!row || row.sheet.status !== "pending") return;
    const error = row.sheet.lastError ?? (result.kind === "failed" ? result.error : "Canceled");
    await ctx.db.patch(context.id, { sheet: { status: "failed", error } });
  },
});
