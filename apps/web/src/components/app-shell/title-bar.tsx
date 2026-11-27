import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";
import { useTheme } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { useMe } from "@/services/staff/hooks";
import { useUpdates } from "@/services/updates/hooks";
import { TopBarBreadcrumb, TopBarToggle } from "@/components/app-shell/top-bar";
import { IS_DESKTOP, IS_MAC } from "@/lib/desktop";
import BrandMark from "@/components/brand";

// Room for the window buttons that Windows and Linux draw over the title bar (apps/desktop/src/main/window.ts).
// The overlay reports its free area through these env() values.
const OVERLAY_INSET =
  "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 0.5rem)";

/** The desktop window's one top row: sidebar toggle, brand and breadcrumb, then room for the window buttons. Renders nothing in a browser. */
export function TitleBar({ children }: { children?: ReactNode }) {
  const t = useTranslations("general");
  const { me } = useMe();
  const updates = useUpdates();
  const { resolvedTheme } = useTheme();
  // The shell colors its window buttons and launch background to match.
  useEffect(() => {
    window.desktop?.send({ type: "window", action: "theme", dark: resolvedTheme === "dark" });
  }, [resolvedTheme]);
  if (!IS_DESKTOP) return null;

  // The sign-in and no-access screens have no sidebar or page to name.
  const inApp = !!me?.role;

  return (
    <header
      className={cn(
        "[-webkit-app-region:drag] flex h-10 shrink-0 items-center gap-3 border-b bg-background text-sm select-none",
        // Room for the macOS traffic lights, which sit at x 16 (apps/desktop/src/main/index.ts).
        IS_MAC ? "pl-18" : "pl-3"
      )}
      style={IS_MAC ? undefined : { paddingRight: OVERLAY_INSET }}
    >
      {inApp && (
        <span className="flex [-webkit-app-region:no-drag]">
          <TopBarToggle />
        </span>
      )}

      <span className="pointer-events-none flex shrink-0 items-center gap-2">
        <BrandMark className="size-5" />
        <span className="font-medium">Taekwondo UIT</span>
      </span>

      {updates?.app.channel === "canary" && (
        <Badge variant="secondary" className="pointer-events-none">
          {t("updates.nightly")}
        </Badge>
      )}

      {inApp && (
        <span className="pointer-events-none flex min-w-0 items-center gap-3">
          <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
          <TopBarBreadcrumb club={false} />
        </span>
      )}

      {/* An empty item whose margin pushes the rest right. The margin is the header's, so the gap still drags the window. */}
      <span className="ml-auto" aria-hidden />

      {children}
    </header>
  );
}
