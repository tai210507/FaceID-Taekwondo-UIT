import { defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("manager"), v.literal("attendance"));

export const staffTables = {
  // Better Auth user id -> club role. A signed-in user without a row can do nothing.
  staff: defineTable({ userId: v.string(), role, active: v.boolean() }).index("by_user", [
    "userId",
  ]),
};
