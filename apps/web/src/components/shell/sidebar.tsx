import { Link, useLocation } from "@tanstack/react-router";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { Kbd } from "@workspace/ui/components/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@workspace/ui/components/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useQuery } from "convex/react";
import { ExternalLink, FileSpreadsheet, GitCommitHorizontal, Search, Tag } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { SHORTCUT, openCommandMenu } from "@/components/command-menu";
import { Brackets } from "@/components/panel";
import { TodayPanel, RailTurnout } from "@/components/shell/today-panel";
import { IS_DESKTOP } from "@/components/shell/top-bar";
import { UserMenu } from "@/components/shell/user-menu";
import { useTodayAttendance } from "@/lib/attendance";
import { spreadsheetUrl } from "@/lib/external-links";
import { T } from "@/lib/i18n";
import { NAV, type NavPath } from "@/lib/nav";
import { shortVersion, useUpdates } from "@/lib/updates";
import BrandMark from "@/components/brand";

const COLLAPSED_KEY = "tku-face-id:sidebar-collapsed";

/** The remembered choice of a full sidebar or a narrow icon rail. It sits above the router outlet so the desktop title bar can toggle it. */
export function AppSidebarProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => localStorage.getItem(COLLAPSED_KEY) !== "1");
  return (
    <SidebarProvider
      open={open}
      onOpenChange={(next) => {
        localStorage.setItem(COLLAPSED_KEY, next ? "0" : "1");
        setOpen(next);
      }}
      className="h-svh flex-col"
      style={{ "--sidebar-width": "15rem" } as CSSProperties}
    >
      {children}
    </SidebarProvider>
  );
}

export function AppSidebar() {
  const collapsed = useSidebar().state === "collapsed";
  return (
    // The desktop shell's 2.5rem title bar sits above the fixed sidebar.
    <Sidebar collapsible="icon" className={cn(IS_DESKTOP && "top-10 h-[calc(100svh-2.5rem)]!")}>
      <SidebarHeader className="h-14 shrink-0 flex-row items-center border-b px-2 py-0">
        <Link to="/" aria-label="Taekwondo UIT" className="flex min-w-0 items-center gap-3">
          <BrandMark />
          <span className="min-w-0 leading-tight whitespace-nowrap group-data-[collapsible=icon]:hidden">
            <span className="block truncate text-sm font-semibold">Taekwondo UIT</span>
            <span className="block truncate text-xs text-muted-foreground">
              <T k="subtitle" />
            </span>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="pb-0">
          <SearchButton />
        </SidebarGroup>
        <SidebarNav />
        {collapsed ? <RailTurnout /> : <TodayPanel />}
      </SidebarContent>
      <SidebarFooter className="gap-0 p-0">
        {!collapsed && <SheetStatus />}
        <BuildVersion />
        <div className={cn("border-t p-2", collapsed && "flex justify-center")}>
          <UserMenu compact={collapsed} />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function SearchButton() {
  const t = useTranslations("general");
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={t("shell.search_shortcut", { shortcut: SHORTCUT })}
          onClick={openCommandMenu}
          aria-keyshortcuts="Control+K Meta+K"
          className="relative h-9 text-muted-foreground"
        >
          <Brackets className="transition-colors group-hover/menu-button:border-foreground/80" />
          <Search />
          <span>
            <T k="search" />
          </span>
          <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">{SHORTCUT}</Kbd>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function SidebarNav() {
  const { pathname } = useLocation();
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
    <nav aria-label={t("shell.main_nav")}>
      <SidebarGroup>
        <SidebarMenu className="gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <SidebarMenuItem key={to}>
              <SidebarMenuButton
                isActive={pathname === to}
                tooltip={t(label)}
                render={<Link to={to} />}
                className="h-10 text-sm text-muted-foreground"
              >
                <Icon strokeWidth={1.75} />
                <span>
                  <T k={label} />
                </span>
              </SidebarMenuButton>
              <SidebarMenuBadge className="top-2.5 font-normal text-muted-foreground">
                {badges[to]}
              </SidebarMenuBadge>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroup>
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
              collapsed ? "justify-center px-0" : "px-3"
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
