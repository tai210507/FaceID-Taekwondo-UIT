import { api } from "@workspace/backend/convex/_generated/api";
import { useConvexAuth } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { createContext, use } from "react";

export type Me = { name: string; username: string; role: "manager" | "attendance" };

export const StaffContext = createContext<Me | null>(null);

/** The signed-in staff member. Only usable under the authenticated `_app` layout. */
export function useStaff(): Me {
  const me = use(StaffContext);
  if (!me) throw new Error("useStaff used outside the authenticated layout");
  return me;
}

/** The session and, once signed in, the account behind it. `me` is undefined while it loads. */
export function useMe() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.staff.queries.me, isAuthenticated ? {} : "skip");
  return { isLoading, isAuthenticated, me };
}
