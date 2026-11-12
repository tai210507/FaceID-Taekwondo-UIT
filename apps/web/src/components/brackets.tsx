import { cn } from "@workspace/ui/lib/utils";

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
