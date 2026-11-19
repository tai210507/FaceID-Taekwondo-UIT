import type { RowData } from "@tanstack/react-table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ChevronDown, ChevronsUpDown, ChevronUp, EyeOff, X } from "lucide-react";
import type { ReactNode } from "react";

import { T } from "@/lib/i18n";
import type { DataTableColumn } from "@/lib/data-table/features";

const SORT_ICON = { asc: ChevronUp, desc: ChevronDown, none: ChevronsUpDown };

/** A column title that opens a menu to sort the column or hide it. */
export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  label,
}: {
  column: DataTableColumn<TData, TValue>;
  label: ReactNode;
}) {
  const canSort = column.getCanSort();
  const canHide = column.getCanHide();
  if (!canSort && !canHide) return label;

  const sorted = column.getIsSorted();
  const SortIcon = SORT_ICON[sorted || "none"];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-ml-2 flex h-8 items-center gap-1.5 px-2 hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none data-popup-open:bg-accent [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
        {label}
        {canSort && <SortIcon />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {canSort && (
          <>
            <DropdownMenuCheckboxItem
              closeOnClick
              checked={sorted === "asc"}
              onClick={() => column.toggleSorting(false)}
            >
              <ChevronUp className="text-muted-foreground" />
              <T k="data_table.sort_asc" />
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              closeOnClick
              checked={sorted === "desc"}
              onClick={() => column.toggleSorting(true)}
            >
              <ChevronDown className="text-muted-foreground" />
              <T k="data_table.sort_desc" />
            </DropdownMenuCheckboxItem>
            {sorted && (
              <DropdownMenuItem onClick={() => column.clearSorting()}>
                <X className="text-muted-foreground" />
                <T k="data_table.sort_reset" />
              </DropdownMenuItem>
            )}
          </>
        )}
        {canHide && (
          <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
            <EyeOff className="text-muted-foreground" />
            <T k="data_table.hide" />
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
