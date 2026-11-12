import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { useConvexAuth, useQuery } from "convex/react";

import { CommandMenu } from "@/components/command-menu";
import { Loader } from "@/components/loader";
import { BottomNav } from "@/components/shell/bottom-nav";
import { AppSidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import { authClient } from "@/lib/auth-client";
import { T } from "@/lib/i18n";
import { StaffContext } from "@/lib/staff";
import BrandMark from "@/components/brand";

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
        {/* Only <main> scrolls, so the sidebar and top bar stay put and the scrollbar spans the content alone. */}
        <div className="flex h-full overflow-hidden">
          <AppSidebar />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TopBar />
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
    </StaffContext>
  );
}

function NoAccess({ username }: { username: string }) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <BrandMark className="size-12" />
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
