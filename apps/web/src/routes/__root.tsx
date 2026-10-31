import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { Toaster } from "@tku-face-id/ui/components/sonner";

import { ThemeProvider } from "@/components/theme-provider";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  head: () => ({
    meta: [
      { title: "Taekwondo UIT · Điểm danh Face ID" },
      { name: "description", content: "Điểm danh buổi tập bằng Face ID" },
    ],
    links: [{ rel: "icon", href: "/logo.png" }],
  }),
});

function RootComponent() {
  return (
    <>
      <HeadContent />
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        disableTransitionOnChange
        storageKey="vite-ui-theme"
      >
        <Outlet />
        <Toaster richColors position="bottom-right" mobileOffset={{ bottom: 72 }} />
      </ThemeProvider>
    </>
  );
}
