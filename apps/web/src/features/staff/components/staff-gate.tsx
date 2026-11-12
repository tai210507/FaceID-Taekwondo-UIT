import { Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Loader } from "@/components/loader";
import { StaffNoAccess } from "@/features/staff/components/staff-no-access";
import { StaffContext, useMe } from "@/services/staff/hooks";

/** Renders its children only for a signed-in account with a role, inside `StaffContext`. */
export function StaffGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated, me } = useMe();

  if (isLoading || (isAuthenticated && me === undefined)) return <Loader />;

  if (!isAuthenticated || !me) return <Navigate to="/login" />;

  if (!me.role) return <StaffNoAccess username={me.username} />;

  return <StaffContext value={{ ...me, role: me.role }}>{children}</StaffContext>;
}
