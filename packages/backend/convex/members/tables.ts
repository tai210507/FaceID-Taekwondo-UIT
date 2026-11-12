import { defineTable } from "convex/server";
import { v } from "convex/values";

export const memberTables = {
  members: defineTable({
    studentId: v.string(),
    name: v.string(),
    // SFace embeddings, 5+ samples of 128 floats.
    embeddings: v.array(v.array(v.float64())),
    updatedBy: v.string(),
  }).index("by_student", ["studentId"]),
};
