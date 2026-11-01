/// <reference types="vite/client" />
import betterAuth from "@convex-dev/better-auth/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";

import { components } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "../convex/_generated/*.js",
  "!../convex/**/*.test.ts",
  "!../convex/**/*.d.ts",
]);

/** An in-memory backend with the same components as convex.config.ts. */
export function backend() {
  const t = convexTest(schema, modules);
  betterAuth.register(t, "betterAuth");
  workpool.register(t, "sheetWrites");
  return t;
}

type Backend = ReturnType<typeof backend>;

/** The backend acting as a signed-in staff member; pass `null` for an account with no staff role. */
export async function signedInAs(t: Backend, role: "manager" | "attendance" | null) {
  const now = Date.now();
  const { userId, sessionId } = await t.run(async (ctx) => {
    const user = await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: "user",
        data: {
          name: "Test User",
          email: "test@staff.invalid",
          emailVerified: false,
          username: "test",
          createdAt: now,
          updatedAt: now,
        },
      },
    });
    const session = await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: "session",
        data: {
          token: "token",
          userId: user._id,
          expiresAt: now + 3_600_000,
          createdAt: now,
          updatedAt: now,
        },
      },
    });
    if (role) await ctx.db.insert("staff", { userId: user._id, role, active: true });
    return { userId: user._id, sessionId: session._id };
  });
  return t.withIdentity({ subject: userId, sessionId });
}
