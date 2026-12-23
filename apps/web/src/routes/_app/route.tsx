import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { SidebarContent } from "@workspace/ui/components/sidebar";
import { TooltipProvider } from "@workspace/ui/components/tooltip";

import { CommandMenu } from "@/components/command-menu";
import { AppMain } from "@/components/app-shell/app-main";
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

// This stays free of the sidebar's state, or every toggle would render the whole page again.
function AppLayout() {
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
              <AppSidebarAccount>{(compact) => <StaffMenu compact={compact} />}</AppSidebarAccount>
            </AppSidebarFooter>
          </AppSidebar>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TitleBar>
              <UpdateButton />
            </TitleBar>
            <TopBar>
              <StaffMenu compact />
            </TopBar>
            <AppMain>
              <Outlet />
            </AppMain>
          </div>
        </div>
        <BottomNav />
        <CommandMenu />
      </TooltipProvider>
    </StaffGate>
  );
}
