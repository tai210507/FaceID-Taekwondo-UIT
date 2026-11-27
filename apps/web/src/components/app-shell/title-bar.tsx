import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { useMe } from "@/services/staff/hooks";
import { useUpdates } from "@/services/updates/hooks";
import { TopBarBreadcrumb, TopBarToggle } from "@/components/app-shell/top-bar";
import { IS_DESKTOP, IS_MAC } from "@/lib/desktop";
import BrandMark from "@/components/brand";

/** apps/desktop/src/main/index.ts carries these out on the window. */
type WindowAction = "minimize" | "toggle-maximize" | "close";

const send = (action: WindowAction) => window.desktop?.send({ type: "window", action });

// The host does not report maximize state. Without a native title bar a maximized page fills the work area,
// give or take the 1 px that a fractional display scale rounds away.
const isMaximized = () =>
  window.innerWidth >= screen.availWidth - 1 && window.innerHeight >= screen.availHeight - 1;

const CONTROL =
  "[-webkit-app-region:no-drag] grid h-full w-11 place-items-center text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground";

/** The desktop window's one top row: sidebar toggle, brand and breadcrumb, then the window buttons. Renders nothing in a browser. */
export function TitleBar({ children }: { children?: ReactNode }) {
  const t = useTranslations("general");
  const { me } = useMe();
  const updates = useUpdates();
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
        "[-webkit-app-region:drag] flex h-10 shrink-0 items-center gap-3 border-b bg-background text-sm select-none",
        // Room for the macOS traffic lights, which sit at x 16 (apps/desktop/src/main/index.ts).
        IS_MAC ? "pl-18" : "pl-3"
      )}
      onDoubleClick={(e) => e.target === e.currentTarget && send("toggle-maximize")}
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

      {/* An empty item whose margin pushes the rest right. The margin is the header's, so double-click still maximizes. */}
      <span className="ml-auto" aria-hidden />

      {children}

      {!IS_MAC && (
        <span className="flex h-full shrink-0">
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
