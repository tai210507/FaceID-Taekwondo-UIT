import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalQuery, query, type ActionCtx } from "../_generated/server";
import { RuleError } from "../shared/errors";
import { requireStaff } from "../staff/access";

export const current = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const settings = await ctx.db.query("sheetSettings").first();
    return (
      settings && {
        spreadsheetId: settings.spreadsheetId,
        tab: settings.tab,
        version: settings.version,
      }
    );
  },
});

export const settings = internalQuery({
  args: {},
  handler: (ctx) => ctx.db.query("sheetSettings").first(),
});

/** The Sheet target attendance writes to; a missing one is a rule a manager must fix in Settings. */
export async function configuredSheet(ctx: ActionCtx): Promise<Doc<"sheetSettings">> {
  const settings = await ctx.runQuery(internal.sheets.queries.settings, {});
  if (!settings) throw new RuleError("errors.sheet.not_configured");

  return settings;
}
