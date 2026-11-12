import { useLocation } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { useSidebar } from "@workspace/ui/components/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { useTranslations } from "use-intl";

import { openCommandMenu } from "@/components/command-menu";
import { StaffMenu } from "@/features/staff/components/staff-menu";
import { T } from "@/lib/i18n";
import { NAV } from "@/lib/nav";
import BrandMark from "@/components/brand";

/** Inside the Electrobun shell, where the window's TitleBar carries the toggle and breadcrumb instead of this bar. */
export const IS_DESKTOP = !!window.__electrobunSendToHost;

export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  const ToggleIcon = open ? PanelLeftClose : PanelLeftOpen;
  const t = useTranslations("general");
  const toggleLabel = t(open ? "shell.collapse_sidebar" : "shell.expand_sidebar");
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden text-muted-foreground md:inline-flex"
            aria-label={toggleLabel}
            onClick={toggleSidebar}
            aria-keyshortcuts="Control+B Meta+B"
          />
        }
      >
        <ToggleIcon strokeWidth={1.75} />
      </TooltipTrigger>
      <TooltipContent side="bottom">{toggleLabel}</TooltipContent>
    </Tooltip>
  );
}

/** The desktop title bar already shows the club name beside the brand mark, so it passes `club={false}`. */
export function Breadcrumb({ club = true }: { club?: boolean }) {
  const { pathname } = useLocation();
  const page = NAV.find((item) => item.to === pathname) ?? NAV[0];
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm">
      {club && (
        <>
          <span className="hidden truncate text-muted-foreground sm:inline">Taekwondo UIT</span>
          <span className="hidden text-muted-foreground sm:inline" aria-hidden>
            /
          </span>
        </>
      )}
      <page.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span className="truncate font-medium">
        <T k={page.label} />
      </span>
    </p>
  );
}

export function TopBar() {
  const t = useTranslations("general");
  const tools = (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="ml-auto md:hidden"
        aria-label={t("search")}
        onClick={openCommandMenu}
      >
        <Search />
      </Button>
      <div className="md:hidden">
        <StaffMenu compact />
      </div>
    </>
  );

  // The sidebar holds search and the user menu from md up. Below that, a narrow desktop window keeps them here.
  if (IS_DESKTOP)
    return (
      <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-4 md:hidden">
        {tools}
      </header>
    );

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 md:pr-6 md:pl-3 lg:pr-8">
      <SidebarToggle />
      <span className="hidden h-4 w-px bg-border md:block" aria-hidden />
      <BrandMark className="md:hidden" />
      <Breadcrumb />
      {tools}
    </header>
  );
}
