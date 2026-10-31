import { Link, Navigate, Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Button } from "@tku-face-id/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tku-face-id/ui/components/dropdown-menu";
import { Kbd } from "@tku-face-id/ui/components/kbd";
import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tku-face-id/ui/components/tooltip";
import { cn } from "@tku-face-id/ui/lib/utils";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  GitCommitHorizontal,
  EllipsisVertical,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScanFace,
  Search,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { useState, type ReactElement, type ReactNode } from "react";

import { clock } from "@/components/arrival-chart";
import { CommandMenu, SHORTCUT, openCommandMenu } from "@/components/command-menu";
import Loader from "@/components/loader";
import { Brackets, Panel } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { useTheme } from "@/context/theme-provider";
import { authClient } from "@/lib/auth-client";
import { useClubDate } from "@/lib/club-date";
import { useTranslations } from "use-intl";

import { LOCALES, T, useLocale } from "@/lib/i18n";
import { StaffContext, type Me } from "@/lib/staff";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/", label: "attendance", icon: ScanFace },
  { to: "/members", label: "members", icon: Users },
  { to: "/settings", label: "settings", icon: Settings },
] as const;

const NAV_LINK =
  "flex h-10 items-center gap-3 px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground";

const ROLE_LABEL = { manager: "manager", attendance: "attendance" } as const;
const COLLAPSED_KEY = "tku-face-id:sidebar-collapsed";
const RECENT = 5;

type Today = FunctionReturnType<typeof api.attendance.byDate> | undefined;
type Members = FunctionReturnType<typeof api.members.list> | undefined;
type Sheet = FunctionReturnType<typeof api.sheets.current> | undefined;

const signOut = () => authClient.signOut();

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

function AppLayout() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.staff.me, isAuthenticated ? {} : "skip");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  if (isLoading || (isAuthenticated && me === undefined)) return <Loader />;
  if (!isAuthenticated || !me) return <Navigate to="/login" />;
  if (!me.role) return <NoAccess username={me.username} />;

  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };

  return (
    <StaffContext.Provider value={me as Me}>
      <TooltipProvider>
        {/* Only <main> scrolls, so the sidebar and top bar stay put and the scrollbar spans the content alone. */}
        <div
          className={cn(
            "grid h-svh overflow-hidden transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none",
            collapsed ? "md:grid-cols-[3.5rem_1fr]" : "md:grid-cols-[15rem_1fr]"
          )}
        >
          <Sidebar me={me as Me} collapsed={collapsed} />
          <div className="flex min-h-0 min-w-0 flex-col">
            <TopBar me={me as Me} collapsed={collapsed} onToggle={toggle} />
            <main
              id="main"
              className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 pb-24 md:p-6 lg:p-8"
            >
              <Outlet />
            </main>
          </div>
        </div>
        <BottomNav />
        <CommandMenu />
      </TooltipProvider>
    </StaffContext.Provider>
  );
}

function Sidebar({ me, collapsed }: { me: Me; collapsed: boolean }) {
  const today = useQuery(api.attendance.byDate, { date: useClubDate() });
  const members = useQuery(api.members.list);
  const sheet = useQuery(api.sheets.current);
  const t = useTranslations("general");
  const badges: Partial<Record<(typeof NAV)[number]["to"], ReactNode>> = {
    "/members": members?.length,
    "/settings": sheet === null && (
      <span className="size-1.5 bg-amber-500" title={t("shell.sheet_not_connected")} />
    ),
  };

  return (
    <aside className="hidden h-svh min-w-0 flex-col overflow-hidden border-r md:flex">
      <Link
        to="/"
        aria-label="Taekwondo UIT"
        className="flex h-14 shrink-0 items-center gap-3 border-b px-3"
      >
        <img src="/logo.png" alt="" className="size-8 shrink-0 rounded-full bg-white" />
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
        <WithTooltip
          label={<T k="shell.search_shortcut" values={{ shortcut: SHORTCUT }} />}
          show={collapsed}
        >
          <Button
            variant="outline"
            onClick={openCommandMenu}
            aria-label={collapsed ? t("search") : undefined}
            aria-keyshortcuts="Control+K Meta+K"
            className={cn(
              "group relative h-9 w-full gap-2 border-border/70 text-xs font-normal text-muted-foreground",
              collapsed ? "px-0" : "justify-start px-2.5"
            )}
          >
            <Brackets className="-m-px transition-colors group-hover:border-foreground/80" />
            <Search className="size-4 shrink-0" strokeWidth={1.75} />
            {!collapsed && (
              <>
                <T k="search" />
                <Kbd className="ml-auto bg-transparent text-[11px]">{SHORTCUT}</Kbd>
              </>
            )}
          </Button>
        </WithTooltip>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <nav aria-label={t("shell.main_nav")} className="flex flex-col gap-1 px-2 pt-3 pb-2">
          {NAV.map(({ to, label, icon: Icon }) => (
            <WithTooltip key={to} label={t(label)} show={collapsed}>
              <Link
                to={to}
                aria-label={collapsed ? t(label) : undefined}
                activeOptions={{ exact: true, includeSearch: false }}
                className={NAV_LINK}
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
                {!collapsed && (
                  <>
                    <T k={label} />
                    <span className="ml-auto flex items-center text-xs font-normal text-muted-foreground tabular-nums">
                      {badges[to]}
                    </span>
                  </>
                )}
              </Link>
            </WithTooltip>
          ))}
        </nav>
        {collapsed ? (
          <RailTurnout present={today?.length} total={members?.length} />
        ) : (
          <TodayPanel today={today} members={members} />
        )}
      </div>

      {!collapsed && <SheetStatus sheet={sheet} today={today} />}
      <BuildVersion collapsed={collapsed} />
      <div className={cn("border-t p-2", collapsed && "flex justify-center")}>
        <UserMenu me={me} compact={collapsed} />
      </div>
    </aside>
  );
}

