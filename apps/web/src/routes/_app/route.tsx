import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { SidebarContent, useSidebar } from "@workspace/ui/components/sidebar";
import { TooltipProvider } from "@workspace/ui/components/tooltip";

import { CommandMenu } from "@/components/command-menu";
import { BottomNav } from "@/components/app-shell/bottom-nav";
import {
  AppSidebar,
  AppSidebarAccount,
  AppSidebarFold,
  AppSidebarFooter,
  AppSidebarHeader,
  AppSidebarNav,
  AppSidebarSearch,
  AppSidebarSwap,
} from "@/components/app-shell/app-sidebar";
import { TitleBar } from "@/components/app-shell/title-bar";
import { TopBar } from "@/components/app-shell/top-bar";
import { TodayPanel, TodayRail } from "@/features/attendance/components/today-panel";
import { MembersCount } from "@/features/members/components/members-count";
import { SheetMissingDot, SheetStatus } from "@/features/sheets/components/sheet-status";
import { StaffGate } from "@/features/staff/components/staff-gate";
import { StaffMenu } from "@/features/staff/components/staff-menu";
import { BuildVersion } from "@/features/updates/components/build-version";
import { UpdateButton } from "@/features/updates/components/update-button";

export const Route = createFileRoute("/_app")({
  // Without this, a signed-out launch waits on the session request before it shows the sign-in form.
  beforeLoad: ({ context }) => {
    if (!context.hasStoredSession()) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

function AppLayout() {
  const collapsed = useSidebar().state === "collapsed";

  return (
    <StaffGate>
      <TooltipProvider>
        {/* Only <main> scrolls, so the sidebar and top bar stay put and the scrollbar spans the content alone. */}
        <div className="flex h-full overflow-hidden">
          <AppSidebar>
            <AppSidebarHeader />
            <SidebarContent className="relative z-10">
              <AppSidebarSearch />
              <AppSidebarNav
                badges={{ "/members": <MembersCount />, "/settings": <SheetMissingDot /> }}
              />
              <AppSidebarSwap rail={<TodayRail />}>
                <TodayPanel />
              </AppSidebarSwap>
            </SidebarContent>
            <AppSidebarFooter>
              <AppSidebarFold>
                <SheetStatus />
              </AppSidebarFold>
              <BuildVersion />
              <AppSidebarAccount>
                <StaffMenu compact={collapsed} />
              </AppSidebarAccount>
            </AppSidebarFooter>
          </AppSidebar>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TitleBar>
              <UpdateButton />
            </TitleBar>
            <TopBar>
              <StaffMenu compact />
            </TopBar>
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
    </StaffGate>
  );
}
