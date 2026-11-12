import { internalQuery, query } from "../_generated/server";
import { authComponent } from "../auth/betterAuth";
import { requireStaff, staffRow } from "./access";
import { role } from "./tables";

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

    const row = await staffRow(ctx, user._id);

    return {
      name: user.name,
      username: user.username ?? user.email,
      role: row?.active ? row.role : null,
    };
  },
});
