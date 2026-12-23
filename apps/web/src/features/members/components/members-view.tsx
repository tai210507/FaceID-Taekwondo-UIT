import { Input } from "@workspace/ui/components/input";
import { Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { DeleteMembersDialog } from "@/features/members/components/delete-members-dialog";
import {
  getMemberRowId,
  MEMBER_TABLE_DEFAULT_SORT,
  MemberTable,
  MemberTableEmpty,
  memberTableColumns,
  type MemberRow,
} from "@/features/members/components/member-table";
import { MemberEditDialog } from "@/features/members/components/member-edit-dialog";
import {
  MemberTableContext,
  type MemberTableContextValue,
} from "@/features/members/context/member-table-context";
import { MembersActionBar } from "@/features/members/components/members-action-bar";
import { PullSheetButton } from "@/features/members/components/pull-sheet-button";
import { RegisterButton } from "@/features/members/components/register-button";
import type { MembersSearch } from "@/features/members/lib/members-search";
import { useDataTable } from "@/lib/data-table/use-data-table";
import { T } from "@/lib/i18n";
import { useArrivalTimes } from "@/services/attendance/hooks";
import { useMembers } from "@/services/members/hooks";
import { useStaff } from "@/services/staff/hooks";

/** The members page: search, today's filter, the table, and the manager's edits, check-ins and deletes. */
export function MembersView({
  search,
  onSearchChange,
}: {
  search: MembersSearch;
  onSearchChange: (patch: MembersSearch) => void;
}) {
  const isManager = useStaff().role === "manager";
  const t = useTranslations("general");
  const members = useMembers();
  const presentAt = useArrivalTimes();
  const [editing, setEditing] = useState<MemberTableContextValue["editing"]>(null);
  // Dialogs keep their member while they close, so the exit animation shows what it closed on.
  const [editDialog, setEditDialog] = useState<{ open: boolean; member: MemberRow | null }>({
    open: false,
    member: null,
  });
  const [deleting, setDeleting] = useState<{ open: boolean; studentIds: ReadonlySet<string> }>({
    open: false,
    studentIds: new Set(),
  });
  const context: MemberTableContextValue = {
    editing,
    setEditing,
    openEdit: (member) => setEditDialog({ open: true, member }),
    openDelete: (studentIds) => setDeleting({ open: true, studentIds: new Set(studentIds) }),
  };

  const rows = useMemo(
    () => members?.map((m) => ({ ...m, arrivedAt: presentAt.get(m.studentId) })) ?? [],
    [members, presentAt]
  );
  const columns = useMemo(() => memberTableColumns(isManager), [isManager]);
  const q = search.q?.trim() ?? "";
  const table = useDataTable({
    data: rows,
    columns,
    getRowId: getMemberRowId,
    columnFilters: [
      ...(q ? [{ id: "name", value: q }] : []),
      ...(search.today ? [{ id: "today", value: search.today }] : []),
    ],
    defaultSort: MEMBER_TABLE_DEFAULT_SORT,
    search,
    onSearchChange,
  });
  const presentCount = rows.filter((m) => m.arrivedAt !== undefined).length;

  let body: ReactNode;
  if (members === undefined) body = <DataTableSkeleton columnCount={columns.length} />;
  else if (members.length === 0) {
    body = (
      <MemberTableEmpty
        title={<T k="no_face_ids" />}
        description={
          <T k={isManager ? "members_page.empty_manager" : "members_page.empty_staff"} />
        }
      />
    );
  } else {
    body = (
      <MemberTable
        table={table}
        empty={
          <MemberTableEmpty
            title={<T k="members_page.none_found" />}
            description={
              q ? (
                <T k="members_page.no_match" values={{ q }} />
              ) : (
                <T
                  k={
                    search.today === "present"
                      ? "members_page.none_today"
                      : "members_page.everyone_today"
                  }
                />
              )
            }
          />
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={<T k="members" />}
        description={
          members && <T k="members_page.registered_count" values={{ n: members.length }} />
        }
      >
        <div className="flex flex-wrap gap-2">
          <PullSheetButton />
          <RegisterButton />
        </div>
      </PageHeader>

      <Panel>
        <MemberTableContext value={context}>
          <DataTableToolbar table={table} data-frame className="p-3 pb-3.25 before:border-b">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={t("members_page.search_placeholder")}
                placeholder={t("members_page.search_placeholder")}
                className="pl-8"
                value={search.q ?? ""}
                onChange={(e) =>
                  onSearchChange({ q: e.target.value || undefined, page: undefined })
                }
              />
            </div>
            <Segmented
              label={t("members_page.filter_today")}
              options={[
                { id: "all", label: <T k="members_page.all" />, count: members?.length },
                { id: "present", label: <T k="present" />, count: members && presentCount },
                {
                  id: "absent",
                  label: <T k="absent" />,
                  count: members && members.length - presentCount,
                },
              ]}
              value={search.today ?? "all"}
              onChange={(id) =>
                onSearchChange({ today: id === "all" ? undefined : id, page: undefined })
              }
            />
          </DataTableToolbar>
          {body}
        </MemberTableContext>
      </Panel>

      {isManager && (
        <>
          <MembersActionBar table={table} onDelete={context.openDelete} />
          <MemberEditDialog
            member={editDialog.member}
            open={editDialog.open}
            onOpenChange={(open) => setEditDialog((d) => ({ ...d, open }))}
          />
          <DeleteMembersDialog
            open={deleting.open}
            onOpenChange={(open) => setDeleting((d) => ({ ...d, open }))}
            studentIds={deleting.studentIds}
            onDeleted={() => table.resetRowSelection()}
          />
        </>
      )}
    </div>
  );
}
