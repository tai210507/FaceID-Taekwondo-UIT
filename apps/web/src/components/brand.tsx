import { cn } from "@workspace/ui/lib/utils";

export default function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt="Club logo"
      className={cn("size-8 p-0.75 rounded-full bg-white", className)}
    />
  );
}
