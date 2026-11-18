---
name: tku-backend
description: Where code lives in packages/backend/convex and how a Convex function is shaped. Use before adding or moving a Convex function, table, domain rule or env var.
---

# tku-face-id backend structure

In Convex a file's path is its public name. `attendance/mutations.ts` exporting `mark` is `api.attendance.mutations.mark` to the web app and `attendance/mutations:mark` to the CLI. Moving or renaming a file renames every function in it, so place a function by the table below the first time.

You are done when each file you added matches a row, every public function checks access, and `bun run check-types`, `bun run lint` and the backend tests (`vp test run` in `packages/backend`) pass.

## Modules

One folder per domain: `staff`, `members`, `attendance`, `sheets`. A folder never holds layer folders like `services/` or `repositories/`. `ctx.db` is already the data seam.

| File                         | Holds                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `<module>/tables.ts`         | that module's `defineTable` calls, exported as `<module>Tables` and spread into the root `schema.ts` |
| `<module>/queries.ts`        | `query` and `internalQuery` functions                                                                |
| `<module>/mutations.ts`      | `mutation` and `internalMutation` functions, plus plain helpers other modules call inside a mutation |
| `<module>/actions.ts`        | `action` functions: anything that calls the network                                                  |
| `<module>/domain/*.ts`       | pure rules: parsing, validation, grid math. Tested in a `*.test.ts` beside them                      |
| `sheets/google/`             | the only code that talks to Google                                                                   |
| `sheets/sync.ts`, `lease.ts` | Sheet sync owns every change to a mark's Sheet status. The lease is the one-writer lock on the Sheet |
| `staff/access.ts`            | `requireStaff`, the one access check                                                                 |
| `staff/admin.ts`             | internal functions run from the CLI only, such as `createAccount`                                    |
| `shared/`                    | pure helpers more than one module uses: `errors.ts`, `clubDate.ts`                                   |
| `<module>.ts` at the root    | frozen re-exports of the old paths that released desktop builds call. Add nothing new here           |

The terms (mark, club day, Sheet sync, lease) are defined in the root `GLOSSARY.md`. Use them for names.

## Rules

- **Access first.** Every public `query`, `mutation` and `action` starts with `await requireStaff(ctx)`, or `requireStaff(ctx, "manager")` for manager work. Internal functions skip it; they are unreachable from the client.
- **Domain stays pure.** `domain/` and `shared/` import only `convex/values` and other pure folders, and never call `fetch`. `test/layers.test.ts` fails on a violation.
- **Errors carry a translation key.** Throw `userError("errors.<area>.<what>")` where a function rejects the caller. Domain and Google code throws `RuleError` (a person must fix the input or the Sheet) or `RetryableError` (try again later), and the public action wraps its body in `userFacing(...)`. Every new key gets English and Vietnamese text in `apps/web/src/messages/*/general.json`.
- **Env is declared.** A new variable goes in `convex.config.ts` under `env`, and code reads it as `env.NAME` from `_generated/server`, never `process.env`.
- **Writes are idempotent.** A mutation the camera or a retry can repeat returns the existing row instead of writing twice, as `attendance/mutations.ts:mark` does.
- **Callers.** The web app reaches a function only through `apps/web/src/services/<domain>/hooks.ts`. A new public function gets its hook there in the same change.

## Renaming a public path

A released desktop build keeps calling the path it shipped with. Before you move or rename a public function, add its old path as a re-export in the root `<module>.ts`, as `646a3fa` did, and say so in a `.changeset/*.md` entry.
