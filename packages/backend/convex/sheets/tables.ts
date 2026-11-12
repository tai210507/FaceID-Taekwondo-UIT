import { defineTable } from "convex/server";
import { v } from "convex/values";

import { errorMessage } from "../shared/errors";

/** Where an attendance row stands on its way into the Google Sheet. Only Sheet sync changes it. */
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

export const sheetTables = {
  sheetSettings: defineTable({
    spreadsheetId: v.string(),
    tab: v.string(),
    version: v.number(),
    updatedBy: v.string(),
  }),

  // Lease that serializes Google Sheet writers across devices, so two marks cannot both insert today's column.
  sheetLock: defineTable({ owner: v.string(), lockedUntil: v.number() }),
};
