import { Link, useLocation } from "@tanstack/react-router";
import { Kbd } from "@workspace/ui/components/kbd";
import {
  Sidebar,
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
import { cn } from "@workspace/ui/lib/utils";
import { Search } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { SidebarBackdrop } from "@/components/app-shell/sidebar-backdrop";
import { TopBarToggle } from "@/components/app-shell/top-bar";
import BrandMark from "@/components/brand";
import { SHORTCUT, openCommandMenu } from "@/components/command-menu";
import { Brackets } from "@/components/brackets";
import { IS_DESKTOP, IS_MAC } from "@/lib/desktop";
import { T } from "@/lib/i18n";
import { NAV, type NavPath } from "@/lib/nav";
import { useUpdates } from "@/services/updates/hooks";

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

/** The app's sidebar, a rail when collapsed. The route fills it with the parts below and the features' rows. */
export function AppSidebar({ children }: { children: ReactNode }) {
  return <Sidebar collapsible="icon">{children}</Sidebar>;
}

/** The club's mark and name, linking home. On desktop this row is the sidebar's title bar; canary and dev builds render the blueprint backdrop with the plain white emblem. */
export function AppSidebarHeader() {
  const channel = useUpdates()?.app.channel;
  const backdrop = channel === "canary" || channel === "dev";
  const collapsed = useSidebar().state === "collapsed";

  if (IS_DESKTOP) {
    const padding = collapsed ? "justify-center px-0" : undefined;
    const expandedPadding = IS_MAC ? "pr-2 pl-18" : "px-2";

    return (
      <SidebarHeader
        className={cn(
          "relative h-10 shrink-0 flex-row items-center gap-2 py-0 select-none [-webkit-app-region:drag]",
          !backdrop && "border-b",
          padding ?? expandedPadding
        )}
      >
        {backdrop && <SidebarBackdrop />}
        {(!IS_MAC || !collapsed) && (
          <span className="relative z-10 flex shrink-0 [-webkit-app-region:no-drag]">
            <TopBarToggle
              className={backdrop ? "text-white hover:bg-white/15 hover:text-white" : undefined}
            />
          </span>
        )}
        <Link
          to="/"
          aria-label="Taekwondo UIT"
          className={cn(
            "relative z-10 flex min-w-0 items-center gap-2 group-data-[collapsible=icon]:hidden [-webkit-app-region:no-drag]",
            backdrop && "text-white"
          )}
        >
          <BrandMark plain={backdrop} className="size-5 shrink-0" />
          <span className="truncate text-sm font-semibold">Taekwondo UIT</span>
        </Link>
      </SidebarHeader>
    );
  }

  return (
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
  );
}

/** Opens the command menu. */
export function AppSidebarSearch() {
  const t = useTranslations("general");

  return (
    <SidebarGroup className="pb-0">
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
            <span className="truncate">
              <T k="search" />
            </span>
            <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">{SHORTCUT}</Kbd>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGroup>
  );
}

/** The main navigation. `badges` puts a count or a dot beside a page. */
export function AppSidebarNav({ badges }: { badges: Partial<Record<NavPath, ReactNode>> }) {
  const { pathname } = useLocation();
  const t = useTranslations("general");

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

/** The bordered rows at the foot of the sidebar. */
export function AppSidebarFooter({ children }: { children: ReactNode }) {
  return <SidebarFooter className="gap-0 p-0">{children}</SidebarFooter>;
}

/** The last footer row, which holds the account menu. In the rail, a fixed inset centers the 2.25rem button and keeps it still while the width animates. */
export function AppSidebarAccount({ children }: { children: ReactNode }) {
  const collapsed = useSidebar().state === "collapsed";

  return <div className={cn("border-t p-2", collapsed && "px-1.5")}>{children}</div>;
}