/** Which build is running, so a reported problem can be matched to a commit. */
function BuildVersion({ collapsed }: { collapsed: boolean }) {
  const label = useTranslations("general")("shell.build_version", { build: __BUILD__ });
  return (
    <WithTooltip label={label} show={collapsed}>
      <p
        tabIndex={collapsed ? 0 : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          "flex h-9 shrink-0 items-center gap-2.5 border-t px-3 text-xs whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring",
          collapsed && "justify-center px-0"
        )}
      >
        <GitCommitHorizontal className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        {!collapsed && (
          <>
            <T k="shell.build" />
            <span className="ml-auto font-mono text-foreground">{__BUILD__}</span>
          </>
        )}
      </p>
    </WithTooltip>
  );
}

function WithTooltip({
  label,
  show,
  children,
}: {
  label: ReactNode;
  show: boolean;
  children: ReactElement;
}) {
  if (!show) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/** Today's turnout and the latest arrivals, framed like the dashboard's panels, on every screen. */
function TodayPanel({ today, members }: { today: Today; members: Members }) {
  const present = today?.length;
  const total = members?.length;
  const share = present !== undefined && total ? Math.min(1, present / total) : 0;
  const t = useTranslations("general");
  return (
    <Panel aria-labelledby="sidebar-today" className="mx-2 mt-2 mb-3 bg-transparent">
      <Link
        to="/"
        className="block space-y-2 p-3 whitespace-nowrap transition-colors outline-none hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
      >
        <h2 id="sidebar-today" className="text-xs text-muted-foreground">
          <T k="today" />
        </h2>
        {present === undefined || total === undefined ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <span className="block text-sm">
            <span className="text-lg font-semibold tabular-nums">{present}</span>
            <span className="text-muted-foreground tabular-nums">
              {" / "}
              <T k="shell.total_present" values={{ total }} />
            </span>
          </span>
        )}
        <span className="block h-1 bg-muted" aria-hidden>
          <span
            className="block h-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${share * 100}%` }}
          />
        </span>
      </Link>
      <div className="border-t px-3 pt-2.5 pb-3">
        <h3 className="mb-1.5 text-xs text-muted-foreground">
          <T k="shell.just_arrived" />
        </h3>
        {today === undefined ? (
          <div className="space-y-1.5" role="status" aria-label={t("loading")}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-3.5 w-full" />
            ))}
          </div>
        ) : today.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            <T k="shell.no_checkins" />
          </p>
        ) : (
          <ol className="space-y-1" aria-label={t("shell.latest_checkins")}>
            {today.slice(0, RECENT).map((row, i) => (
              <li
                key={row.id}
                className="flex animate-in items-center gap-2 text-xs fade-in slide-in-from-top-1 motion-reduce:animate-none"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0",
                    row.sheet.status === "failed"
                      ? "bg-amber-500"
                      : i === 0
                        ? "bg-brand"
                        : "bg-foreground/25"
                  )}
                />
                <span className="min-w-0 flex-1 truncate">
                  {row.name}
                  {row.sheet.status === "failed" && (
                    <span className="sr-only">
                      <T k="shell.not_written_suffix" />
                    </span>
                  )}
                </span>
                <time className="text-muted-foreground tabular-nums">{clock(row.markedAt)}</time>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Panel>
  );
}

/** The collapsed rail keeps the turnout: the count, with a vertical track for its share. */
function RailTurnout({ present, total }: { present?: number; total?: number }) {
  const share = present !== undefined && total ? Math.min(1, present / total) : 0;
  const t = useTranslations("general");
  const label =
    present === undefined || total === undefined
      ? t("shell.today_loading")
      : t("shell.today_turnout", { present, total });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to="/"
            aria-label={label}
            className="relative mx-2 mt-2 flex flex-col items-center gap-2 py-2.5 outline-none hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
          />
        }
      >
        <Brackets className="border-foreground/30" />
        {present === undefined ? (
          <Skeleton className="size-5" />
        ) : (
          <span className="text-sm font-semibold tabular-nums">{present}</span>
        )}
        <span className="flex h-10 w-1 flex-col justify-end bg-muted" aria-hidden>
          <span className="block w-full bg-brand" style={{ height: `${share * 100}%` }} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/** Where today's marks go, and whether any failed to get there. */
