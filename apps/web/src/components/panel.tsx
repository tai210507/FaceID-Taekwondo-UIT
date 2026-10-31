import { cn } from "@tku-face-id/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

const CORNERS = [
  "top-0 left-0 border-t border-l",
  "top-0 right-0 border-t border-r",
  "bottom-0 left-0 border-b border-l",
  "bottom-0 right-0 border-b border-r",
];

/** Four corner marks inside a `relative` parent, like a camera viewfinder. Size and colour come from className. */
export function Brackets({ className }: { className?: string }) {
  return CORNERS.map((corner) => (
    <span
      key={corner}
      aria-hidden
      className={cn("pointer-events-none absolute size-2 border-foreground/45", corner, className)}
    />
  ));
}

/** The dashboard's one surface: a faint frame with brighter corner brackets. */
export function Panel({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "relative min-w-0 border border-border/70 bg-card text-card-foreground",
        className,
      )}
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
