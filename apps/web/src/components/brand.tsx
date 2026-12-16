import { cn } from "@workspace/ui/lib/utils";

/** The club logo. `plain` renders the white emblem without its blue tile, for artwork backdrops. */
export default function BrandMark({
  className,
  plain = false,
}: {
  className?: string;
  plain?: boolean;
}) {
  return (
    <img
      src={plain ? "/logo-mark.png" : "/logo.png"}
      alt="Club logo"
      className={cn("size-8 object-contain", className)}
    />
  );
}
