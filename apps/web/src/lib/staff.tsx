import { ConvexError } from "convex/values";
import { createContext, useContext } from "react";

export type Me = { name: string; username: string; role: "manager" | "attendance" };

export const StaffContext = createContext<Me | null>(null);

/** The signed-in staff member. Only usable under the authenticated `_app` layout. */
export function useStaff(): Me {
  const me = useContext(StaffContext);
  if (!me) throw new Error("useStaff used outside the authenticated layout");
  return me;
}

/** The message a server error should show the user: ConvexError data, else the error text. */
export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError)
    return typeof error.data === "string" ? error.data : JSON.stringify(error.data);
  return error instanceof Error ? error.message : String(error);
}
