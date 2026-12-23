---
name: verify-tku-face-id
description: Launch, health-check, drive, and tear down the tku-face-id attendance app (React + TanStack Router web UI on a local Convex backend, also wrapped by the Electron desktop shell) to prove a change works through the real UI. Use when you need runtime evidence for auth, Face ID registration, attendance, or Google Sheets behavior, not just passing types or tests.
---

# Verify tku-face-id

tku-face-id is a Taekwondo club attendance app. Staff sign in, register members' faces, then run a camera session that recognizes faces and marks attendance. The primary surface is the web UI in `apps/web`. The desktop app in `apps/desktop` loads the same built bundle inside Electron, so drive the web UI unless the change is desktop-only.

One helper does everything. Run it from the repo root with Node 23+ (it is TypeScript run by Node's type stripping):

```sh
node .agents/skills/verify-tku-face-id/scripts/verify.ts launch --fresh > .verify/launch.out 2>&1 < /dev/null; cat .verify/launch.out
node .agents/skills/verify-tku-face-id/scripts/verify.ts doctor
node .agents/skills/verify-tku-face-id/scripts/verify.ts drive auth
node .agents/skills/verify-tku-face-id/scripts/verify.ts compare <before-dir> <after-dir>
node .agents/skills/verify-tku-face-id/scripts/verify.ts cleanup
```

Always redirect `launch` to a file as shown. On Windows the long-lived children inherit whatever pipe captures launch's output, so a piped launch never returns even after it prints `READY`. `doctor`, `drive`, and `cleanup` start no long-lived processes and can be piped.

## Launch

`launch` does this, in order:

1. Refuses to start if this harness already has a live instance, or if ports 3210, 3211, or 3101 are taken by anything it did not start.
2. With `--fresh`, deletes the local Convex database at `packages/backend/.convex/local/default` for an empty start. Without it, the previous local data is reused.
3. Starts `convex dev` in `packages/backend` with `CONVEX_AGENT_MODE=anonymous`. This runs a local Convex backend (no Convex account, no cloud) at `http://127.0.0.1:3210`, site and HTTP actions at `:3211`, and pushes the functions and the `betterAuth` and `sheetWrites` (Workpool) components. It waits for `Convex functions ready` in `.verify/logs/convex.log`.
4. Restores `packages/backend/.env.local`, which agent mode rewrites on first configure.
5. Sets Convex env `SITE_URL=http://localhost:3101` and a random `BETTER_AUTH_SECRET` if none exists.
6. Starts the web dev server (`vp dev --port 3101 --strictPort` in `apps/web`) with `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL` overridden to the local backend, so it never touches the cloud URL in `apps/web/.env`.
7. Requests every module under `apps/web/src` until Vite stops re-optimizing dependencies, so a first-visit reload cannot wipe a form mid-journey.
8. Runs `doctor` and prints `READY web=http://localhost:3101 ...`.

Ready means `READY` printed and every doctor line passed. A fresh launch takes about 30 seconds after the first run. The very first run also downloads the Convex local backend binary.

Port 3101 is deliberately not the repo's usual 3001, so the user's own `bun run dev:web` can keep running. The Convex local ports 3210 and 3211 are fixed by the CLI, so only one local backend can run per machine. If the user's own `convex dev` holds them, launch refuses. Do not stop the user's process to make room. Report it.

## Doctor

`doctor` is read-only. Run it first whenever anything looks off. It checks that the recorded `convex dev` and web PIDs are alive, that the `healthCheck:get` query returns `OK` over the Convex HTTP API, that better-auth answers `GET :3211/api/auth/ok` with 200, that `SITE_URL` and `BETTER_AUTH_SECRET` are set on the deployment, and that a headless browser opening `http://localhost:3101/` is sent to the `Đăng nhập` page. That last check proves the bundle boots and reads its auth state from this local backend. Every line prints `PASS` or `FAIL`. Any `FAIL` exits 1. Read `.verify/logs/convex.log` and `.verify/logs/web.log` next.

## Drive

`drive <journey>` runs a scripted Playwright journey headlessly against `http://localhost:3101`. It uses installed Google Chrome and falls back to Playwright's bundled Chromium. Set `HEADED=1` to watch it. Journeys live in the `JOURNEYS` table in `scripts/verify.ts`. The feature map in `features/` lists every user path and which journey covers it.

| Journey         | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth`          | Seeds a manager and an attendance account, proves an HTTP sign-up gets 403 and creates no user row, checks the signed-out redirect to `/login`, a wrong password, manager sign-in and sign-out, and that the attendance role sees the members list read-only.                                                                                                                                                                                                                                                                                                                                              |
| `settings`      | Signs in a manager on `Cài đặt`. Moves the `Số khung hình liên tiếp` slider to 15 and requires it to survive a reload, writes out-of-range values to storage and requires them clamped, resets to defaults, runs a Sheet check without a service account and requires the error toast with `Xác nhận đổi` still disabled, switches the UI to English and back, and requires `sheetSettings` to stay empty.                                                                                                                                                                                                 |
| `face`          | With Chrome's fake camera showing fixture person A, a manager registers MSSV `VERIFY-A` (5 samples, overwriting a previous run), starts attendance, sees `VERIFY-A` recognized and marked, and still exactly one row for today 10 s later. Then fixture person B is shown and must stay `Không rõ` with no new attendance row. Checks the member row holds 5x128 embeddings.                                                                                                                                                                                                                               |
| `face-auto`     | Turns on `Điểm danh sau khi đăng ký Face ID` in `Cài đặt` and requires it to survive a reload. Registers `VERIFY-A` with fixture person A, requires `Đã điểm danh hôm nay cho <name>.` with no check-in question, and requires exactly one attendance row for today. Run it on a `--fresh` launch.                                                                                                                                                                                                                                                                                                         |
| `members-table` | Seeds 25 members through `convex import`, then drives the members table: given-name default order, paging across a reload, sorting, search, the row menu's inline edits and edit dialog, the today filter, the action bar's bulk check-in, and deleting a selected page, ending with a storage read of the 5 left. Needs no camera fixture.                                                                                                                                                                                                                                                                |
| `parity`        | Signs in a fresh manager with the clock frozen at 2026-11-12 12:00 +07:00 and saves one screenshot per screen, at 1280x800 and 390x800: login, attendance, members, settings, plus the command menu and the collapsed sidebar on desktop. Compare two runs with `verify.ts compare <dir> <dir>`, which prints the differing pixel count per screen and fails on any difference. Two runs of one commit match exactly.                                                                                                                                                                                      |
| `motion`        | Collapses, expands and interrupts the sidebar with the animation clock stepped every 5 ms: in the browser, Windows and Mac shells, and on the members and settings pages. Seeds 25 members when there are fewer than 10. Requires each visible part of the shell and the page to stay within 1 px of the straight line between its ends, in step with the sidebar's edge, and no part to appear or vanish in one step. Then clicks twice at one spot, which must collapse and reopen the sidebar. Writes every measurement to `motion.json`. The desktop shells are a stub bridge in Chrome, not Electron. |

Seed accounts the way the club does, through the CLI, because public sign-up is closed: from `packages/backend`, `CONVEX_AGENT_MODE=anonymous CONVEX_DEPLOYMENT=anonymous:anonymous-agent node node_modules/convex/bin/main.js run staff/admin:createAccount '{"username":"m","password":"M-pass-1234!","name":"M","role":"manager"}'`. The password must pass the login `PasswordSchema` in `features/auth/lib/validations.ts` (upper and lower case, a digit, a symbol), or the account cannot sign in. Journeys do this themselves with unique usernames.

The `face` and `face-auto` journeys need two fake-camera clips. `.verify/fixtures/person-a-poses.y4m` (override with `FACE_FIXTURE_A_POSES`) is a recording of one consenting person who looks at the camera, then turns their head left, right, up and down, holding each angle for about two seconds. The scan captures each angle on its own, and a photo cannot tilt up or down convincingly, so this clip must be a real recording. Convert a phone or webcam video with `ffmpeg -i turn.mp4 -vf "scale=640:480:force_original_aspect_ratio=increase,crop=640:480,fps=15" -pix_fmt yuv420p .verify/fixtures/person-a-poses.y4m`. `person-b.y4m` (override with `FACE_FIXTURE_B`) is a different person and can come from a photo: `uv run --no-project --with "opencv-python<5" python .agents/skills/verify-tku-face-id/scripts/make_fake_camera.py <photo> .verify/fixtures/person-b.y4m`. The faces must be at least about 30 px wide in a 640x480 frame for YuNet to score them above 0.9. Fixtures are biometric data and stay out of git.

To add a journey, write an `async (dir) => result` function next to `driveAuth`, `driveFace`, and `driveSettings`, register it in `JOURNEYS`, and add or update its feature file. Select elements by role and accessible name (`getByRole("button", { name: "Đăng nhập", exact: true })`, `getByLabel("Mật khẩu")`), never by CSS class or position. Sliders take no `fill`; focus them, press keys, and read `aria-valuenow`. Read tables with the `table()` helper, which returns `[]` for an empty table. For camera features use `cameraBrowser(fixture)`, which passes Chrome's fake-media flags. Recognition results are drawn on a canvas, so assert them through the screen-reader list `getByRole("list", { name: "Khuôn mặt đang thấy" })`, whose items are the same labels (`<MSSV> · <score|OK>` or `Không rõ`).

For ad hoc checks outside a journey:

- Query a public function: `curl -s -X POST http://127.0.0.1:3210/api/query -H 'content-type: application/json' -d '{"path":"healthCheck:get","args":{},"format":"json"}'`.
- Read tables: from `packages/backend`, run `CONVEX_AGENT_MODE=anonymous CONVEX_DEPLOYMENT=anonymous:anonymous-agent node node_modules/convex/bin/main.js data <table> --format jsonArray`. Add `--component betterAuth` for auth tables (`user`, `session`, `account`).
- The Convex dashboard for the local backend is not served in agent mode. Use `data` and the logs.

## Evidence

Each `drive` run writes `.verify/evidence/<ISO-timestamp>-<journey>/`. It holds one numbered full-page screenshot per step and `result.json`, which has `ok`, the steps with URL and screenshot path, and the database row that proves the side effect. On failure, `result.json` holds the error, and the screenshots taken so far stay. Process logs stay in `.verify/logs/`. `.verify/` is gitignored.

Proof standards:

- Drive the real user path through the UI. Do not call internal mutations, set state from the console, or add test-only endpoints to make a journey pass.
- Capture the action and the resulting state at every step, not only the final screen.
- Verify the side effect in storage alongside the UI. Examples are a `betterAuth` user row, a member's embeddings row, or an attendance row with its sheet write status. Stored errors are message keys (`{ key, values }`); the UI shows their Vietnamese text.
- Google Sheets is the only external system. Mock it only at `fetch`, as `packages/backend/convex/sheets/sync.test.ts` does, and say so in the report. A dry run that skips the write proves nothing about the write. Confirm what it skipped by reading the attendance row's status and the backend log.
- If a journey needs a precondition the seed lacks, the journey fails. Record the reason in that feature's `Gotchas`. Never weaken the journey to make it pass.

## Cleanup

```sh
node .agents/skills/verify-tku-face-id/scripts/verify.ts cleanup            # stop processes, keep local DB
node .agents/skills/verify-tku-face-id/scripts/verify.ts cleanup --wipe-db  # also delete the local Convex DB
```

Cleanup kills only the two PIDs recorded in `.verify/state.json`, each with its whole process tree (`taskkill /T /F` on Windows, process-group SIGTERM elsewhere). That tree includes `convex-local-backend.exe` and the Vite server. It never kills by process name. It removes `state.json` and `.verify/tmp`. It keeps `.verify/evidence/` and `.verify/logs/`. Run cleanup after every failed attempt too, so ports 3210, 3211, and 3101 are free for the next launch.

## Helpers

`scripts/make_fake_camera.py` turns a photo into a looping 640x480 Y4M clip for the fake camera (invocation above). `scripts/verify.ts` runs everything else. Its subcommands are `launch [--fresh]`, `doctor`, `drive <journey>`, `compare <dir> <dir>`, and `cleanup [--wipe-db]`. It needs `bun install` at the repo root first, which provides `playwright` as a root devDependency. If neither Chrome nor Playwright's Chromium is present, run `npx playwright install chromium`.

## Desktop surface

The Electron app loads the same web bundle. Unpackaged, `apps/desktop/src/main/index.ts` uses `http://localhost:3001` when a web dev server answers there. Otherwise it serves `apps/web/dist` itself on `http://localhost:47821`, the desktop origin that `packages/backend/convex/auth/betterAuth.ts` trusts. Dev listens on port 47822 and maps that origin to it inside Electron, so an installed app can stay open. A packaged build serves the copy in its `resources/mainview` folder. Do not load the bundle from `file://`. Its origin is `null`, so Better Auth refuses sign-in with `MISSING_OR_NULL_ORIGIN`.

To drive it:

1. Build the web bundle against the harness backend: from `apps/web`, run `VITE_CONVEX_URL=http://127.0.0.1:3210 VITE_CONVEX_SITE_URL=http://127.0.0.1:3211 ../../node_modules/.bin/vp build`. Leave `apps/web/.env` alone.
2. With the harness running, start the shell from `apps/desktop`: `bun scripts/build.ts dev --launch --remote-debugging-port=9222 > ../../.verify/logs/desktop.log 2>&1 < /dev/null &`. Ready when the log shows `Electron desktop shell started.`. An installed build takes the same `--remote-debugging-port=9222` flag.
3. Connect with `chromium.connectOverCDP("http://127.0.0.1:9222")` and take `browser.contexts()[0].pages()[0]`. Drive it with the same selectors. Call `browser.close()` to disconnect, which does not quit the app.
4. Stop it by killing the process tree you started (`taskkill /PID <pid> /T /F`). On Windows the app runs as `TaekwondoUITFaceID-Dev.exe`. Cleanup does not know about it.

The desktop window uses the machine's real webcam, not a fixture. Treat anything captured there as personal data. Do not save screenshots of a live camera into evidence.
