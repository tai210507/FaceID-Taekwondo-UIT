import { Workpool, vOnCompleteArgs } from "@convex-dev/workpool";
import { v } from "convex/values";

import { components, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "../_generated/server";
import { sheetHeaderDate } from "../shared/clubDate";
import { describe, RetryableError, RuleError } from "../shared/errors";
import { attendanceCell, columnName, personRow } from "./domain/grid";
import { ensureDateColumn, openTab, readCell, sheetLayout, writeCells } from "./google/tab";
import { withSheetLock } from "./lease";
import { configuredSheet } from "./queries";
import { sheetStatus } from "./tables";

// Sheet sync copies each attendance row into the Google Sheet and is the only code that changes `attendance.sheet`:
//   pending -> written | already       the cell got its 1, or already had one
//   pending -> pending, attempts + 1   Google was busy; the pool retries
//   pending -> failed                  a Sheet rule broke, or the pool gave up
//   failed  -> pending                 a manager retried after fixing the Sheet

export const PENDING = { status: "pending", attempts: 0 } as const;

// One writer at a time: concurrent writes would race on creating today's date column.
const pool = new Workpool(components.sheetWrites, {
  maxParallelism: 1,
  retryActionsByDefault: true,
  defaultRetryBehavior: { maxAttempts: 5, initialBackoffMs: 15_000, base: 2 },
});

/** Queues the Sheet write for a row whose status is pending. */
export const enqueue = (ctx: MutationCtx, id: Id<"attendance">) =>
  pool.enqueueAction(
    ctx,
    internal.sheets.sync.writeAttendance,
    { id },
    {
      onComplete: internal.sheets.sync.writeFinished,
      onCompleteExcludeKinds: ["success"],
      context: { id },
    }
  );

/** Re-queues a failed write, after a manager fixed the Sheet (added the MSSV row, cleared a cell). */
export async function retryFailed(ctx: MutationCtx, id: Id<"attendance">) {
  const row = await ctx.db.get(id);
  if (!row || row.sheet.status !== "failed") return;
  await ctx.db.patch(id, { sheet: PENDING });
  await enqueue(ctx, id);
}

export const row = internalQuery({
  args: { id: v.id("attendance") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const setStatus = internalMutation({
  args: { id: v.id("attendance"), sheet: sheetStatus },
  handler: (ctx, { id, sheet }) => ctx.db.patch(id, { sheet }),
});

export const writeAttendance = internalAction({
  args: { id: v.id("attendance") },
  handler: async (ctx, { id }: { id: Id<"attendance"> }) => {
    const row = await ctx.runQuery(internal.sheets.sync.row, { id });
    if (!row || row.sheet.status !== "pending") return;
    try {
      const settings = await configuredSheet(ctx);
      const l = sheetLayout();
      const header = sheetHeaderDate(row.date);

      const outcome = await withSheetLock(ctx, async () => {
        const t = await openTab(settings.spreadsheetId, settings.tab);
        const { column, grid } = await ensureDateColumn(t, l, header);
        const address = `${columnName(column)}${personRow(grid, l, row.studentId)}`;
        const { result } = attendanceCell(await readCell(t, address), address);

        if (result === "new") await writeCells(t, [{ address, value: 1 }]);

        return {
          status: result === "new" ? ("written" as const) : ("already" as const),
          cell: address,
        };
      });

      await ctx.runMutation(internal.sheets.sync.setStatus, { id, sheet: outcome });
    } catch (error) {
      if (error instanceof RuleError) {
        await ctx.runMutation(internal.sheets.sync.setStatus, {
          id,
          sheet: { status: "failed", error: describe(error) },
        });

        return;
      }
      if (error instanceof RetryableError) {
        await ctx.runMutation(internal.sheets.sync.setStatus, {
          id,
          sheet: {
            status: "pending",
            attempts: row.sheet.attempts + 1,
            lastError: describe(error),
          },
        });
      }

      throw error;
    }
  },
});

/** Runs when the pool gave up (retries exhausted or canceled), so no row stays pending forever. */
export const writeFinished = internalMutation({
  args: vOnCompleteArgs(v.object({ id: v.id("attendance") })),
  handler: async (ctx, { context, result }) => {
    const row = await ctx.db.get(context.id);
    if (!row || row.sheet.status !== "pending") return;

    const error = row.sheet.lastError ?? (result.kind === "failed" ? result.error : "Canceled");

    await ctx.db.patch(context.id, { sheet: { status: "failed", error } });
  },
});
