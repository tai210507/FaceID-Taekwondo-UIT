import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    ignorePatterns: [
      "node_modules/**",
      "**/node_modules/**",
      "apps/web/dist/**",
      "apps/web/.tanstack/**",
      "apps/web/src/routeTree.gen.ts",
      "packages/backend/convex/_generated/**",
    ],
    options: {
      typeAware: false,
      typeCheck: false,
    },
    // apps/web layer boundaries. Each message names the fix.
    overrides: [
      {
        files: ["apps/web/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["convex/react", "convex/server", "@workspace/backend/convex/_generated/*"],
                  message: "Reach Convex through a hook in apps/web/src/services/<domain>/hooks.ts.",
                },
                {
                  group: ["@/services/auth/client"],
                  message: "Call auth through apps/web/src/services/auth/hooks.ts.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/web/src/services/**", "apps/web/src/main.tsx"],
        rules: { "no-restricted-imports": "off" },
      },
    ],
  },
  fmt: {
    ignorePatterns: [
      "node_modules/**",
      "**/node_modules/**",
      "apps/web/dist/**",
      "apps/web/.tanstack/**",
      "apps/web/src/routeTree.gen.ts",
      "packages/backend/convex/_generated/**",
    ],
    singleQuote: false,
    semi: true,
    sortPackageJson: true,
    tabWidth: 2,
    trailingComma: "es5",
  },
  staged: {
    "*.{js,ts,jsx,tsx,vue,svelte,json,jsonc,css,md}": "vp check --fix",
  },
});