function SheetStatus({ sheet, today }: { sheet: Sheet; today: Today }) {
  if (sheet === undefined) return null;
  const failed = today?.filter((row) => row.sheet.status === "failed").length ?? 0;
  const t = useTranslations("general");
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
              <a
                href={`https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            <ExternalLink />
          </Button>
        </>
      )}
    </div>
  );
}

function TopBar({ me, collapsed, onToggle }: { me: Me; collapsed: boolean; onToggle: () => void }) {
  const { pathname } = useLocation();
  const page = NAV.find((item) => item.to === pathname) ?? NAV[0];
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const t = useTranslations("general");
  const toggleLabel = t(collapsed ? "shell.expand_sidebar" : "shell.collapse_sidebar");
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 md:pr-6 md:pl-3 lg:pr-8">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden text-muted-foreground md:inline-flex"
              aria-label={toggleLabel}
              onClick={onToggle}
            />
          }
        >
          <ToggleIcon strokeWidth={1.75} />
        </TooltipTrigger>
        <TooltipContent side="bottom">{toggleLabel}</TooltipContent>
      </Tooltip>
      <span className="hidden h-4 w-px bg-border md:block" aria-hidden />
      <img src="/logo.png" alt="" className="size-7 rounded-full bg-white md:hidden" />
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden truncate text-muted-foreground sm:inline">CLB Taekwondo UIT</span>
        <span className="hidden text-muted-foreground sm:inline" aria-hidden>
          /
        </span>
        <page.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="truncate font-medium">
          <T k={page.label} />
        </span>
      </p>
      <Button
        variant="ghost"
        size="icon"
        className="ml-auto md:hidden"
        aria-label={t("search")}
        onClick={openCommandMenu}
      >
        <Search />
      </Button>
      <LanguageSwitcher />
      <ThemeToggle />
      {/* The sidebar holds the account menu; phones have no sidebar, so they keep it here. */}
      <div className="md:hidden">
        <UserMenu me={me} compact />
      </div>
    </header>
  );
}

function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  return (
    <div className="md:ml-auto">
      <Segmented
        label={useTranslations("general")("language")}
        options={LOCALES.map((id) => ({ id, label: id.toUpperCase() }))}
        value={locale}
        onChange={setLocale}
      />
    </div>
  );
}

/** One click flips between light and dark; following the system is left to the command menu. */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const label = useTranslations("general")(
    resolvedTheme === "dark" ? "shell.switch_to_light" : "shell.switch_to_dark"
  );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label={label}
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          />
        }
      >
        <Sun className="dark:hidden" strokeWidth={1.75} />
        <Moon className="hidden dark:block" strokeWidth={1.75} />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/** The signed-in account: the sidebar's last row, or just the avatar on phones and in the collapsed rail. */
function UserMenu({ me, compact }: { me: Me; compact: boolean }) {
  const t = useTranslations("general");
  const role = t(ROLE_LABEL[me.role]);
  const avatar = (
    <span className="grid size-8 shrink-0 place-items-center bg-foreground text-xs font-semibold text-background">
      {initials(me.name)}
    </span>
  );
  const who = (
    <span className="min-w-0 flex-1 text-left leading-tight">
      <span className="block truncate text-sm font-medium">{me.name}</span>
      <span className="block truncate text-xs text-muted-foreground">{role}</span>
    </span>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={t("shell.account", { name: me.name, role })}
            className={cn(
              "h-auto gap-2.5 font-normal",
              compact ? "size-9 p-0" : "w-full p-2 data-popup-open:bg-muted"
            )}
          />
        }
      >
        {avatar}
        {!compact && (
          <>
            {who}
            <EllipsisVertical className="text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? "bottom" : "right"}
        align="end"
        sideOffset={compact ? 4 : 12}
        className="w-60"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-2.5 text-foreground">
            {avatar}
            {who}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOut />
          <T k="logout" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BottomNav() {
  return (
    <nav
      aria-label={useTranslations("general")("shell.main_nav")}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: true, includeSearch: false }}
          className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground data-[status=active]:text-foreground"
        >
          <Icon className="size-5" strokeWidth={1.75} />
          <T k={label} />
        </Link>
      ))}
    </nav>
  );
}

function NoAccess({ username }: { username: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <img src="/logo.png" alt="" className="size-12 rounded-full bg-white" />
      <h1 className="text-xl font-semibold">
        <T k="shell.no_access_title" />
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        <T k="shell.no_access_description" values={{ username }} />
      </p>
      <Button variant="outline" onClick={signOut}>
        <T k="logout" />
      </Button>
    </main>
  );
}
