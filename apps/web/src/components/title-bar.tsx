import { api } from "@workspace/backend/convex/_generated/api";
import { cn } from "@workspace/ui/lib/utils";
import { useConvexAuth, useQuery } from "convex/react";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";

import { Breadcrumb, IS_DESKTOP, SidebarToggle } from "@/components/shell/top-bar";
import BrandMark from "@/components/brand";

/** apps/desktop/src/bun/index.ts carries these out on the window. */
type WindowAction = "minimize" | "toggle-maximize" | "close";

const send = (action: WindowAction) => window.__electrobunSendToHost?.({ type: "window", action });

// macOS draws its own traffic lights inside the bar, so it gets no buttons of ours.
const IS_MAC = /Mac/.test(navigator.platform);

// The host does not report maximize state. Without a native title bar a maximized page fills the work area.
const isMaximized = () =>
  window.innerWidth >= screen.availWidth && window.innerHeight >= screen.availHeight;

const CONTROL =
  "electrobun-webkit-app-region-no-drag grid h-full w-11 place-items-center text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground";

/** The desktop window's one top row: sidebar toggle, brand and breadcrumb, then the window buttons. Renders nothing in a browser. */
export function TitleBar() {
  const t = useTranslations("general");
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.staff.me, isAuthenticated ? {} : "skip");
  const [maximized, setMaximized] = useState(isMaximized);
  useEffect(() => {
    const update = () => setMaximized(isMaximized());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  if (!IS_DESKTOP) return null;

  // The sign-in and no-access screens have no sidebar or page to name.
  const inApp = !!me?.role;

  return (
    <header
      className={cn(
        "electrobun-webkit-app-region-drag flex h-10 shrink-0 items-center gap-3 border-b bg-background text-sm select-none",
        // Room for the macOS traffic lights, which sit at x 16 (apps/desktop/src/bun/index.ts).
        IS_MAC ? "pl-18" : "pl-3"
      )}
      onDoubleClick={(e) => e.target === e.currentTarget && send("toggle-maximize")}
    >
      {inApp && (
        <span className="electrobun-webkit-app-region-no-drag flex">
          <SidebarToggle />
        </span>
      )}
      <span className="pointer-events-none flex shrink-0 items-center gap-2">
        <BrandMark className="size-5" />
        <span className="font-medium">Taekwondo UIT</span>
      </span>
      {/* The update channel pill goes here. */}
      {inApp && (
        <span className="pointer-events-none flex min-w-0 items-center gap-3">
          <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
          <Breadcrumb club={false} />
        </span>
      )}
      {!IS_MAC && (
        <span className="ml-auto flex h-full shrink-0">
          <button
            type="button"
            className={CONTROL}
            aria-label={t("window.minimize")}
            onClick={() => send("minimize")}
          >
            <Minus className="size-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className={CONTROL}
            aria-label={t(maximized ? "window.restore" : "window.maximize")}
            onClick={() => send("toggle-maximize")}
          >
            {maximized ? (
              <Copy className="size-3.5 -scale-x-100" strokeWidth={1.5} />
            ) : (
              <Square className="size-3.5" strokeWidth={1.5} />
            )}
          </button>
          <button
            type="button"
            className={cn(
              CONTROL,
              "hover:bg-red-600 hover:text-white focus-visible:bg-red-600 focus-visible:text-white"
            )}
            aria-label={t("window.close")}
            onClick={() => send("close")}
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </span>
      )}
    </header>
  );
}
