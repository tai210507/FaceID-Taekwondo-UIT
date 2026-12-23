import { useSidebar } from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import { useTheme } from "next-themes";
import { useEffect, type ReactNode } from "react";

import { useMe } from "@/services/staff/hooks";
import { HEADER_LINE, TopBarBreadcrumb, TopBarToggle } from "@/components/app-shell/top-bar";
import { IS_DESKTOP, IS_MAC } from "@/lib/desktop";
import BrandMark from "@/components/brand";
import { useUpdates } from "@/services/updates/hooks";

// Room for the window buttons that Windows and Linux draw over the title bar (apps/desktop/src/main/window.ts).
// The overlay reports its free area through these env() values.
const OVERLAY_INSET =
  "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 0.5rem)";

function leftInsetClass(standalone: boolean, underToggle: boolean) {
  if (standalone) return IS_MAC ? "pl-18" : "pl-3";
  if (underToggle) return "pl-18 md:pl-20";
  return IS_MAC ? "pl-18 md:pl-3" : "pl-3";
}

/** The desktop window's top row. `standalone` renders only on signed-out screens; inside the app, the sidebar owns the left title bar and this bar sits over the main pane. */
export function TitleBar({
  children,
  standalone = false,
}: {
  children?: ReactNode;
  standalone?: boolean;
}) {
  const { me } = useMe();
  const { resolvedTheme } = useTheme();
  const collapsed = useSidebar().state === "collapsed";
  // The shell colors its window buttons and launch background to match.
  useEffect(() => {
    if (!standalone) return;
    window.desktop?.send({ type: "window", action: "theme", dark: resolvedTheme === "dark" });
  }, [resolvedTheme, standalone]);
  if (!IS_DESKTOP) return null;

  // The sign-in and no-access screens have no sidebar, so only the standalone bar renders there.
  const inApp = !!me?.role;
  if (standalone && inApp) return null;

  // The Mac rail is narrower than the window buttons, so the toggle beside them overlaps this bar.
  const underToggle = !standalone && IS_MAC && collapsed;

  return (
    <>
      <header
        data-glide
        className={cn(
          HEADER_LINE,
          "flex h-10 shrink-0 items-center gap-3 text-sm select-none [-webkit-app-region:drag]",
          leftInsetClass(standalone, underToggle)
        )}
        style={IS_MAC ? undefined : { paddingRight: OVERLAY_INSET }}
      >
        <span
          className={cn(
            "pointer-events-none flex shrink-0 items-center gap-2",
            !standalone && "md:hidden"
          )}
        >
          <BrandMark className="size-5" />
          <span className="font-medium">Taekwondo UIT</span>
        </span>

        {!standalone && (
          <span className="pointer-events-none flex min-w-0 items-center gap-3">
            <span className="h-4 w-px shrink-0 bg-border md:hidden" aria-hidden />
            <TopBarBreadcrumb club={false} />
          </span>
        )}

        {/* An empty item whose margin pushes the rest right. The margin is the header's, so the gap still drags the window. */}
        <span className="ml-auto" aria-hidden />

        {children}
      </header>
      {!standalone && IS_MAC && <TitleBarMacToggle />}
    </>
  );
}

/** The sidebar's toggle beside the Mac window buttons, which clears the rail's edge when collapsed. It renders after the sidebar and the title bar, since a later drag area would swallow its clicks. */
function TitleBarMacToggle() {
  const { open } = useSidebar();
  const channel = useUpdates()?.app.channel;
  const backdrop = channel === "canary" || channel === "dev";

  return (
    <span
      data-glide
      className={cn(
        "fixed top-1.5 z-20 flex [-webkit-app-region:no-drag]",
        open ? "left-18" : "left-22"
      )}
    >
      <TopBarToggle
        className={cn(backdrop && open && "text-white hover:bg-white/15 hover:text-white")}
      />
    </span>
  );
}
