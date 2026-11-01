import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    environment: "edge-runtime",
    // convex-test and the component test helpers use import.meta.glob, so Vite must transform them.
    server: { deps: { inline: ["convex-test", /@convex-dev/] } },
  },
});
