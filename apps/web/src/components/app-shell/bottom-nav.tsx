import { Link } from "@tanstack/react-router";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";
import { NAV } from "@/lib/nav";

/** The phone layout's page switcher, in place of the sidebar. */
export function BottomNav() {
  return (
    <nav
      aria-label={useTranslations("general")("shell.main_nav")}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: true, includeSearch: false }}
          className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground data-[status=active]:text-foreground"
        >
          <Icon className="size-5" strokeWidth={1.75} />
          <T k={label} />
        </Link>
      ))}
    </nav>
  );
}
