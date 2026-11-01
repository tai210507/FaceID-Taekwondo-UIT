import { v } from "convex/values";

import { mutation, query, type MutationCtx } from "./_generated/server";
import { userError } from "./lib/errors";
import { requireStaff } from "./staff";

export const STUDENT_ID = /^[A-Za-z0-9_-]{1,32}$/;
export const SAMPLES_REQUIRED = 5;
export const SAMPLES_MAX = 20;
const EMBEDDING_SIZE = 128;

const enrollment = {
  studentId: v.string(),
  name: v.string(),
  embeddings: v.array(v.array(v.float64())),
};

function parseEnrollment(input: { studentId: string; name: string; embeddings: number[][] }) {
  const studentId = input.studentId.trim();
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!STUDENT_ID.test(studentId)) throw userError("errors.member.invalid_student_id");
  if (!name || name.length > 120) throw userError("errors.member.name_required");
  if (input.embeddings.length < SAMPLES_REQUIRED)
    throw userError("errors.member.samples_required", { count: SAMPLES_REQUIRED });
  if (input.embeddings.length > SAMPLES_MAX)
    throw userError("errors.member.samples_max", { count: SAMPLES_MAX });
  if (!input.embeddings.every((e) => e.length === EMBEDDING_SIZE && e.every(Number.isFinite)))
    throw userError("errors.member.invalid_face_data");
  return { studentId, name, embeddings: input.embeddings };
}

async function upsert(
  ctx: MutationCtx,
  member: ReturnType<typeof parseEnrollment>,
  updatedBy: string,
  overwrite: boolean
) {
  const existing = await ctx.db
    .query("members")
    .withIndex("by_student", (q) => q.eq("studentId", member.studentId))
    .unique();
  if (existing && !overwrite) throw userError("errors.member.already_registered");
  if (existing) await ctx.db.patch(existing._id, { ...member, updatedBy });
  else await ctx.db.insert("members", { ...member, updatedBy });
}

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

export const register = mutation({
  args: { ...enrollment, overwrite: v.boolean() },
  handler: async (ctx, { overwrite, ...input }) => {
    const staff = await requireStaff(ctx, "manager");
    const member = parseEnrollment(input);
    await upsert(ctx, member, staff.userId, overwrite);
    return { studentId: member.studentId, name: member.name };
  },
});

export const remove = mutation({
  args: { studentIds: v.array(v.string()) },
  handler: async (ctx, { studentIds }) => {
    await requireStaff(ctx, "manager");
    for (const studentId of studentIds) {
      const row = await ctx.db
        .query("members")
        .withIndex("by_student", (q) => q.eq("studentId", studentId))
        .unique();
      if (row) await ctx.db.delete(row._id);
    }
  },
});
