import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { createContext, use, useState, type ReactElement, type ReactNode } from "react";

const COLLAPSED_KEY = "tku-face-id:sidebar-collapsed";

const SidebarContext = createContext<{ collapsed: boolean; toggle: () => void } | null>(null);

export function useSidebar() {
  const sidebar = use(SidebarContext);
  if (!sidebar) throw new Error("useSidebar used outside SidebarLayout");
  return sidebar;
}

/** The remembered choice of a full sidebar or a narrow icon rail. It sits above the router outlet so the desktop title bar can toggle it. */
export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };
  return <SidebarContext value={{ collapsed, toggle }}>{children}</SidebarContext>;
}

/** The two-column shell. */
export function SidebarLayout({ children }: { children: ReactNode }) {
  const { collapsed } = useSidebar();
  return (
    // Only <main> scrolls, so the sidebar and top bar stay put and the scrollbar spans the content alone.
    <div
      className={cn(
        "grid h-full overflow-hidden transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "md:grid-cols-[3.5rem_1fr]" : "md:grid-cols-[15rem_1fr]"
      )}
    >
      {children}
    </div>
  );
}

/** A tooltip that only appears in the rail, where the label it repeats is hidden. */
export function RailTooltip({ label, children }: { label: ReactNode; children: ReactElement }) {
  if (!useSidebar().collapsed) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
