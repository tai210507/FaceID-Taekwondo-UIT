import { Outlet, createFileRoute } from "@tanstack/react-router";
import { TooltipProvider } from "@workspace/ui/components/tooltip";

import { CommandMenu } from "@/components/command-menu";
import { BottomNav } from "@/components/shell/bottom-nav";
import { AppSidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import { StaffGate } from "@/features/staff/components/staff-gate";

export const Route = createFileRoute("/_app")({ component: AppLayout });

function AppLayout() {
  return (
    <StaffGate>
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
    </StaffGate>
  );
}
