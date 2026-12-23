import { useLocation } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { useSidebar } from "@workspace/ui/components/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { openCommandMenu } from "@/components/command-menu";
import { IS_DESKTOP } from "@/lib/desktop";
import { T } from "@/lib/i18n";
import { NAV } from "@/lib/nav";
import BrandMark from "@/components/brand";

/** A header's bottom border, drawn past both ends so sliding the header never uncovers a gap in it. */
export const HEADER_LINE =
  "relative border-b border-transparent after:absolute after:-inset-x-[100vw] after:-bottom-px after:h-px after:bg-border";

export function TopBarToggle({ className }: { className?: string } = {}) {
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
            className={cn("hidden text-muted-foreground md:inline-flex", className)}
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
export function TopBarBreadcrumb({ club = true }: { club?: boolean }) {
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

/** The page's top row. `children` is the account menu, shown here below md where the sidebar is hidden. */
export function TopBar({ children }: { children: ReactNode }) {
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
      <div className="w-9 shrink-0 md:hidden">{children}</div>
    </>
  );

  // The sidebar holds search and the user menu from md up. Below that, a narrow desktop window keeps them here.
  if (IS_DESKTOP) {
    return (
      <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-4 md:hidden">
        {tools}
      </header>
    );
  }

  return (
    <header
      data-glide
      className={cn(
        HEADER_LINE,
        "flex h-14 shrink-0 items-center gap-3 px-4 md:pr-6 md:pl-3 lg:pr-8"
      )}
    >
      <TopBarToggle />
      <span className="hidden h-4 w-px bg-border md:block" aria-hidden />
      <BrandMark className="md:hidden" />
      <TopBarBreadcrumb />
      {tools}
    </header>
  );
}
