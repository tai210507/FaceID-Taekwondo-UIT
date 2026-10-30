import { Link, Navigate, Outlet, createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Button } from "@tku-face-id/ui/components/button";
import { useConvexAuth, useQuery } from "convex/react";
import { LayoutDashboard, LogOut, Settings, Users } from "lucide-react";

import Loader from "@/components/loader";
import { ModeToggle } from "@/components/mode-toggle";
import { authClient } from "@/lib/auth-client";
import { StaffContext, type Me } from "@/lib/staff";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/", label: "Điểm danh", icon: LayoutDashboard },
  { to: "/members", label: "Người tập", icon: Users },
  { to: "/settings", label: "Cài đặt", icon: Settings },
] as const;

const ROLE_LABEL = { manager: "Quản lý", attendance: "Điểm danh" } as const;

const signOut = () => authClient.signOut();

function AppLayout() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.staff.me, isAuthenticated ? {} : "skip");
  if (isLoading || (isAuthenticated && me === undefined)) return <Loader />;
  if (!isAuthenticated || !me) return <Navigate to="/login" />;
  if (!me.role) return <NoAccess email={me.email} />;
  return (
    <StaffContext.Provider value={me as Me}>
      <div className="grid min-h-svh md:grid-cols-[15rem_1fr]">
        <aside className="flex flex-col gap-6 border-b bg-muted/40 p-4 md:border-r md:border-b-0">
          <div className="flex items-center gap-3 font-semibold">
            <img src="/logo.png" alt="" className="size-9 rounded-full bg-white" />
            <span className="leading-tight">
              Taekwondo UIT
              <span className="block text-xs font-normal text-muted-foreground">
                Điểm danh Face ID
              </span>
            </span>
          </div>
          <nav aria-label="Chính" className="flex gap-1 md:flex-col">
            {NAV.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
              >
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto space-y-3 text-sm">
            <div>
              <p className="font-medium">{me.name}</p>
              <p className="text-xs text-muted-foreground">
                {me.email} · {ROLE_LABEL[me.role]}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={signOut}>
                <LogOut className="size-4" />
                Đăng xuất
              </Button>
              <ModeToggle />
            </div>
          </div>
        </aside>
        <main className="min-w-0 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </StaffContext.Provider>
  );
}

function NoAccess({ email }: { email: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Tài khoản chưa được cấp quyền</h1>
      <p className="max-w-md text-muted-foreground">
        {email} đã đăng nhập nhưng chưa có quyền Quản lý hoặc Điểm danh. Liên hệ quản lý CLB.
      </p>
      <Button variant="outline" onClick={signOut}>
        Đăng xuất
      </Button>
    </main>
  );
}
