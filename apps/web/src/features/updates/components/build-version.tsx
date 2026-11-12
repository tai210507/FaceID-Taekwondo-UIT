import { useSidebar } from "@workspace/ui/components/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { GitCommitHorizontal, Tag } from "lucide-react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";
import { shortVersion } from "@/lib/updates";
import { useUpdates } from "@/services/updates/hooks";

/** The installed version, or the commit for a browser or dev build, at the foot of the sidebar. */
export function BuildVersion() {
  const collapsed = useSidebar().state === "collapsed";
  const t = useTranslations("general");
  const app = useUpdates()?.app;
  // A browser or a dev build has no installed version, so it shows the commit instead.
  const version = app && app.channel !== "dev" ? app.version : null;
  const label = version
    ? t("shell.version_full", { version, build: __BUILD__ })
    : t("shell.build_version", { build: __BUILD__ });
  const Icon = version ? Tag : GitCommitHorizontal;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <p
            tabIndex={version || collapsed ? 0 : undefined}
            aria-label={collapsed ? label : undefined}
            className={cn(
              "flex h-9 shrink-0 items-center gap-2.5 border-t text-xs whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring",
              // A fixed inset, not centering, so the icon stays put while the sidebar animates its width.
              collapsed ? "px-4" : "px-3"
            )}
          />
        }
      >
        <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        {!collapsed && (
          <>
            {version ? <T k="shell.version" /> : <T k="shell.build" />}
            <span className="ml-auto font-mono text-foreground">
              {version ? shortVersion(version) : __BUILD__}
            </span>
          </>
        )}
      </TooltipTrigger>
      {/* A commit build's expanded row already shows everything the tooltip would. */}
      <TooltipContent side="right" hidden={!version && !collapsed}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
