import { v } from "convex/values";

import { internalMutation } from "../_generated/server";
import { userError } from "../shared/errors";

export type SavedSheet = { spreadsheetId: string; tab: string; version: number };

export const saveSettings = internalMutation({
  args: {
    spreadsheetId: v.string(),
    tab: v.string(),
    expectedVersion: v.number(),
    updatedBy: v.string(),
  },
  handler: async (ctx, { spreadsheetId, tab, expectedVersion, updatedBy }): Promise<SavedSheet> => {
    const settings = await ctx.db.query("sheetSettings").first();

    if ((settings?.version ?? 0) !== expectedVersion) {
      throw userError("errors.sheet.settings_conflict");
    }

    if (settings?.spreadsheetId === spreadsheetId && settings.tab === tab) {
      return { spreadsheetId, tab, version: settings.version };
    }

    const version = expectedVersion + 1;

    if (settings) await ctx.db.patch(settings._id, { spreadsheetId, tab, version, updatedBy });
    else await ctx.db.insert("sheetSettings", { spreadsheetId, tab, version, updatedBy });

    return { spreadsheetId, tab, version };
  },
});
