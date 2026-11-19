import type { RowData } from "@tanstack/react-table";
import { Button } from "@workspace/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ComponentProps } from "react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";
import type { DataTableInstance } from "@/lib/data-table/features";
import { PAGE_SIZES } from "@/lib/data-table/search";

/** Page size and page navigation. Hidden while every row fits on the smallest page. */
export function DataTablePagination<TData extends RowData>({
  table,
  className,
  ...props
}: ComponentProps<"div"> & { table: DataTableInstance<TData> }) {
  const t = useTranslations("general");
  if (table.getFilteredRowModel().rows.length <= PAGE_SIZES[0]) return null;

  const { pageIndex, pageSize } = table.store.state.pagination;
  const pageCount = table.getPageCount();
  const atStart = !table.getCanPreviousPage();
  const atEnd = !table.getCanNextPage();

  return (
    <div
      className={cn("flex flex-wrap items-center justify-end gap-x-6 gap-y-3 text-xs", className)}
      {...props}
    >
      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap">
          <T k="data_table.rows_per_page" />
        </span>
        <Select
          items={PAGE_SIZES.map((n) => ({ value: `${n}`, label: n }))}
          value={`${pageSize}`}
          onValueChange={(value) => value !== null && table.setPageSize(Number(value))}
        >
          <SelectTrigger size="sm" className="w-16">
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="top">
            {PAGE_SIZES.map((n) => (
              <SelectItem key={n} value={`${n}`}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <span className="tabular-nums">
        <T k="data_table.page_of" values={{ page: pageIndex + 1, total: pageCount }} />
      </span>

      <div className="flex items-center gap-1">
        <Button
          aria-label={t("data_table.first_page")}
          variant="outline"
          size="icon-sm"
          className="hidden lg:flex"
          disabled={atStart}
          onClick={() => table.setPageIndex(0)}
        >
          <ChevronsLeft />
        </Button>
        <Button
          aria-label={t("data_table.previous_page")}
          variant="outline"
          size="icon-sm"
          disabled={atStart}
          onClick={() => table.previousPage()}
        >
          <ChevronLeft />
        </Button>
        <Button
          aria-label={t("data_table.next_page")}
          variant="outline"
          size="icon-sm"
          disabled={atEnd}
          onClick={() => table.nextPage()}
        >
          <ChevronRight />
        </Button>
        <Button
          aria-label={t("data_table.last_page")}
          variant="outline"
          size="icon-sm"
          className="hidden lg:flex"
          disabled={atEnd}
          onClick={() => table.setPageIndex(pageCount - 1)}
        >
          <ChevronsRight />
        </Button>
      </div>
    </div>
  );
}
