import { v } from "convex/values";

import { internal } from "../_generated/api";
import { internalMutation, type ActionCtx } from "../_generated/server";
import { RetryableError } from "../shared/errors";
import { GOOGLE_TIMEOUT_MS } from "./google/client";

// The longest job under the lease is an attendance write: a token fetch plus 8 Sheets calls.
// The lease outlasts all of them timing out, so a slow writer cannot lose it mid-write.
const MOST_GOOGLE_CALLS_UNDER_LEASE = 9;
export const LOCK_MS = MOST_GOOGLE_CALLS_UNDER_LEASE * GOOGLE_TIMEOUT_MS + 30_000;

export const takeLock = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const now = Date.now();
    const lock = await ctx.db.query("sheetLock").first();
    if (lock && lock.lockedUntil > now && lock.owner !== owner) return false;
    if (lock) await ctx.db.patch(lock._id, { owner, lockedUntil: now + LOCK_MS });
    else await ctx.db.insert("sheetLock", { owner, lockedUntil: now + LOCK_MS });
    return true;
  },
});

export const freeLock = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const lock = await ctx.db.query("sheetLock").first();
    if (lock?.owner === owner) await ctx.db.patch(lock._id, { lockedUntil: 0 });
  },
});

/** Runs `run` as the only Sheet writer across every device, or fails retryably when another holds the lease. */
export async function withSheetLock<T>(ctx: ActionCtx, run: () => Promise<T>): Promise<T> {
  const owner = crypto.randomUUID();

  if (!(await ctx.runMutation(internal.sheets.lease.takeLock, { owner }))) {
    throw new RetryableError("errors.sheet.busy");
  }

  try {
    return await run();
  } finally {
    await ctx.runMutation(internal.sheets.lease.freeLock, { owner });
  }
}
