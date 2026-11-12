import { defineConfig } from "vite-plus";

/** The features each apps/web feature may import. A new edge here is a design decision. */
const FEATURE_DEPS: Record<string, string[]> = {
  attendance: [],
  auth: [],
  device: [],
  members: [],
  sheets: [],
  staff: ["updates"],
  updates: [],
};

const WEB = "apps/web/src";
const CONVEX = {
  group: ["convex/react", "convex/server", "@workspace/backend/convex/_generated/*"],
  message: "Reach Convex through a hook in apps/web/src/services/<domain>/hooks.ts.",
};
const AUTH_CLIENT = {
  group: ["@/services/auth/client"],
  message: "Call auth through apps/web/src/services/auth/hooks.ts.",
};
const scope = (path: string) => [path, `${path}/**`];
const restrict = (files: string[], patterns: { group: string[]; message: string }[]) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});

/** apps/web layer boundaries. Later overrides replace earlier ones for the same files, so each carries every pattern it needs. */
function webBoundaries() {
  const features = Object.keys(FEATURE_DEPS);
  return [
    restrict([`${WEB}/**`], [CONVEX, AUTH_CLIENT]),
    { files: [`${WEB}/services/**`, `${WEB}/main.tsx`], rules: { "no-restricted-imports": "off" } },
    restrict(
      [`${WEB}/services/**`],
      [
        {
          group: [...scope("@/features"), ...scope("@/components")],
          message:
            "services/ sits below features/ and components/. Move what it needs into services/ or lib/.",
        },
      ]
    ),
    restrict(
      [`${WEB}/lib/**`],
      [
        CONVEX,
        AUTH_CLIENT,
        {
          group: [...scope("@/features"), ...scope("@/components"), ...scope("@/services")],
          message:
            "lib/ holds pure helpers below every other layer. Move the code that needs this up a level.",
        },
      ]
    ),
    restrict(
      [`${WEB}/components/**`],
      [
        CONVEX,
        AUTH_CLIENT,
        {
          group: scope("@/features"),
          message:
            "components/ sits below features/. Take the feature's piece as children, and let the route compose it.",
        },
      ]
    ),
    restrict(
      [`${WEB}/routes/**`],
      [
        CONVEX,
        AUTH_CLIENT,
        {
          group: scope("@/services"),
          message:
            "Routes compose features and components. Move the data access into a feature component.",
        },
      ]
    ),
    ...features.map((feature) => {
      const allowed = new Set([feature, ...FEATURE_DEPS[feature]]);
      const blocked = features.filter((f) => !allowed.has(f));
      return restrict(
        [`${WEB}/features/${feature}/**`],
        [
          CONVEX,
          AUTH_CLIENT,
          {
            group: blocked.flatMap((f) => scope(`@/features/${f}`)),
            message: `features/${feature} imports only ${[...allowed].join(", ")}. Compose features in a route, move shared code up to components/ or lib/, or add the edge to FEATURE_DEPS in vite.config.ts.`,
          },
        ]
      );
    }),
  ];
}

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
    overrides: webBoundaries(),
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
