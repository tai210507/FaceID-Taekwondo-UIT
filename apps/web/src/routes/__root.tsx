import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { Toaster } from "@tku-face-id/ui/components/sonner";

import { TitleBar } from "@/components/title-bar";
import { ThemeProvider } from "@/context/theme-provider";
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
          <div className="flex h-svh flex-col">
            <TitleBar />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Outlet />
            </div>
          </div>
          <Toaster richColors position="bottom-right" mobileOffset={{ bottom: 72 }} />
        </ThemeProvider>
      </LocaleProvider>
    </>
  );
}
