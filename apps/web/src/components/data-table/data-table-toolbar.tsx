import type { RowData } from "@tanstack/react-table";
import { buttonVariants } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import { Settings2 } from "lucide-react";
import type { ComponentProps } from "react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";
import type { DataTableInstance } from "@/lib/data-table/features";

/** The row above a table: the caller's filters as children, then the column picker at the end. */
export function DataTableToolbar<TData extends RowData>({
  table,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { table: DataTableInstance<TData> }) {
  return (
    <div
      role="toolbar"
      aria-orientation="horizontal"
      className={cn("flex flex-wrap items-center gap-3", className)}
      {...props}
    >
      {children}
      <div className="sm:ml-auto">
        <DataTableViewOptions table={table} />
      </div>
    </div>
  );
}

/** Shows or hides the table's hideable columns. */
export function DataTableViewOptions<TData extends RowData>({
  table,
}: {
  table: DataTableInstance<TData>;
}) {
  const t = useTranslations("general");
  const columns = table.getAllLeafColumns().filter((column) => column.getCanHide());
  if (columns.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("data_table.columns")}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "hidden lg:flex")}
      >
        <Settings2 data-icon="inline-start" className="text-muted-foreground" />
        <T k="data_table.view" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {columns.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            onCheckedChange={(on) => column.toggleVisibility(on)}
          >
            {column.columnDef.meta?.label ?? column.id}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
