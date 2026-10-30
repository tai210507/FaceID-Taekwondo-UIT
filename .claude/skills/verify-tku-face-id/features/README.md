# tku-face-id verification map

This directory is the maintained source for verifying what users of tku-face-id can do. Read this index before driving the app, then use the matching feature file as the recipe. Launch, doctor, evidence, and cleanup are in `../SKILL.md`.

## Baseline preconditions

- Launch with `node .claude/skills/verify-tku-face-id/scripts/verify.ts launch --fresh > .verify/launch.out 2>&1 < /dev/null`, then require `READY` in `.verify/launch.out`.
- `doctor` passes every line. The web app is at `http://localhost:3101` against the local Convex backend at `http://127.0.0.1:3210`.
- The database starts empty after `--fresh`. Journeys create their own users with unique `verify-<ms>@example.test` emails, so they do not collide on a reused database.
- Never drive an instance this harness did not start. Never point a journey at the cloud deployment in `apps/web/.env`.

## Driving conventions

- Drive with Playwright through `verify.ts drive <journey>`. For a one-off exploration, use the same `launchBrowser` and selectors.
- Select by role plus accessible name, or by label. Use `exact: true` when one name is a substring of another, such as `Sign In` inside `Already have an account? Sign In`.
- Start every recipe from the baseline state unless its preconditions say otherwise.

## Proof and skip reporting

- Each step gets a screenshot. The run ends with a storage read that proves the side effect.
- Report a path that is not built yet as `not built`, naming the feature file. Do not report it as verified through a different path.
- Report an unmet precondition with the step that failed and the missing state.

## Feature entry contract

Each feature file starts with an H1 and one paragraph on the user-visible behavior, including `Status: built` or `Status: planned (migration phase N)`. Then come exactly four H2s, in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright`, `Gotchas`.

## Features

- [Staff authentication](./auth.md). Built. Sign up, sign in, sign out, and the protected dashboard. Journey `auth`.
- [Backend status](./api-status.md). Built. Home page API status. Covered by `doctor`.
- [Face ID registration and members](./face-registration.md). Planned (phase 2). A manager registers a member with five face samples, lists members, and deletes them.
- [Attendance session](./attendance-session.md). Planned (phase 3). The camera recognizes registered members and records today's attendance once each.
- [Google Sheet settings](./sheet-settings.md). Planned (phases 4 and 5). Attendance written to the club's Google Sheet. A manager previews and switches the sheet.
