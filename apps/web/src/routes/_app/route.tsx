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
import { useConvexAuth, useQuery } from "convex/react";
import { LogOut, ScanFace, Settings, Users } from "lucide-react";

import Loader from "@/components/loader";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";
import { StaffContext, type Me } from "@/lib/staff";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/", label: "Điểm danh", icon: ScanFace },
  { to: "/members", label: "Người tập", icon: Users },
  { to: "/settings", label: "Cài đặt", icon: Settings },
] as const;

const ROLE_LABEL = { manager: "Quản lý", attendance: "Điểm danh" } as const;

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
  if (isLoading || (isAuthenticated && me === undefined)) return <Loader />;
  if (!isAuthenticated || !me) return <Navigate to="/login" />;
  if (!me.role) return <NoAccess email={me.email} />;
  return (
    <StaffContext.Provider value={me as Me}>
      <TooltipProvider>
        <div className="grid min-h-svh md:grid-cols-[3.5rem_1fr]">
          <aside className="sticky top-0 hidden h-svh flex-col border-r md:flex">
            <Link
              to="/"
              aria-label="Taekwondo UIT"
              className="grid h-14 shrink-0 place-items-center border-b"
            >
              <img src="/logo.png" alt="" className="size-8 rounded-full bg-white" />
            </Link>
            <nav aria-label="Chính" className="flex flex-col items-center gap-1 py-3">
              {NAV.map(({ to, label, icon: Icon }) => (
                <Tooltip key={to}>
                  <TooltipTrigger
                    render={
                      <Link
                        to={to}
                        aria-label={label}
                        activeOptions={{ exact: true }}
                        className="grid size-10 place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[status=active]:bg-muted data-[status=active]:text-foreground"
                      />
                    }
                  >
                    <Icon className="size-[18px]" strokeWidth={1.75} />
                  </TooltipTrigger>
                  <TooltipContent side="right">{label}</TooltipContent>
                </Tooltip>
              ))}
            </nav>
          </aside>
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
