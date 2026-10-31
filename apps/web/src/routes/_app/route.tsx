import { Link, Navigate, Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Button } from "@tku-face-id/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tku-face-id/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tku-face-id/ui/components/tooltip";
import { cn } from "@tku-face-id/ui/lib/utils";
import { useConvexAuth, useQuery } from "convex/react";
import { LogOut, PanelLeftClose, PanelLeftOpen, ScanFace, Settings, Users } from "lucide-react";
import { useState } from "react";

import Loader from "@/components/loader";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";
import { useClubDate } from "@/lib/club-date";
import { StaffContext, type Me } from "@/lib/staff";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/", label: "Điểm danh", icon: ScanFace },
  { to: "/members", label: "Người tập", icon: Users },
  { to: "/settings", label: "Cài đặt", icon: Settings },
] as const;

const ROLE_LABEL = { manager: "Quản lý", attendance: "Điểm danh" } as const;
const COLLAPSED_KEY = "tku-face-id:sidebar-collapsed";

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
  if (!me.role) return <NoAccess email={me.email} />;

  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };

  return (
    <StaffContext.Provider value={me as Me}>
      <TooltipProvider>
        <div
          className={cn(
            "grid min-h-svh transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none",
            collapsed ? "md:grid-cols-[3.5rem_1fr]" : "md:grid-cols-[15rem_1fr]",
          )}
        >
          <Sidebar collapsed={collapsed} onToggle={toggle} />
          <div className="flex min-w-0 flex-col">
            <TopBar me={me as Me} />
            <main className="min-w-0 flex-1 p-4 pb-24 md:p-6 lg:p-8">
              <Outlet />
            </main>
          </div>
        </div>
        <BottomNav />
      </TooltipProvider>
    </StaffContext.Provider>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className="sticky top-0 hidden h-svh min-w-0 flex-col overflow-hidden border-r md:flex">
      <Link
        to="/"
        aria-label="Taekwondo UIT"
        className="flex h-14 shrink-0 items-center gap-3 border-b px-3"
      >
        <img src="/logo.png" alt="" className="size-8 shrink-0 rounded-full bg-white" />
        {!collapsed && (
          <span className="min-w-0 leading-tight whitespace-nowrap">
            <span className="block truncate text-sm font-semibold">Taekwondo UIT</span>
            <span className="block truncate text-xs text-muted-foreground">Điểm danh Face ID</span>
          </span>
        )}
      </Link>
      <nav aria-label="Chính" className="flex flex-col gap-1 p-2">
        {NAV.map(({ to, label, icon: Icon }) => {
          const link = (
            <Link
              to={to}
              aria-label={collapsed ? label : undefined}
              activeOptions={{ exact: true }}
              className="flex h-10 items-center gap-3 px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground"
            >
              <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
              {!collapsed && label}
            </Link>
          );
          return collapsed ? (
            <Tooltip key={to}>
              <TooltipTrigger render={link} />
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          ) : (
            <div key={to}>{link}</div>
          );
        })}
      </nav>
      {!collapsed && <TodayCard />}
      <div className="mt-auto border-t p-2">
        <Button
          variant="ghost"
          className="h-10 w-full justify-start gap-3 px-3 text-sm font-normal text-muted-foreground"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          onClick={onToggle}
        >
          <ToggleIcon className="size-[18px]" strokeWidth={1.75} />
          {!collapsed && "Thu gọn"}
        </Button>
      </div>
    </aside>
  );
}

/** Today's turnout from every screen: the count present and its share of registered members as a track. */
function TodayCard() {
  const date = useClubDate();
  const today = useQuery(api.attendance.byDate, { date });
  const members = useQuery(api.members.list);
  const present = today?.length;
  const total = members?.length;
  const share = present !== undefined && total ? Math.min(1, present / total) : 0;
  return (
    <Link
      to="/"
      className="mx-2 mt-4 block space-y-2 border border-border/70 p-3 whitespace-nowrap transition-colors outline-none hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
    >
      <span className="block text-xs text-muted-foreground">Hôm nay</span>
      <span className="block text-sm">
        <span className="text-lg font-semibold tabular-nums">{present ?? "…"}</span>
        <span className="text-muted-foreground tabular-nums"> / {total ?? "…"} có mặt</span>
      </span>
      <span className="block h-1 bg-muted" aria-hidden>
        <span
          className="block h-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${share * 100}%` }}
        />
      </span>
    </Link>
  );
}

function TopBar({ me }: { me: Me }) {
  const { pathname } = useLocation();
  const page = NAV.find((item) => item.to === pathname) ?? NAV[0];
  const { theme, setTheme } = useTheme();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 md:px-6 lg:px-8">
      <img src="/logo.png" alt="" className="size-7 rounded-full bg-white md:hidden" />
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden truncate text-muted-foreground sm:inline">CLB Taekwondo UIT</span>
        <span className="hidden text-muted-foreground sm:inline" aria-hidden>
          /
        </span>
        <page.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="truncate font-medium">{page.label}</span>
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              className="ml-auto h-9 gap-2 px-1.5 sm:pr-2.5"
              aria-label={`Tài khoản: ${me.name}, ${ROLE_LABEL[me.role]}`}
            />
          }
        >
          <span className="grid size-7 place-items-center bg-foreground text-[11px] font-semibold text-background">
            {initials(me.name)}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-xs font-medium">{me.name}</span>
            <span className="block text-[11px] text-muted-foreground">{ROLE_LABEL[me.role]}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <span className="block text-sm font-medium text-foreground">{me.name}</span>
              <span className="block truncate">{me.email}</span>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Giao diện</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="light">Sáng</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">Tối</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">Theo hệ thống</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut}>
            <LogOut />
            Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function BottomNav() {
  return (
    <nav
      aria-label="Chính"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: true }}
          className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground data-[status=active]:text-foreground"
        >
          <Icon className="size-5" strokeWidth={1.75} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function NoAccess({ email }: { email: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <img src="/logo.png" alt="" className="size-12 rounded-full bg-white" />
      <h1 className="text-xl font-semibold">Tài khoản chưa được cấp quyền</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        {email} đã đăng nhập nhưng chưa có quyền Quản lý hoặc Điểm danh. Liên hệ quản lý CLB.
      </p>
      <Button variant="outline" onClick={signOut}>
        Đăng xuất
      </Button>
    </main>
  );
}
