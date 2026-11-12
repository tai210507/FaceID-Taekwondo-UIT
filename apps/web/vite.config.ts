import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { defineConfig } from "vite-plus";

const commit = () => {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

export default defineConfig(({ command }) => ({
  define: {
    // The sidebar shows which build is running: the commit in a built app, "Local" on the dev server.
    __BUILD__: JSON.stringify(command === "build" ? commit() : "Local"),
  },
  server: {
    port: 3001,
  },
  resolve: {
    tsconfigPaths: true,
    // The "/wasm" entry has no Node build, so tests run the engine on the Node one.
    alias: process.env.VITEST
      ? [{ find: "onnxruntime-web/wasm", replacement: "onnxruntime-web" }]
      : [],
  },
  optimizeDeps: {
    exclude: ["onnxruntime-web"],
  },
  plugins: [
    // Unit tests never talk to Convex, so they must not require its env.
    ...(process.env.VITEST ? [] : [varlockVitePlugin({ ssrInjectMode: "auto-load" })]),
    tailwindcss(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
  ],
}));
