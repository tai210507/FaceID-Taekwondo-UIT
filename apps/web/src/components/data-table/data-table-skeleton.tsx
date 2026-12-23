import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { useTranslations } from "use-intl";

/** Stand-in for a data table whose query has not answered yet, in the table's own grid. */
export function DataTableSkeleton({
  columnCount,
  rowCount = 8,
}: {
  columnCount: number;
  rowCount?: number;
}) {
  const cells = Array.from({ length: columnCount }, (_, i) => i);

  return (
    <Table role="status" aria-label={useTranslations("general")("loading")}>
      <TableHeader>
        <TableRow className="*:before:bg-transparent!">
          {cells.map((i) => (
            <TableHead key={i}>
              <Skeleton className="h-5 w-full" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rowCount }, (_, row) => (
          <TableRow key={row} className="*:before:bg-transparent!">
            {cells.map((i) => (
              <TableCell key={i}>
                <Skeleton className="h-5 w-full" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
