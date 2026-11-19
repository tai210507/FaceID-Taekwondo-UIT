import { functionalUpdate, useTable } from "@tanstack/react-table";
import type {
  ColumnFiltersState,
  ColumnVisibilityState,
  PaginationState,
  RowData,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { useEffect, useState } from "react";

import { dataTableFeatures } from "@/lib/data-table/features";
import type { DataTableColumnDef } from "@/lib/data-table/features";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "@/lib/data-table/search";
import type { DataTableSearch } from "@/lib/data-table/search";

/** A client-side table whose sort and page live in the URL. Selection and column visibility stay in memory. */
export function useDataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  columnFilters,
  defaultSort,
  search,
  onSearchChange,
}: {
  data: TData[];
  columns: DataTableColumnDef<TData>[];
  getRowId: (row: TData) => string;
  columnFilters: ColumnFiltersState;
  defaultSort: SortingState;
  search: DataTableSearch;
  onSearchChange: (patch: DataTableSearch) => void;
}) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});

  const sortable = new Set(columns.filter((c) => c.enableSorting !== false).map((c) => c.id));
  const sorting = (search.sort ?? defaultSort).filter((s) => sortable.has(s.id));
  const pagination: PaginationState = {
    pageIndex: (search.page ?? 1) - 1,
    pageSize: search.perPage ?? DEFAULT_PAGE_SIZE,
  };

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId,
    state: { sorting, pagination, columnFilters, rowSelection, columnVisibility },
    onSortingChange: (updater) =>
      onSearchChange({ sort: functionalUpdate(updater, sorting), page: undefined }),
    onPaginationChange: (updater) => {
      const next = functionalUpdate(updater, pagination);
      onSearchChange({
        page: next.pageIndex > 0 ? next.pageIndex + 1 : undefined,
        perPage: PAGE_SIZES.find((n) => n === next.pageSize && n !== DEFAULT_PAGE_SIZE),
      });
    },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    // The caller resets the page with each filter change. Auto-reset would also fire on every new filters array.
    autoResetPageIndex: false,
  });

  // A selected member someone else deleted would otherwise stay counted in the selection.
  useEffect(() => {
    const ids = new Set(data.map(getRowId));
    setRowSelection((prev) => {
      const kept = Object.keys(prev).filter((id) => ids.has(id));
      return kept.length === Object.keys(prev).length
        ? prev
        : Object.fromEntries(kept.map((id) => [id, true]));
    });
  }, [data, getRowId]);

  // Deleting rows can leave the URL on a page that no longer exists.
  const pageCount = table.getPageCount();
  useEffect(() => {
    if (pageCount > 0 && pagination.pageIndex >= pageCount) {
      onSearchChange({ page: pageCount > 1 ? pageCount : undefined });
    }
  }, [pageCount, pagination.pageIndex, onSearchChange]);

  return table;
}
