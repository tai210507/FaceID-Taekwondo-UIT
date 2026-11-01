import { useLocation } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { useTranslations } from "use-intl";

import { openCommandMenu } from "@/components/command-menu";
import { LanguageSwitcher, ThemeToggle } from "@/components/preferences";
import { useSidebar } from "@/components/shell/sidebar-layout";
import { UserMenu } from "@/components/shell/user-menu";
import { T } from "@/lib/i18n";
import { NAV } from "@/lib/nav";

export function TopBar() {
  const { collapsed, toggle } = useSidebar();
  const { pathname } = useLocation();
  const page = NAV.find((item) => item.to === pathname) ?? NAV[0];
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const t = useTranslations("general");
  const toggleLabel = t(collapsed ? "shell.expand_sidebar" : "shell.collapse_sidebar");
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 md:pr-6 md:pl-3 lg:pr-8">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden text-muted-foreground md:inline-flex"
              aria-label={toggleLabel}
              onClick={toggle}
            />
          }
        >
          <ToggleIcon strokeWidth={1.75} />
        </TooltipTrigger>
        <TooltipContent side="bottom">{toggleLabel}</TooltipContent>
      </Tooltip>

      <span className="hidden h-4 w-px bg-border md:block" aria-hidden />

      <img src="/logo.png" alt="TKU Logo" className="size-7 rounded-full bg-white md:hidden" />
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden truncate text-muted-foreground sm:inline">Taekwondo UIT</span>
        <span className="hidden text-muted-foreground sm:inline" aria-hidden>
          /
        </span>
        <page.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="truncate font-medium">
          <T k={page.label} />
        </span>
      </p>

      <Button
        variant="ghost"
        size="icon"
        className="ml-auto md:hidden"
        aria-label={t("search")}
        onClick={openCommandMenu}
      >
        <Search />
      </Button>
      <LanguageSwitcher />
      <ThemeToggle />
      <div className="md:hidden">
        <UserMenu compact />
      </div>
    </header>
  );
}
