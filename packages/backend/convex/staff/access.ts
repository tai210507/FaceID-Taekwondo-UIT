import { components } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { ActionCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth/betterAuth";
import { userError } from "../shared/errors";

export type Role = Doc<"staff">["role"];
export type Staff = { userId: string; name: string; username: string; role: Role };

export const staffRow = (ctx: QueryCtx, userId: string) =>
  ctx.db
    .query("staff")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();

/** The one access check every public function goes through. A manager satisfies "attendance". */
export async function requireStaff(ctx: QueryCtx, needed: Role = "attendance"): Promise<Staff> {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) throw userError("errors.not_signed_in");

  const row = await staffRow(ctx, user._id);
  if (!row?.active) throw userError("errors.no_access");

  if (needed === "manager" && row.role !== "manager") {
    throw userError("errors.manager_only");
  }

  return { userId: user._id, name: user.name, username: user.username ?? "", role: row.role };
}

/** Usernames are stored lowercase, so lookups trim and lowercase what an operator typed. */
export const findUserByUsername = (ctx: Pick<ActionCtx, "runQuery">, username: string) =>
  ctx.runQuery(components.betterAuth.adapter.findOne, {
    model: "user",
    where: [{ field: "username", value: username.trim().toLowerCase() }],
  });
