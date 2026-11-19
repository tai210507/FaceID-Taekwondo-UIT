import { defineTable } from "convex/server";
import { v } from "convex/values";

import { sheetStatus } from "../sheets/tables";

export const attendanceTables = {
  attendance: defineTable({
    // Club-local calendar day (Asia/Ho_Chi_Minh), YYYY-MM-DD.
    date: v.string(),
    studentId: v.string(),
    name: v.string(),
    markedBy: v.string(),
    markedAt: v.number(),
    sheet: sheetStatus,
  })
    .index("by_date_student", ["date", "studentId"])
    .index("by_student", ["studentId"]),
};
