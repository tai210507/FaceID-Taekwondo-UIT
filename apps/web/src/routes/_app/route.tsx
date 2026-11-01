import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Button } from "@tku-face-id/ui/components/button";
import { TooltipProvider } from "@tku-face-id/ui/components/tooltip";
import { useConvexAuth, useQuery } from "convex/react";

import { CommandMenu } from "@/components/command-menu";
import { Loader } from "@/components/loader";
import { BottomNav } from "@/components/shell/bottom-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { SidebarLayout } from "@/components/shell/sidebar-layout";
import { TopBar } from "@/components/shell/top-bar";
import { authClient } from "@/lib/auth-client";
import { T } from "@/lib/i18n";
import { StaffContext } from "@/lib/staff";

export const Route = createFileRoute("/_app")({ component: AppLayout });

function AppLayout() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.staff.me, isAuthenticated ? {} : "skip");
  if (isLoading || (isAuthenticated && me === undefined)) return <Loader />;
  if (!isAuthenticated || !me) return <Navigate to="/login" />;
  if (!me.role) return <NoAccess username={me.username} />;

  return (
    <StaffContext value={{ ...me, role: me.role }}>
      <TooltipProvider>
        <SidebarLayout>
          <Sidebar />
          <div className="flex min-h-0 min-w-0 flex-col">
            <TopBar />
            <main
              id="main"
              className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 pb-24 md:p-6 lg:p-8"
            >
              <Outlet />
            </main>
          </div>
        </SidebarLayout>
        <BottomNav />
        <CommandMenu />
      </TooltipProvider>
    </StaffContext>
  );
}

function NoAccess({ username }: { username: string }) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <img src="/logo.png" alt="" className="size-12 rounded-full bg-white" />
      <h1 className="text-xl font-semibold">
        <T k="shell.no_access_title" />
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        <T k="shell.no_access_description" values={{ username }} />
      </p>
      <Button variant="outline" onClick={() => authClient.signOut()}>
        <T k="logout" />
      </Button>
    </main>
  );
}
