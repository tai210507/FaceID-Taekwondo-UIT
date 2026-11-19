import { createContext, use } from "react";

import type { MemberRow } from "@/features/members/components/member-table";

export type MemberField = "name" | "studentId";

/** What the member table's cells and row menus share with the page that owns the dialogs. */
export type MemberTableContextValue = {
  /** The one cell being edited in place, if any. */
  editing: { studentId: string; field: MemberField } | null;
  setEditing: (editing: MemberTableContextValue["editing"]) => void;
  openEdit: (member: MemberRow) => void;
  openDelete: (studentIds: string[]) => void;
};

export const MemberTableContext = createContext<MemberTableContextValue | null>(null);

export function useMemberTable() {
  const value = use(MemberTableContext);
  if (!value) throw new Error("useMemberTable needs a MemberTableContext provider");

  return value;
}
