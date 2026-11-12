import { v } from "convex/values";

import { query } from "../_generated/server";
import { requireStaff } from "../staff/access";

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
