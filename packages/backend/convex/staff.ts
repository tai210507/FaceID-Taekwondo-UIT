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
export type Staff = { userId: string; name: string; email: string; role: Role };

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
  return { userId: user._id, name: user.name, email: user.email, role: row.role };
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
    return { name: user.name, email: user.email, role: row?.active ? row.role : null };
  },
});

/** `convex run staff:grant '{"email":"a@b.c","role":"manager"}'` gives an existing account a role. */
export const grant = internalMutation({
  args: { email: v.string(), role, active: v.optional(v.boolean()) },
  handler: async (ctx, { email, role, active = true }) => {
    const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "email", value: email.trim().toLowerCase() }],
    });
    if (!user) throw new ConvexError(`No account with email ${email}`);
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
 * `convex run staff:createAccount '{"email":..,"password":..,"name":..,"role":"manager"}'` creates a staff
 * account. Public sign-up is closed (see auth.ts), so this is how accounts come to exist.
 */
export const createAccount = internalAction({
  args: { email: v.string(), password: v.string(), name: v.string(), role },
  handler: async (
    ctx,
    { email, password, name, role },
  ): Promise<{ userId: string; role: Role }> => {
    await createAuth(ctx).api.signUpEmail({ body: { email, password, name } });
    const granted: { userId: string; role: Role } = await ctx.runMutation(internal.staff.grant, {
      email,
      role,
    });
    return granted;
  },
});
