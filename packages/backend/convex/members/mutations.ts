import { v } from "convex/values";

import { mutation, type QueryCtx } from "../_generated/server";
import { userError } from "../shared/errors";
import { requireStaff } from "../staff/access";
import { parseEnrollment, type Enrollment } from "./domain/enrollment";

export const memberByStudentId = (ctx: QueryCtx, studentId: string) =>
  ctx.db
    .query("members")
    .withIndex("by_student", (q) => q.eq("studentId", studentId))
    .unique();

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
