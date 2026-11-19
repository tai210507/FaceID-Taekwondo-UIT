---
name: tku-structure
description: Where code lives in apps/web and which layer may import which. Use before adding a file or folder, moving code, or starting a feature in apps/web/src.
---

# tku-face-id web structure

Place every new file in `apps/web/src` by the table below. A file sits at the lowest level that all of its callers can reach. Code one feature uses stays in that feature. Code a second feature needs moves up a level. You are done when each file you added or moved matches a row, and `bun run lint` and the web tests pass.

## Layers

| Path                                   | Holds                                                                                                                                                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routes/`                              | TanStack Router files. Each keeps its `createFileRoute` call and composes features and components. No data access, no feature logic                                                                                  |
| `features/<domain>/components/`        | components that one domain uses                                                                                                                                                                                      |
| `features/<domain>/lib/`               | that domain's hooks and pure helpers, with tests in `lib/__tests__/`                                                                                                                                                 |
| `features/<domain>/lib/validations.ts` | the zod schemas for that domain's forms: a schema per field (`PasswordSchema`) composed into one per form (`LoginSchema`). Messages are message keys. A rule the server also enforces imports the backend's constant |
| `components/`                          | components that two or more features use, such as `panel.tsx`, `camera-view.tsx` and `command-menu.tsx`                                                                                                              |
| `components/app-shell/`                | the shell: `AppSidebar` and its parts, `TopBar`, `TitleBar`, `BottomNav`                                                                                                                                             |
| `services/<domain>/hooks.ts`           | one named hook per Convex function, such as `useEnrolledMembers` and `useRetrySheet`, plus that domain's types                                                                                                       |
| `services/auth/client.ts`, `hooks.ts`  | the Better Auth client, and `signInWithUsername`, `signOut` and `useConvexAuth` over it                                                                                                                              |
| `services/updates/hooks.ts`            | the desktop host bridge: `useUpdates`, `sendUpdateAction`, `switchChannel`                                                                                                                                           |
| `lib/`                                 | pure helpers and cross-feature hooks: `i18n.tsx`, `errors.tsx`, `club-date.ts`, `device-settings.ts`, `desktop.ts`, `face/`                                                                                          |
| `@workspace/ui/components/*`           | shadcn primitives from `packages/ui`. Build controls from them, and add a missing one to `packages/ui` first                                                                                                         |

A feature folder is a domain, not a screen. The domains are `attendance`, `auth`, `device`, `members`, `sheets`, `staff` and `updates`. Before you add a folder under `features/`, name the domain whose data the code shows. If that domain has a folder, the code goes inside it. A new domain also gets its row in `FEATURE_DEPS` in the root `vite.config.ts`, and its Convex calls get `services/<domain>/hooks.ts`.

## Import rules

`vite.config.ts` builds these as lint overrides from `FEATURE_DEPS`, and each error names its fix.

- Only `services/` and `main.tsx` import `convex/react`, `convex/server`, the generated `api`, or `services/auth/client`.
- `services/` imports no features and no components. `lib/` imports no features, components or services.
- `components/` imports no features. When the shell needs a feature's piece, it takes it as `children` and the route composes it, as `_app/route.tsx` does with `StaffMenu` and `TodayPanel`.
- `routes/` imports no services. A route that needs data renders a feature component that fetches it.
- A feature imports only itself and the features listed for it in `FEATURE_DEPS`. Today the one edge is `staff` to `updates`, for the About dialog. Adding an edge is a design decision; prefer composing both features in a route.

## Prove a move

`.agents/skills/verify-tku-face-id` has a `parity` journey and a `compare` command. Run `parity` before and after a structural change and `compare` the two folders. A behavior-preserving change differs by 0 pixels.
