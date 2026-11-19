# tku-face-id verification map

This directory is the maintained source for verifying what users of tku-face-id can do. Read this index before driving the app, then use the matching feature file as the recipe. Launch, doctor, evidence, and cleanup are in `../SKILL.md`.

## Baseline preconditions

- Launch with `node .agents/skills/verify-tku-face-id/scripts/verify.ts launch --fresh > .verify/launch.out 2>&1 < /dev/null`, then require `READY` in `.verify/launch.out`.
- `doctor` passes every line. The web app is at `http://localhost:3101` against the local Convex backend at `http://127.0.0.1:3210`.
- The database starts empty after `--fresh`. Journeys create their own staff accounts with unique `verify_m<ms>` / `verify_a<ms>` usernames, so they do not collide on a reused database.
- The UI is in Vietnamese unless `localStorage["tku-face-id:locale"]` says `en`. Fresh Playwright profiles get Vietnamese, which every selector assumes.
- Never drive an instance this harness did not start. Never point a journey at the cloud deployment in `apps/web/.env`.

## Driving conventions

- Drive with Playwright through `verify.ts drive <journey>`. Seed staff accounts with `staff/admin:createAccount`, because the UI has no sign-up. For a one-off exploration, use the same `launchBrowser` and selectors.
- Select by role plus accessible name, or by label. Use `exact: true` when one name is a substring of another, such as cell `VERIFY-A` next to the retry button labeled `Ghi lại VERIFY-A`.
- Start every recipe from the baseline state unless its preconditions say otherwise.

## Proof and skip reporting

- Each step gets a screenshot. The run ends with a storage read that proves the side effect.
- Report a path that is not built yet as `not built`, naming the feature file. Do not report it as verified through a different path.
- Report an unmet precondition with the step that failed and the missing state.

## Feature entry contract

Each feature file starts with an H1 and one paragraph on the user-visible behavior, including `Status: built` or `Status: planned (migration phase N)`. Then come exactly four H2s, in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright`, `Gotchas`.

## Features

- [Staff authentication](./auth.md). Built. Sign-in, sign-out, closed sign-up, roles. Journey `auth`.
- [Face ID registration and members](./face-registration.md). Built. Register with five samples, list, search, sort, page, edit, check in, delete. Journeys `face` (first half) and `members-table`.
- [Attendance session](./attendance-session.md). Built. Live recognition, once-per-day marks, Sheet status. Journey `face` (second half).
- [Google Sheet settings](./sheet-settings.md). Built. Workpool writes, retries, connection test, switch. Journey `settings` (negative path only); the live Google write is unverified without a service account and test spreadsheet.
- [Device settings](./device-settings.md). Built. Camera choice and recognition sliders per device. Journey `settings`.
- [App shell and preferences](./shell.md). Built. Navigation, Ctrl+K command menu, language, theme, sidebar collapse. Journey `settings` (language only).
