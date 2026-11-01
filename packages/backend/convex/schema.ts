import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import { errorMessage } from "./lib/errors";

export const role = v.union(v.literal("manager"), v.literal("attendance"));

export const sheetStatus = v.union(
  v.object({
    status: v.literal("pending"),
    attempts: v.number(),
    lastError: v.optional(v.union(v.string(), errorMessage)),
  }),
  v.object({ status: v.literal("written"), cell: v.string() }),
  v.object({ status: v.literal("already"), cell: v.string() }),
  v.object({ status: v.literal("failed"), error: v.union(v.string(), errorMessage) })
);

export default defineSchema({
  // Better Auth user id -> club role. A signed-in user without a row can do nothing.
  staff: defineTable({ userId: v.string(), role, active: v.boolean() }).index("by_user", [
    "userId",
  ]),

  members: defineTable({
    studentId: v.string(),
    name: v.string(),
    // SFace embeddings, 5+ samples of 128 floats.
    embeddings: v.array(v.array(v.float64())),
    updatedBy: v.string(),
  }).index("by_student", ["studentId"]),

  attendance: defineTable({
    // Club-local calendar day (Asia/Ho_Chi_Minh), YYYY-MM-DD.
    date: v.string(),
    studentId: v.string(),
    name: v.string(),
    markedBy: v.string(),
    markedAt: v.number(),
    sheet: sheetStatus,
  }).index("by_date_student", ["date", "studentId"]),

  sheetSettings: defineTable({
    spreadsheetId: v.string(),
    tab: v.string(),
    version: v.number(),
    updatedBy: v.string(),
  }),

  // Lease that serializes Google Sheet writers across devices, so two marks cannot both insert today's column.
  sheetLock: defineTable({ owner: v.string(), lockedUntil: v.number() }),
});
