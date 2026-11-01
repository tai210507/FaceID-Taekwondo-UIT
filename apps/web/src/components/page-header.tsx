import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import type { ReactNode } from "react";

/** A page's title and one-line description, with its main action on the right. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: ReactNode;
  /** Undefined while the data it describes is loading, which shows a skeleton line. */
  description: ReactNode | undefined;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description === undefined ? (
          <Skeleton className="h-5 w-48" />
        ) : (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </header>
  );
}
