import { ConvexError, v } from "convex/values";

import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { createAuth } from "../auth/betterAuth";
import { findUserByUsername, staffRow, type Role } from "./access";
import { role } from "./tables";

// Operator-only account management, run from the CLI. Public sign-up is closed (see auth/betterAuth.ts).

/** `convex run staff/admin:grant '{"username":"bao","role":"manager"}'` gives an existing account a role. */
export const grant = internalMutation({
  args: { username: v.string(), role, active: v.optional(v.boolean()) },
  handler: async (ctx, { username, role, active = true }) => {
    const user = await findUserByUsername(ctx, username);

    if (!user) throw new ConvexError(`No account with username ${username}`);

    const existing = await staffRow(ctx, user._id);

    if (existing) await ctx.db.patch(existing._id, { role, active });
    else await ctx.db.insert("staff", { userId: user._id, role, active });

    return { userId: user._id as string, role, active };
  },
});

/** `convex run staff/admin:createAccount '{"username":..,"password":..,"name":..,"role":"manager"}'` creates a staff account. */
export const createAccount = internalAction({
  args: { username: v.string(), password: v.string(), name: v.string(), role },
  handler: async (
    ctx,
    { username: typed, password, name, role }
  ): Promise<{ userId: string; role: Role }> => {
    const username = typed.trim().toLowerCase();
    // Better Auth requires an email; staff never use it, so it is a unique placeholder on a reserved TLD.
    const email = `${username}@staff.invalid`;

    await createAuth(ctx).api.signUpEmail({ body: { email, password, name, username } });

    const granted: { userId: string; role: Role } = await ctx.runMutation(
      internal.staff.admin.grant,
      { username, role }
    );

    return granted;
  },
});

/**
 * `convex run staff/admin:setPassword '{"username":..,"password":..}'` replaces an account's password and signs it
 * out everywhere.
 */
export const setPassword = internalAction({
  args: { username: v.string(), password: v.string() },
  handler: async (ctx, { username, password }): Promise<{ userId: string }> => {
    const user = await findUserByUsername(ctx, username);
    if (!user) throw new ConvexError(`No account with username ${username}`);

    const auth = await createAuth(ctx).$context;
    const { minPasswordLength, maxPasswordLength } = auth.password.config;
    if (password.length < minPasswordLength || password.length > maxPasswordLength) {
      throw new ConvexError(
        `Password must be ${minPasswordLength}-${maxPasswordLength} characters`
      );
    }

    await auth.internalAdapter.updatePassword(user._id, await auth.password.hash(password));
    await auth.internalAdapter.deleteUserSessions(user._id);

    return { userId: user._id as string };
  },
});
