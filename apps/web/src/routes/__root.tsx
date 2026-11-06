import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { Toaster } from "@workspace/ui/components/sonner";
import { TooltipProvider } from "@workspace/ui/components/tooltip";

import { SidebarProvider } from "@/components/shell/sidebar-layout";
import { TitleBar } from "@/components/title-bar";
import { ThemeProvider } from "next-themes";
import { useTranslations } from "use-intl";

import { LocaleProvider } from "@/lib/i18n";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  head: () => ({
    links: [{ rel: "icon", href: "/logo.png" }],
  }),
});

/** React hoists these into <head>, so the tab title follows the chosen language. */
function DocumentHead() {
  const t = useTranslations("general");
  return (
    <>
      <title>{t("title")}</title>
      <meta name="description" content={t("description")} />
    </>
  );
}

function RootComponent() {
  return (
    <>
      <HeadContent />
      <LocaleProvider>
        <DocumentHead />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          <TooltipProvider>
            <SidebarProvider>
              <div className="flex h-svh flex-col">
                <TitleBar />
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <Outlet />
                </div>
              </div>
            </SidebarProvider>
          </TooltipProvider>
          <Toaster richColors position="bottom-right" mobileOffset={{ bottom: 72 }} />
        </ThemeProvider>
      </LocaleProvider>
    </>
  );
}
