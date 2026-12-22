import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { ConvexReactClient } from "convex/react";
import { ConvexQueryCacheProvider } from "convex-helpers/react/cache";
import ReactDOM from "react-dom/client";

import { authClient } from "@/services/auth/client";
import { routeExternalLinksToSystemBrowser } from "@/lib/external-links";

import { Loader } from "@/components/loader";
import { ENV } from "./env";
import { routeTree } from "./routeTree.gen";

routeExternalLinksToSystemBrowser();

const convex = new ConvexReactClient(ENV.VITE_CONVEX_URL);

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
  scrollToTopSelectors: ["#main"],
  defaultPendingComponent: () => <Loader />,
  context: { hasStoredSession: () => authClient.getCookie() !== "" },
  Wrap: function WrapComponent({ children }: { children: React.ReactNode }) {
    return (
      <ConvexBetterAuthProvider client={convex} authClient={authClient}>
        <ConvexQueryCacheProvider>{children}</ConvexQueryCacheProvider>
      </ConvexBetterAuthProvider>
    );
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(<RouterProvider router={router} />);
}
