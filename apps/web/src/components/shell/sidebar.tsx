import { Link } from "@tanstack/react-router";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { Kbd } from "@workspace/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useQuery } from "convex/react";
import { ExternalLink, FileSpreadsheet, GitCommitHorizontal, Search, Tag } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { SHORTCUT, openCommandMenu } from "@/components/command-menu";
import { Brackets } from "@/components/panel";
import { RailTooltip, useSidebar } from "@/components/shell/sidebar-layout";
import { TodayPanel, RailTurnout } from "@/components/shell/today-panel";
import { UserMenu } from "@/components/shell/user-menu";
import { useTodayAttendance } from "@/lib/attendance";
import { spreadsheetUrl } from "@/lib/external-links";
import { T } from "@/lib/i18n";
import { NAV, type NavPath } from "@/lib/nav";
import { shortVersion, useUpdates } from "@/lib/updates";
import BrandMark from "@/components/brand";

const NAV_LINK =
  "flex h-10 items-center gap-3 px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground";

export function Sidebar() {
  const { collapsed } = useSidebar();
  return (
    <aside className="hidden h-full min-w-0 flex-col overflow-hidden border-r md:flex">
      <Link
        to="/"
        aria-label="Taekwondo UIT"
        className="flex h-14 shrink-0 items-center gap-3 border-b px-3"
      >
        <BrandMark />
        {!collapsed && (
          <span className="min-w-0 leading-tight whitespace-nowrap">
            <span className="block truncate text-sm font-semibold">Taekwondo UIT</span>
            <span className="block truncate text-xs text-muted-foreground">
              <T k="subtitle" />
            </span>
          </span>
        )}
      </Link>
      <div className="p-2 pb-0">
        <SearchButton />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <SidebarNav />
        {collapsed ? <RailTurnout /> : <TodayPanel />}
      </div>
      {!collapsed && <SheetStatus />}
      <BuildVersion />
      <div className={cn("border-t p-2", collapsed && "flex justify-center")}>
        <UserMenu compact={collapsed} />
      </div>
    </aside>
  );
}

function SearchButton() {
  const { collapsed } = useSidebar();
  const t = useTranslations("general");
  return (
    <RailTooltip label={<T k="shell.search_shortcut" values={{ shortcut: SHORTCUT }} />}>
      <Button
        variant="ghost"
        onClick={openCommandMenu}
        aria-label={collapsed ? t("search") : undefined}
        aria-keyshortcuts="Control+K Meta+K"
        className={cn(
          "group relative h-9 w-full gap-2 border-border rounded-none active:not-aria-[haspopup]:scale-none text-xs font-normal text-muted-foreground",
          collapsed ? "px-0" : "justify-start px-2.5"
        )}
      >
        <Brackets className="-m-px transition-colors group-hover:border-foreground/80" />
        <Search className="size-4 shrink-0" strokeWidth={1.75} />
        {!collapsed && (
          <>
            <T k="search" />
            <Kbd className="ml-auto text-xs">{SHORTCUT}</Kbd>
          </>
        )}
      </Button>
    </RailTooltip>
  );
}

function SidebarNav() {
  const { collapsed } = useSidebar();
  const members = useQuery(api.members.list);
  const sheet = useQuery(api.sheets.current);
  const t = useTranslations("general");
  const badges: Partial<Record<NavPath, ReactNode>> = {
    "/members": members?.length,
    "/settings": sheet === null && (
      <span className="size-1.5 bg-amber-500" title={t("shell.sheet_not_connected")} />
    ),
  };
  return (
    <nav aria-label={t("shell.main_nav")} className="flex flex-col gap-1 px-2 pt-3 pb-2">
      {NAV.map(({ to, label, icon: Icon }) => (
        <RailTooltip key={to} label={t(label)}>
          <Link
            to={to}
            aria-label={collapsed ? t(label) : undefined}
            activeOptions={{ exact: true, includeSearch: false }}
            className={NAV_LINK}
          >
            <Icon className="size-4.5 shrink-0" strokeWidth={1.75} />
            {!collapsed && (
              <>
                <T k={label} />
                <span className="ml-auto flex items-center text-xs font-normal text-muted-foreground tabular-nums">
                  {badges[to]}
                </span>
              </>
            )}
          </Link>
        </RailTooltip>
      ))}
    </nav>
  );
}

function SheetStatus() {
  const sheet = useQuery(api.sheets.current);
  const today = useTodayAttendance();
  const t = useTranslations("general");
  if (sheet === undefined) return null;
  const failed = today?.filter((row) => row.sheet.status === "failed").length ?? 0;
  return (
    <div className="flex items-center gap-2.5 border-t px-3 py-2.5 text-xs whitespace-nowrap">
      <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      {sheet === null ? (
        <Link
          to="/settings"
          className="min-w-0 flex-1 truncate text-amber-600 hover:underline dark:text-amber-400"
        >
          <T k="shell.sheet_not_connected" />
        </Link>
      ) : (
        <>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate">Google Sheet · {sheet.tab}</span>
            <span
              className={cn(
                "block truncate",
                failed ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"
              )}
            >
              {failed ? (
                <T k="shell.unwritten" values={{ n: failed }} />
              ) : (
                <T k="shell.connected" />
              )}
            </span>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("open_sheet")}
            className="text-muted-foreground"
            nativeButton={false}
            render={
              <a href={spreadsheetUrl(sheet.spreadsheetId)} target="_blank" rel="noreferrer" />
            }
          >
            <ExternalLink />
          </Button>
        </>
      )}
    </div>
  );
}

function BuildVersion() {
  const { collapsed } = useSidebar();
  const t = useTranslations("general");
  const app = useUpdates()?.app;
  // A browser or a dev build has no installed version, so it shows the commit instead.
  const version = app && app.channel !== "dev" ? app.version : null;
  const label = version
    ? t("shell.version_full", { version, build: __BUILD__ })
    : t("shell.build_version", { build: __BUILD__ });
  const Icon = version ? Tag : GitCommitHorizontal;
  const row = (
    <p
      tabIndex={version || collapsed ? 0 : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "flex h-9 shrink-0 items-center gap-2.5 border-t text-xs whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring",
        collapsed ? "justify-center px-0" : "px-3"
      )}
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
    </p>
  );
  if (!version) return <RailTooltip label={label}>{row}</RailTooltip>;
  return (
    <Tooltip>
      <TooltipTrigger render={row} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
