import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { username } from "better-auth/plugins/username";

import { components } from "../_generated/api";
import type { DataModel } from "../_generated/dataModel";
import { env } from "../_generated/server";
import authConfig from "../auth.config";

export const authComponent = createClient<DataModel>(components.betterAuth);

export function createAuth(ctx: GenericCtx<DataModel>) {
  const siteUrl = env.SITE_URL;
  return betterAuth({
    baseURL: env.CONVEX_SITE_URL,
    trustedOrigins: siteUrl ? [siteUrl, "http://localhost:47821"] : ["http://localhost:47821"],
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.request) return;
        // Checked per request: module analysis builds this config on a fresh deployment before env vars exist.
        if (!siteUrl) {
          throw new Error("SITE_URL is not set. Run `convex env set SITE_URL <web origin>`.");
        }
        if (ctx.path === "/sign-up/email") {
          throw new APIError("FORBIDDEN", {
            message: "errors.signup_closed",
          });
        }
        if (ctx.path === "/sign-in/email") {
          throw new APIError("FORBIDDEN", { message: "errors.use_username" });
        }
      }),
    },
    plugins: [
      username(),
      crossDomain({ siteUrl: siteUrl ?? "" }),
      convex({
        authConfig,
        jwksRotateOnTokenGenerationError: true,
      }),
    ],
  });
}
