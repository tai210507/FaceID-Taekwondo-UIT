import { v } from "convex/values";

import { internalMutation, mutation, type QueryCtx } from "../_generated/server";
import { userError } from "../shared/errors";
import { requireStaff } from "../staff/access";
import { parseEnrollment, type Enrollment, type MemberDetails } from "./domain/enrollment";

export const memberByStudentId = (ctx: QueryCtx, studentId: string) =>
  ctx.db
    .query("members")
    .withIndex("by_student", (q) => q.eq("studentId", studentId))
    .unique();

/** Rejects an edit of a member who is gone, or a new student ID another member already has. */
export async function checkEdit(ctx: QueryCtx, studentId: string, next: MemberDetails) {
  if (!(await memberByStudentId(ctx, studentId))) throw userError("errors.member.not_found");

  if (next.studentId !== studentId && (await memberByStudentId(ctx, next.studentId))) {
    throw userError("errors.member.id_taken", { studentId: next.studentId });
  }
}

/** Applies a checked edit to the member and to every mark they have, so marks keep finding their Sheet row. */
export const applyEdit = internalMutation({
  args: {
    studentId: v.string(),
    next: v.object({ studentId: v.string(), name: v.string() }),
    updatedBy: v.string(),
  },
  handler: async (ctx, { studentId, next, updatedBy }) => {
    await checkEdit(ctx, studentId, next);

    const member = (await memberByStudentId(ctx, studentId))!;
    await ctx.db.patch(member._id, { ...next, updatedBy });

    const marks = await ctx.db
      .query("attendance")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .collect();
    for (const mark of marks) await ctx.db.patch(mark._id, next);
  },
});

/**
 * Copies Sheet names onto members with the same student ID, and onto their marks. Never changes a student ID.
 * Returns how many members were renamed and how many the Sheet does not list.
 */
export const applyPull = internalMutation({
  args: {
    people: v.array(v.object({ studentId: v.string(), name: v.string() })),
    updatedBy: v.string(),
  },
  handler: async (ctx, { people, updatedBy }) => {
    const sheetNames = new Map(people.map((p) => [p.studentId, p.name]));
    let renamed = 0;
    let missing = 0;

    for (const member of await ctx.db.query("members").collect()) {
      const name = sheetNames.get(member.studentId);
      if (name === undefined) {
        missing++;
        continue;
      }
      if (name === member.name) continue;

      renamed++;
      await ctx.db.patch(member._id, { name, updatedBy });
      const marks = await ctx.db
        .query("attendance")
        .withIndex("by_student", (q) => q.eq("studentId", member.studentId))
        .collect();
      for (const mark of marks) await ctx.db.patch(mark._id, { name });
    }

    return { renamed, missing };
  },
});

export const register = mutation({
  args: {
    studentId: v.string(),
    name: v.string(),
    embeddings: v.array(v.array(v.float64())),
    overwrite: v.boolean(),
  },
  handler: async (ctx, { overwrite, ...input }) => {
    const staff = await requireStaff(ctx, "manager");
    const member: Enrollment = parseEnrollment(input);
    const existing = await memberByStudentId(ctx, member.studentId);

    if (existing && !overwrite) throw userError("errors.member.already_registered");

    if (existing) await ctx.db.patch(existing._id, { ...member, updatedBy: staff.userId });
    else await ctx.db.insert("members", { ...member, updatedBy: staff.userId });

    return { studentId: member.studentId, name: member.name };
  },
});

/** Deletes Face IDs from the app only. The Sheet is never touched: its rows are the club's record. */
export const remove = mutation({
  args: { studentIds: v.array(v.string()) },
  handler: async (ctx, { studentIds }) => {
    await requireStaff(ctx, "manager");

    for (const studentId of studentIds) {
      const row = await memberByStudentId(ctx, studentId);
      if (row) await ctx.db.delete(row._id);
    }
  },
});
