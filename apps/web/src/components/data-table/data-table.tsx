import { flexRender } from "@tanstack/react-table";
import type { RowData } from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

import type { DataTableInstance } from "@/lib/data-table/features";

// A collapsed border stays behind a sticky cell, so a pinned column draws its divider as a 1px shadow instead,
// and its neighbour drops the shared border so the line is not doubled.
const DIVIDER = cn(
  "border-x first:border-l-0 last:border-r-0",
  "[[data-pinned=left]+&]:border-l-0 [&:has(+[data-pinned=right])]:border-r-0"
);
const PIN_SIDE = {
  left: "left-0 border-r-0 shadow-[inset_-1px_0_0_var(--color-border)]",
  right: "right-0 border-l-0 shadow-[inset_1px_0_0_var(--color-border)]",
};
// A sticky cell needs an opaque fill, so the row's translucent hover and selected tints are mixed onto the card.
const PINNED = cn(
  "sticky z-10 bg-card",
  "dark:[thead_&]:bg-[color-mix(in_oklab,var(--color-muted)_50%,var(--color-card))]",
  "[tr:hover>&]:bg-[color-mix(in_oklab,var(--color-muted)_50%,var(--color-card))]",
  "[tr:has([aria-expanded=true])>&]:bg-[color-mix(in_oklab,var(--color-muted)_50%,var(--color-card))]",
  "[tr[data-state=selected]>&]:bg-muted"
);

/** The table body for a `useDataTable` instance. `empty` shows in place of the rows when the filters match nothing. */
export function DataTable<TData extends RowData>({
  table,
  empty,
  ...props
}: Omit<ComponentProps<typeof Table>, "children"> & {
  table: DataTableInstance<TData>;
  empty: ReactNode;
}) {
  const rows = table.getRowModel().rows;

  return (
    <Table {...props}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => (
              <TableHead
                key={header.id}
                colSpan={header.colSpan}
                data-pinned={header.column.columnDef.meta?.pinned}
                className={cn(
                  DIVIDER,
                  header.column.columnDef.meta?.pinned && [
                    PINNED,
                    PIN_SIDE[header.column.columnDef.meta.pinned],
                  ],
                  header.column.columnDef.meta?.className
                )}
              >
                {!header.isPlaceholder &&
                  flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>

      <TableBody>
        {rows.length === 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={table.getVisibleLeafColumns().length}>{empty}</TableCell>
          </TableRow>
        )}
        {rows.map((row) => (
          <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
            {row.getVisibleCells().map((cell) => (
              <TableCell
                key={cell.id}
                data-pinned={cell.column.columnDef.meta?.pinned}
                className={cn(
                  DIVIDER,
                  cell.column.columnDef.meta?.pinned && [
                    PINNED,
                    PIN_SIDE[cell.column.columnDef.meta.pinned],
                  ],
                  cell.column.columnDef.meta?.className
                )}
              >
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
