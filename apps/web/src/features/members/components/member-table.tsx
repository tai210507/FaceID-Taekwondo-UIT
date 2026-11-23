import { Checkbox } from "@workspace/ui/components/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@workspace/ui/components/empty";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { DataTable } from "@/components/data-table/data-table";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { PresentAt } from "@/components/present-at";
import { MemberTableActions } from "@/features/members/components/member-table-actions";
import { MemberTableCell } from "@/features/members/components/member-table-cell";
import { compareMemberNames, matchesMemberSearch } from "@/features/members/lib/members-search";
import type {
  DataTableColumnDef,
  DataTableInstance,
  DataTableRow,
} from "@/lib/data-table/features";
import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";
import type { Member } from "@/services/members/hooks";

export type MemberRow = Member & { arrivedAt: number | undefined };

export const MEMBER_TABLE_DEFAULT_SORT = [{ id: "name", desc: false }];

export const getMemberRowId = (row: MemberRow) => row.studentId;

export function MemberTableEmpty({
  title,
  description,
}: {
  title: ReactNode;
  description: ReactNode;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function MemberTable({
  table,
  empty,
}: {
  table: DataTableInstance<MemberRow>;
  empty: ReactNode;
}) {
  const t = useTranslations("general");

  return (
    <div className="space-y-3 pb-3">
      <DataTable
        table={table}
        empty={empty}
        aria-label={t("members_page.list")}
        className="min-w-180 table-fixed [&_tr>*:first-child]:pl-3 [&_tr>*:last-child:not([data-pinned])]:pr-3"
      />
      <DataTablePagination table={table} className="px-3" />
    </div>
  );
}

function MemberTableSelectAll({ table }: { table: DataTableInstance<MemberRow> }) {
  const t = useTranslations("general");
  const all = table.getIsAllPageRowsSelected();

  return (
    <Checkbox
      aria-label={t("members_page.select_all")}
      checked={all}
      indeterminate={!all && table.getIsSomePageRowsSelected()}
      onCheckedChange={(on) => table.toggleAllPageRowsSelected(on)}
    />
  );
}

function MemberTableSelect({ row }: { row: DataTableRow<MemberRow> }) {
  const t = useTranslations("general");

  return (
    <Checkbox
      aria-label={t("members_page.select_member", { name: row.original.name })}
      checked={row.getIsSelected()}
      onCheckedChange={(on) => row.toggleSelected(on)}
    />
  );
}

function MemberTableRegisteredOn({ time }: { time: number }) {
  const { locale } = useLocale();
  return new Date(time).toLocaleDateString(DATE_LOCALE[locale]);
}

const SELECT_COLUMN: DataTableColumnDef<MemberRow> = {
  id: "select",
  header: ({ table }) => <MemberTableSelectAll table={table} />,
  cell: ({ row }) => <MemberTableSelect row={row} />,
  enableSorting: false,
  enableHiding: false,
  meta: { className: "w-10.5", pinned: "left" },
};

const nameColumn = (width: string): DataTableColumnDef<MemberRow> => ({
  id: "name",
  accessorKey: "name",
  header: ({ column }) => <DataTableColumnHeader column={column} label={<T k="name" />} />,
  cell: ({ row }) => <MemberTableCell row={row.original} field="name" />,
  sortFn: (a, b) => compareMemberNames(a.original.name, b.original.name),
  filterFn: (row, _columnId, q: string) => matchesMemberSearch(row.original, q),
  enableHiding: false,
  meta: { label: <T k="name" />, className: width },
});

const COLUMNS: DataTableColumnDef<MemberRow>[] = [
  {
    id: "studentId",
    accessorKey: "studentId",
    header: ({ column }) => <DataTableColumnHeader column={column} label={<T k="student_id" />} />,
    cell: ({ row }) => <MemberTableCell row={row.original} field="studentId" />,
    meta: { label: <T k="student_id" />, className: "truncate text-muted-foreground tabular-nums" },
  },
  {
    id: "today",
    accessorKey: "arrivedAt",
    header: ({ column }) => <DataTableColumnHeader column={column} label={<T k="today" />} />,
    cell: ({ row }) =>
      row.original.arrivedAt === undefined ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="flex items-center gap-1.5">
          <PresentAt time={row.original.arrivedAt} />
        </span>
      ),
    sortUndefined: "last",
    filterFn: (row, _columnId, today: "present" | "absent") =>
      (row.original.arrivedAt !== undefined) === (today === "present"),
    meta: { label: <T k="today" />, className: "truncate tabular-nums" },
  },
  {
    id: "createdAt",
    accessorKey: "createdAt",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} label={<T k="members_page.registered_on" />} />
    ),
    cell: ({ row }) => <MemberTableRegisteredOn time={row.original.createdAt} />,
    meta: {
      label: <T k="members_page.registered_on" />,
      className: "hidden text-muted-foreground tabular-nums sm:table-cell",
    },
  },
];

const ACTIONS_COLUMN: DataTableColumnDef<MemberRow> = {
  id: "actions",
  cell: ({ row }) => <MemberTableActions row={row.original} />,
  enableSorting: false,
  enableHiding: false,
  meta: { className: "w-11", pinned: "right" },
};

export const memberTableColumns = (isManager: boolean) =>
  isManager
    ? [SELECT_COLUMN, nameColumn("w-72 max-w-72"), ...COLUMNS, ACTIONS_COLUMN]
    : [nameColumn("w-83 max-w-83"), ...COLUMNS];
