import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { username } from "better-auth/plugins/username";

import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";
import authConfig from "./auth.config";

const siteUrl = process.env.SITE_URL!;

export const authComponent = createClient<DataModel>(components.betterAuth);

function createAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth({
    baseURL: process.env.CONVEX_SITE_URL,
    // The Electrobun desktop app serves the same bundle from this origin (apps/desktop/src/bun/index.ts).
    trustedOrigins: [siteUrl, "http://localhost:47821"],
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    hooks: {
      // Staff accounts are provisioned with `convex run staff:createAccount`, which calls the API in-process
      // (no request). Any sign-up arriving over HTTP is a stranger. Staff sign in by username only; the
      // email on each account is a placeholder, so email sign-in stays closed too.
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.request) return;
        if (ctx.path === "/sign-up/email")
          throw new APIError("FORBIDDEN", {
            message: "Đăng ký đã đóng. Liên hệ quản lý CLB để được cấp tài khoản.",
          });
        if (ctx.path === "/sign-in/email")
          throw new APIError("FORBIDDEN", { message: "Đăng nhập bằng tên đăng nhập." });
      }),
    },
    plugins: [
      username(),
      crossDomain({ siteUrl }),
      convex({
        authConfig,
        jwksRotateOnTokenGenerationError: true,
      }),
    ],
  });
}

export { createAuth };

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return await authComponent.safeGetAuthUser(ctx);
  },
});
