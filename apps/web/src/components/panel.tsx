import { cn } from "@workspace/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

import { Brackets } from "@/components/brackets";

/** The dashboard's one surface: a faint frame with brighter corner brackets. */
export function Panel({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "min-w-0 border border-transparent text-card-foreground before:-inset-px before:border before:border-border/70 before:bg-card",
        className
      )}
      data-frame
      {...props}
    >
      <Brackets className="-m-px" />
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3 p-4 pb-0", className)}>
      <div className="min-w-0 space-y-1">
        <h2 className="text-sm font-medium">{title}</h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {action}
    </header>
  );
}
