import { v } from "convex/values";

import { internalQuery, query } from "../_generated/server";
import { checkEdit } from "./mutations";
import { requireStaff } from "../staff/access";

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const members = await ctx.db.query("members").withIndex("by_student").collect();
    return members.map(({ studentId, name, _creationTime }) => ({
      studentId,
      name,
      createdAt: _creationTime,
    }));
  },
});

/** Embeddings for an attendance session. Staff only; the client matches locally at frame rate. */
export const enrolled = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const members = await ctx.db.query("members").collect();

    return members.map(({ studentId, name, embeddings }) => ({ studentId, name, embeddings }));
  },
});

export const editable = internalQuery({
  args: { studentId: v.string(), next: v.object({ studentId: v.string(), name: v.string() }) },
  handler: (ctx, { studentId, next }) => checkEdit(ctx, studentId, next),
});
