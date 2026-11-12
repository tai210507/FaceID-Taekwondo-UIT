import betterAuth from "@convex-dev/better-auth/convex.config";
import workpool from "@convex-dev/workpool/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

// Optional so a fresh deployment can push before they are set; the code that needs one reports it missing.
const app = defineApp({
  env: {
    SITE_URL: v.optional(v.string()),
    GOOGLE_SERVICE_ACCOUNT_JSON_B64: v.optional(v.string()),
    SHEET_NAME_COLUMN: v.optional(v.string()),
    SHEET_ID_COLUMN: v.optional(v.string()),
    SHEET_PERSON_START_ROW: v.optional(v.string()),
    SHEET_DATE_HEADER_ROW: v.optional(v.string()),
    SHEET_DATE_START_COLUMN: v.optional(v.string()),
  },
});

app.use(betterAuth);
app.use(workpool, { name: "sheetWrites" });

export default app;
