import { v } from "convex/values";

import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { RuleError, userFacing } from "../shared/errors";
import { columnName, rowsWithId, sheetPeople } from "../sheets/domain/grid";
import { openTab, readGrid, sheetLayout, writeCells } from "../sheets/google/tab";
import { withSheetLock } from "../sheets/lease";
import { configuredSheet } from "../sheets/queries";
import { parseMemberDetails } from "./domain/enrollment";

/**
 * Renames a member or changes their student ID, in the app and in their Sheet row. The row's name and ID cells
 * are rewritten in place; no Sheet row is ever added, moved or deleted here. Without a connected Sheet, or for a
 * member the Sheet does not list, only the app changes.
 */
export const edit = action({
  args: { studentId: v.string(), name: v.string(), newStudentId: v.string() },
  handler: (ctx, { studentId, name, newStudentId }): Promise<void> =>
    userFacing(async () => {
      const staff: { userId: string } = await ctx.runQuery(internal.staff.queries.check, {
        role: "manager",
      });
      const next = parseMemberDetails({ studentId: newStudentId, name });
      await ctx.runQuery(internal.members.queries.editable, { studentId, next });

      const apply = (): Promise<null> =>
        ctx.runMutation(internal.members.mutations.applyEdit, {
          studentId,
          next,
          updatedBy: staff.userId,
        });

      const settings = await ctx.runQuery(internal.sheets.queries.settings, {});
      if (!settings) {
        await apply();
        return;
      }

      // The app changes inside the lease too, so a queued mark never looks up an ID the Sheet no longer has.
      await withSheetLock(ctx, async () => {
        const t = await openTab(settings.spreadsheetId, settings.tab);
        const l = sheetLayout();
        const grid = await readGrid(t);
        const rows = rowsWithId(grid, l, studentId);

        if (rows.length > 1) throw new RuleError("errors.sheet.duplicate_student", { studentId });
        if (next.studentId !== studentId && rowsWithId(grid, l, next.studentId).length > 0) {
          throw new RuleError("errors.sheet.id_taken", { studentId: next.studentId });
        }

        const row = rows[0];
        if (row !== undefined) {
          await writeCells(t, [
            { address: `${columnName(l.nameColumn)}${row}`, value: next.name },
            { address: `${columnName(l.idColumn)}${row}`, value: next.studentId },
          ]);
        }

        await apply();
      });
    }),
});

/**
 * Copies each member's name from the Sheet row with their student ID. Only names change: a Sheet row whose ID was
 * edited no longer matches its member, and is counted as missing instead. Nothing is written to the Sheet.
 */
export const pull = action({
  args: {},
  handler: (ctx): Promise<{ renamed: number; missing: number }> =>
    userFacing(async () => {
      const staff: { userId: string } = await ctx.runQuery(internal.staff.queries.check, {
        role: "manager",
      });
      const settings = await configuredSheet(ctx);

      // Under the lease, so an app edit cannot change an ID between this read and the write.
      return await withSheetLock(ctx, async () => {
        const grid = await readGrid(await openTab(settings.spreadsheetId, settings.tab));
        const people = sheetPeople(grid, sheetLayout());
        const counts = new Map<string, number>();
        for (const p of people) counts.set(p.studentId, (counts.get(p.studentId) ?? 0) + 1);

        // A duplicated or malformed row is skipped rather than guessed at.
        const usable = people.flatMap((p) => {
          if (counts.get(p.studentId) !== 1) return [];
          try {
            return [parseMemberDetails(p)];
          } catch {
            return [];
          }
        });

        return await ctx.runMutation(internal.members.mutations.applyPull, {
          people: usable,
          updatedBy: staff.userId,
        });
      });
    }),
});
