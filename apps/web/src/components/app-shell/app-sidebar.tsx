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
  // The Mac window buttons fill the rail, so its toggle stays put and ends up over the title bar.
  const overTitleBar = useSidebar().state === "collapsed" && IS_MAC;

  if (IS_DESKTOP) {
    return (
      <SidebarHeader
        className={cn(
          "relative h-10 shrink-0 flex-row items-center gap-2 py-0 select-none [-webkit-app-region:drag]",
          !backdrop && "border-b",
          IS_MAC ? "pl-0" : "pl-2.25"
        )}
      >
        {backdrop && <SidebarBackdrop />}
        {/* The Mac inset is a margin, since padding wider than the rail would stretch the header past it. */}
        <span
          className={cn(
            "relative z-10 flex shrink-0 [-webkit-app-region:no-drag]",
            IS_MAC && "ml-18"
          )}
        >
          <TopBarToggle
            className={cn(
              backdrop && !overTitleBar && "text-white hover:bg-white/15 hover:text-white"
            )}
          />
        </span>
        <Link
          to="/"
          aria-label="Taekwondo UIT"
          className={cn(
            "relative z-10 flex min-w-0 items-center gap-2 overflow-hidden rail-hide [-webkit-app-region:no-drag]",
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
    <SidebarHeader className="relative h-14 shrink-0 flex-row items-center px-2 py-0">
      <SidebarBackdrop />
      <Link
        to="/"
        aria-label="Taekwondo UIT"
        className="relative z-10 flex min-w-0 items-center gap-3 text-white"
      >
        <BrandMark plain className="shrink-0" />
        <span className="min-w-0 leading-tight whitespace-nowrap rail-hide">
          <span className="block truncate text-sm font-semibold">Taekwondo UIT</span>
          <span className="block truncate text-xs text-white/80">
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
            <Kbd className="ml-auto rail-hide">{SHORTCUT}</Kbd>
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

/** One slot that shows `children` in the full sidebar and `rail` in the rail, crossfading between them. */
export function AppSidebarSwap({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <div className="[grid-area:1/1] rail-hide">{children}</div>
      <div className="[grid-area:1/1] self-start justify-self-start rail-show">{rail}</div>
    </div>
  );
}

/** A footer row that folds to nothing in the rail, so the rows around it slide instead of jumping. */
export function AppSidebarFold({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-rows-[1fr] overflow-hidden transition-[grid-template-rows] duration-200 ease-linear group-data-[collapsible=icon]:grid-rows-[0fr]">
      <div className="min-h-0 rail-hide">{children}</div>
    </div>
  );
}

/** The bordered rows at the foot of the sidebar. */
export function AppSidebarFooter({ children }: { children: ReactNode }) {
  return <SidebarFooter className="gap-0 p-0">{children}</SidebarFooter>;
}

/** The last footer row, which holds the account menu. The rail's insets leave the menu a 2.25rem square. */
export function AppSidebarAccount({ children }: { children: ReactNode }) {
  return (
    <div className="border-t p-2 transition-[padding] duration-200 ease-linear group-data-[collapsible=icon]:pr-1.25 group-data-[collapsible=icon]:pl-1.5">
      {children}
    </div>
  );
}
