import { ConvexError, v } from "convex/values";

import { components, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
} from "./_generated/server";
import { authComponent, createAuth } from "./auth";
import { role } from "./schema";

export type Role = Doc<"staff">["role"];
export type Staff = { userId: string; name: string; username: string; role: Role };

/** The one access check every public function goes through. A manager satisfies "attendance". */
export async function requireStaff(ctx: QueryCtx, needed: Role = "attendance"): Promise<Staff> {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) throw new ConvexError("Bạn cần đăng nhập.");
  const row = await ctx.db
    .query("staff")
    .withIndex("by_user", (q) => q.eq("userId", user._id))
    .unique();
  if (!row?.active) throw new ConvexError("Tài khoản chưa được cấp quyền hoặc đã bị khóa.");
  if (needed === "manager" && row.role !== "manager")
    throw new ConvexError("Chỉ tài khoản quản lý được thực hiện thao tác này.");
  return { userId: user._id, name: user.name, username: user.username ?? "", role: row.role };
}

/** Actions have no db, so they check access through this internal query. */
export const check = internalQuery({
  args: { role },
  handler: (ctx, { role }) => requireStaff(ctx, role),
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const row = await ctx.db
      .query("staff")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();
    return {
      name: user.name,
      username: user.username ?? user.email,
      role: row?.active ? row.role : null,
    };
  },
});

/** `convex run staff:grant '{"username":"bao","role":"manager"}'` gives an existing account a role. */
export const grant = internalMutation({
  args: { username: v.string(), role, active: v.optional(v.boolean()) },
  handler: async (ctx, { username, role, active = true }) => {
    const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "username", value: username.trim().toLowerCase() }],
    });
    if (!user) throw new ConvexError(`No account with username ${username}`);
    const existing = await ctx.db
      .query("staff")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { role, active });
    else await ctx.db.insert("staff", { userId: user._id, role, active });
    return { userId: user._id as string, role, active };
  },
});

/**
 * `convex run staff:createAccount '{"username":..,"password":..,"name":..,"role":"manager"}'` creates a staff
 * account. Public sign-up is closed (see auth.ts), so this is how accounts come to exist.
 */
export const createAccount = internalAction({
  args: { username: v.string(), password: v.string(), name: v.string(), role },
  handler: async (
    ctx,
    { username, password, name, role }
  ): Promise<{ userId: string; role: Role }> => {
    username = username.trim().toLowerCase();
    // Better Auth requires an email; staff never use it, so it is a unique placeholder on a reserved TLD.
    const email = `${username}@staff.invalid`;
    await createAuth(ctx).api.signUpEmail({ body: { email, password, name, username } });
    const granted: { userId: string; role: Role } = await ctx.runMutation(internal.staff.grant, {
      username,
      role,
    });
    return granted;
  },
});

/**
 * `convex run staff:setPassword '{"username":..,"password":..}'` replaces an account's password and signs it
 * out everywhere.
 */
export const setPassword = internalAction({
  args: { username: v.string(), password: v.string() },
  handler: async (ctx, { username, password }): Promise<{ userId: string }> => {
    const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "username", value: username.trim().toLowerCase() }],
    });
    if (!user) throw new ConvexError(`No account with username ${username}`);
    const auth = await createAuth(ctx).$context;
    const { minPasswordLength, maxPasswordLength } = auth.password.config;
    if (password.length < minPasswordLength || password.length > maxPasswordLength)
      throw new ConvexError(
        `Password must be ${minPasswordLength}-${maxPasswordLength} characters`
      );
    await auth.internalAdapter.updatePassword(user._id, await auth.password.hash(password));
    await auth.internalAdapter.deleteUserSessions(user._id);
    return { userId: user._id as string };
  },
});
