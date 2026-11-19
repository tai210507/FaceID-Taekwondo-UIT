import { v } from "convex/values";

import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { RuleError, userFacing } from "../shared/errors";
import type { Staff } from "../staff/access";
import {
  columnName,
  parseSpreadsheetId,
  parseTab,
  personPlan,
  previewGrid,
  sheetPeople,
  type SheetPerson,
} from "./domain/grid";
import {
  ensureRow,
  openTab,
  readAttendanceGrid,
  readGrid,
  sheetLayout,
  writeCells,
} from "./google/tab";
import { withSheetLock } from "./lease";
import type { SavedSheet } from "./mutations";
import { configuredSheet } from "./queries";

type SheetTarget = {
  spreadsheetId: string;
  tab: string;
  peopleCount: number;
  lastPersonRow: number;
  dateHeaders: number;
  fingerprint: string;
};

async function sha256(text: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  );
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function previewTab(spreadsheetId: string, tab: string): Promise<SheetTarget> {
  const preview = previewGrid(await readGrid(await openTab(spreadsheetId, tab)), sheetLayout());

  return {
    spreadsheetId,
    tab,
    peopleCount: preview.peopleCount,
    lastPersonRow: preview.lastPersonRow,
    dateHeaders: preview.dateHeaders,
    fingerprint: await sha256(JSON.stringify([spreadsheetId, tab, preview.fingerprintSource])),
  };
}

/** Read-only connection test; takes no lock so it never blocks attendance. */
export const check = action({
  args: {},
  handler: (ctx) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.queries.check, { role: "attendance" });
      const settings = await configuredSheet(ctx);
      const t = await openTab(settings.spreadsheetId, settings.tab);
      const grid = await readAttendanceGrid(t, sheetLayout());
      return { tab: t.tab, rows: grid.length };
    }),
});

export const preview = action({
  args: { link: v.string(), tab: v.string() },
  handler: (ctx, args): Promise<SheetTarget & { expectedVersion: number }> =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.queries.check, { role: "manager" });
      const [target, settings] = await Promise.all([
        previewTab(parseSpreadsheetId(args.link), parseTab(args.tab)),
        ctx.runQuery(internal.sheets.queries.settings, {}),
      ]);
      return { ...target, expectedVersion: settings?.version ?? 0 };
    }),
});

export const switchSheet = action({
  args: { link: v.string(), tab: v.string(), fingerprint: v.string(), expectedVersion: v.number() },
  handler: (ctx, args): Promise<SavedSheet> =>
    userFacing(async () => {
      const staff: Staff = await ctx.runQuery(internal.staff.queries.check, { role: "manager" });
      const spreadsheetId = parseSpreadsheetId(args.link);
      const tab = parseTab(args.tab);
      return await withSheetLock(ctx, async () => {
        const target = await previewTab(spreadsheetId, tab);
        if (target.fingerprint !== args.fingerprint) {
          throw new RuleError("errors.sheet.changed_since_check");
        }
        const saved: SavedSheet = await ctx.runMutation(internal.sheets.mutations.saveSettings, {
          spreadsheetId,
          tab,
          expectedVersion: args.expectedVersion,
          updatedBy: staff.userId,
        });
        return saved;
      });
    }),
});

/** Everyone listed in the connected Sheet, for picking whose Face ID to register. Read-only, so it takes no lock. */
export const people = action({
  args: {},
  handler: (ctx): Promise<SheetPerson[]> =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.queries.check, { role: "manager" });
      const settings = await configuredSheet(ctx);
      return sheetPeople(
        await readGrid(await openTab(settings.spreadsheetId, settings.tab)),
        sheetLayout()
      );
    }),
});

export const planPerson = action({
  args: { studentId: v.string(), name: v.string() },
  handler: (ctx, { studentId, name }) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.queries.check, { role: "manager" });
      const settings = await configuredSheet(ctx);
      return personPlan(
        await readGrid(await openTab(settings.spreadsheetId, settings.tab)),
        sheetLayout(),
        studentId,
        name
      );
    }),
});

export const addPerson = action({
  args: { studentId: v.string(), name: v.string(), expectedRow: v.number() },
  handler: (ctx, { studentId, name, expectedRow }) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.queries.check, { role: "manager" });
      const settings = await configuredSheet(ctx);
      const l = sheetLayout();
      return await withSheetLock(ctx, async () => {
        const t = await openTab(settings.spreadsheetId, settings.tab);
        const plan = personPlan(await readGrid(t), l, studentId, name);
        if (plan.state === "already") return plan;
        if (plan.row !== expectedRow) throw new RuleError("errors.sheet.changed_since_confirm");
        await ensureRow(t, plan.row);
        await writeCells(t, [
          { address: `${columnName(l.nameColumn)}${plan.row}`, value: name },
          { address: `${columnName(l.idColumn)}${plan.row}`, value: studentId },
        ]);
        return { state: "added" as const, row: plan.row };
      });
    }),
});
