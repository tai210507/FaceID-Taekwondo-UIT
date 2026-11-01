import { createContext, use } from "react";

export type Me = { name: string; username: string; role: "manager" | "attendance" };

export const StaffContext = createContext<Me | null>(null);

/** The signed-in staff member. Only usable under the authenticated `_app` layout. */
export function useStaff(): Me {
  const me = use(StaffContext);
  if (!me) throw new Error("useStaff used outside the authenticated layout");
  return me;
}
