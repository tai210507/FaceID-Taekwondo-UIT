import { useSidebar } from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

/** The page's scroll area. It runs on under the sidebar, so its clip and its scrollbar stay put as the content slides. */
export function AppMain({ children }: { children: ReactNode }) {
  const { open } = useSidebar();

  return (
    <main
      id="main"
      data-glide
      className={cn(
        "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 pb-24 md:p-6 lg:p-8",
        // The sidebar's width as a negative margin, then added back to the padding.
        open ? "md:-ml-60 md:pl-66 lg:pl-68" : "md:-ml-12 md:pl-18 lg:pl-20"
      )}
    >
      {children}
    </main>
  );
}
