---
name: verify-tku-face-id
description: Launch, health-check, drive, and tear down the tku-face-id attendance app (React + TanStack Router web UI on a local Convex backend, also wrapped by the Electrobun desktop shell) to prove a change works through the real UI. Use when you need runtime evidence for auth, Face ID registration, attendance, or Google Sheets behavior, not just passing types or tests.
---

# Verify tku-face-id

tku-face-id is a Taekwondo club attendance app. Staff sign in, register members' faces, then run a camera session that recognizes faces and marks attendance. The primary surface is the web UI in `apps/web`. The desktop app in `apps/desktop` loads the same built bundle inside Electrobun (CEF), so drive the web UI unless the change is desktop-only.

One helper does everything. Run it from the repo root with Node 23+ (it is TypeScript run by Node's type stripping):

```sh
node .claude/skills/verify-tku-face-id/scripts/verify.ts launch --fresh > .verify/launch.out 2>&1 < /dev/null; cat .verify/launch.out
node .claude/skills/verify-tku-face-id/scripts/verify.ts doctor
node .claude/skills/verify-tku-face-id/scripts/verify.ts drive auth
node .claude/skills/verify-tku-face-id/scripts/verify.ts cleanup
```

Always redirect `launch` to a file as shown. On Windows the long-lived children inherit whatever pipe captures launch's output, so a piped launch never returns even after it prints `READY`. `doctor`, `drive`, and `cleanup` start no long-lived processes and can be piped.

## Launch

`launch` does this, in order:

1. Refuses to start if this harness already has a live instance, or if ports 3210, 3211, or 3101 are taken by anything it did not start.
2. With `--fresh`, deletes the local Convex database at `packages/backend/.convex/local/default` for an empty start. Without it, the previous local data is reused.
3. Starts `convex dev` in `packages/backend` with `CONVEX_AGENT_MODE=anonymous`. This runs a local Convex backend (no Convex account, no cloud) at `http://127.0.0.1:3210`, site and HTTP actions at `:3211`, and pushes the functions and the `betterAuth` component. It waits for `Convex functions ready` in `.verify/logs/convex.log`.
4. Restores `packages/backend/.env.local`, which agent mode rewrites on first configure.
5. Sets Convex env `SITE_URL=http://localhost:3101` and a random `BETTER_AUTH_SECRET` if none exists.
6. Starts the web dev server (`vp dev --port 3101 --strictPort` in `apps/web`) with `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL` overridden to the local backend, so it never touches the cloud URL in `apps/web/.env`.
7. Runs `doctor` and prints `READY web=http://localhost:3101 ...`.

Ready means `READY` printed and every doctor line passed. A fresh launch takes about 30 seconds after the first run. The very first run also downloads the Convex local backend binary.

Port 3101 is deliberately not the repo's usual 3001, so the user's own `bun run dev:web` can keep running. The Convex local ports 3210 and 3211 are fixed by the CLI, so only one local backend can run per machine. If the user's own `convex dev` holds them, launch refuses. Do not stop the user's process to make room. Report it.

## Doctor

`doctor` is read-only. Run it first whenever anything looks off. It checks that the recorded `convex dev` and web PIDs are alive, that the `healthCheck:get` query returns `OK` over the Convex HTTP API, that better-auth answers `GET :3211/api/auth/ok` with 200, that `SITE_URL` and `BETTER_AUTH_SECRET` are set on the deployment, and that a headless browser on `http://localhost:3101` shows `Connected` under API Status. That last check proves the web app talks to this local backend. Every line prints `PASS` or `FAIL`. Any `FAIL` exits 1. Read `.verify/logs/convex.log` and `.verify/logs/web.log` next.

## Drive

`drive <journey>` runs a scripted Playwright journey headlessly against `http://localhost:3101`. It uses installed Google Chrome and falls back to Playwright's bundled Chromium. Set `HEADED=1` to watch it. Journeys live in the `JOURNEYS` table in `scripts/verify.ts`. The feature map in `features/` lists every user path and which journey covers it.

| Journey | Covers |
| --- | --- |
| `auth` | Sign up a unique `verify-<ms>@example.test` user from `/dashboard`, see the private dashboard, open the user menu, sign out, sign back in, then confirm the user row exists in the `betterAuth` component's `user` table. |

To add a journey, write an `async (dir) => result` function next to `driveAuth`, register it in `JOURNEYS`, and add or update its feature file. Select elements by role and accessible name (`getByRole("button", { name: "Sign In", exact: true })`, `getByLabel("Email")`), never by CSS class or position. For camera features, pass Chrome fake-media flags through `launchBrowser(chromium, [...args])`. See `features/attendance-session.md`.

For ad hoc checks outside a journey:

- Query a public function: `curl -s -X POST http://127.0.0.1:3210/api/query -H 'content-type: application/json' -d '{"path":"healthCheck:get","args":{},"format":"json"}'`.
- Read tables: from `packages/backend`, run `CONVEX_AGENT_MODE=anonymous CONVEX_DEPLOYMENT=anonymous:anonymous-agent node node_modules/convex/bin/main.js data <table> --format jsonArray`. Add `--component betterAuth` for auth tables (`user`, `session`, `account`).
- The Convex dashboard for the local backend is not served in agent mode. Use `data` and the logs.

## Evidence

Each `drive` run writes `.verify/evidence/<ISO-timestamp>-<journey>/`. It holds one numbered full-page screenshot per step and `result.json`, which has `ok`, the steps with URL and screenshot path, and the database row that proves the side effect. On failure, `result.json` holds the error, and the screenshots taken so far stay. Process logs stay in `.verify/logs/`. `.verify/` is gitignored.

Proof standards:

- Drive the real user path through the UI. Do not call internal mutations, set state from the console, or add test-only endpoints to make a journey pass.
- Capture the action and the resulting state at every step, not only the final screen.
- Verify the side effect in storage alongside the UI. Examples are a `betterAuth` user row, a member's embeddings row, or an attendance row with its sheet write status.
- Google Sheets is the only external system. Mock it only behind the Convex action that wraps the Sheets API, and say so in the report. A dry run that skips the write proves nothing about the write. Confirm what it skipped by reading the attendance row's status and the backend log.
- If a journey needs a precondition the seed lacks, the journey fails. Record the reason in that feature's `Gotchas`. Never weaken the journey to make it pass.

## Cleanup

```sh
node .claude/skills/verify-tku-face-id/scripts/verify.ts cleanup            # stop processes, keep local DB
node .claude/skills/verify-tku-face-id/scripts/verify.ts cleanup --wipe-db  # also delete the local Convex DB
```

Cleanup kills only the two PIDs recorded in `.verify/state.json`, each with its whole process tree (`taskkill /T /F` on Windows, process-group SIGTERM elsewhere). That tree includes `convex-local-backend.exe` and the Vite server. It never kills by process name. It removes `state.json` and `.verify/tmp`. It keeps `.verify/evidence/` and `.verify/logs/`. Run cleanup after every failed attempt too, so ports 3210, 3211, and 3101 are free for the next launch.

## Helpers

`scripts/verify.ts` is the only helper. Its subcommands are `launch [--fresh]`, `doctor`, `drive <journey>`, and `cleanup [--wipe-db]`. It needs `bun install` at the repo root first, which provides `playwright` as a root devDependency. If neither Chrome nor Playwright's Chromium is present, run `npx playwright install chromium`.

## Desktop surface

The Electrobun app is not scripted yet. `bun run dev:desktop` builds the web app and opens a CEF window that loads `http://localhost:3001` when a dev server is up, or `views://mainview/index.html` otherwise. The harness's web server listens on 3101, so the desktop shell falls back to the built bundle, which points at whatever `apps/web/.env` names. Verify camera permission and desktop-only behavior by hand, and say so in the report, until a CDP recipe for Electrobun's CEF exists.
