import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import { cn } from "@tku-face-id/ui/lib/utils";

/** Stand-in for a list or table whose query has not answered yet. */
export function SkeletonRows({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Đang tải" className={cn("space-y-2", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
