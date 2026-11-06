import { api } from "@workspace/backend/convex/_generated/api";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useConvexAuth, useQuery } from "convex/react";
import { Copy, Download, LoaderCircle, Minus, RefreshCw, RotateCw, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";

import { Breadcrumb, IS_DESKTOP, SidebarToggle } from "@/components/shell/top-bar";
import BrandMark from "@/components/brand";
import { sendUpdateAction, updateButton, useUpdates, type UpdateState } from "@/lib/updates";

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
      {updates?.app.channel === "canary" && (
        <Badge variant="secondary" className="pointer-events-none">
          {t("updates.nightly")}
        </Badge>
      )}
      {inApp && (
        <span className="pointer-events-none flex min-w-0 items-center gap-3">
          <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
          <Breadcrumb club={false} />
        </span>
      )}
      {/* An empty item whose margin pushes the rest right. The margin is the header's, so double-click still maximizes. */}
      <span className="ml-auto" aria-hidden />
      {updates && <UpdateButton update={updates.update} />}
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

const UPDATE_ICONS: Partial<Record<UpdateState["status"], typeof Download>> = {
  available: Download,
  downloading: LoaderCircle,
  ready: RotateCw,
  error: RefreshCw,
};

/** Offers the update the host found. Nothing downloads or restarts until staff click. */
function UpdateButton({ update }: { update: UpdateState }) {
  const t = useTranslations("general");
  const button = updateButton(update);
  if (!button) return null;
  const { key, values, action } = button;
  const Icon = UPDATE_ICONS[update.status] ?? Download;
  const control = (
    <Button
      size="xs"
      variant={update.status === "error" ? "destructive" : "default"}
      disabled={!action}
      onClick={action && (() => sendUpdateAction(action))}
      className={cn("electrobun-webkit-app-region-no-drag tabular-nums", IS_MAC && "mr-3")}
    >
      <Icon
        data-icon="inline-start"
        className={cn(update.status === "downloading" && "animate-spin")}
      />
      {t(key, values)}
    </Button>
  );
  if (update.status !== "error") return control;
  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipContent side="bottom">{update.message}</TooltipContent>
    </Tooltip>
  );
}
