# Development

This guide sets up the app on your machine, then covers club deployment, testing, and releases.

## How the app fits together

Staff sign in, and a manager registers members' faces. A camera session recognizes members and marks them present in the club's Google Sheet. Face detection and recognition use OpenCV Zoo's YuNet and SFace models on onnxruntime-web, in the browser. Convex stores staff roles, face embeddings, and attendance, and it writes the Sheet. The same web app runs in a browser and in the Electron desktop shell.

```
tku-face-id/
├── apps/
│   ├── web/              # React + TanStack Router, on-device face pipeline in src/face
│   └── desktop/          # Electron shell that serves the web bundle on localhost:47821
├── packages/
│   ├── backend/          # Convex: staff roles, members, attendance, Google Sheets
│   ├── ui/               # Shared shadcn/ui components and styles
│   └── config/           # Shared TypeScript config
└── tools/legacy-export/  # One-off export of the legacy app's Face IDs
```

The project uses [Vite+](https://viteplus.dev/). Vite+ runs tasks, lint, and formatting across the workspace.

## Prerequisites

- [Bun](https://bun.sh/) 1.4.3 or later
- [Git](https://git-scm.com/)
- A [Convex](https://convex.dev/) account

Use `bunx`, not `npx`, for package CLIs in this repo. npm cannot read the bun `catalog:` versions in the root `package.json`, so `npx convex ...` fails with `npm error code EOVERRIDE` before Convex starts.

## Set up locally

The app needs three things configured: the Convex deployment that `bunx convex dev` pushes to, that deployment's environment variables, and the URLs that the web app connects to.

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/tai210507/FaceID-Taekwondo-UIT.git tku-face-id
   cd tku-face-id
   bun install
   ```

2. Link a Convex dev deployment. Skip this step if `packages/backend/.env.local` already has a `CONVEX_DEPLOYMENT=dev:...` line.

   ```bash
   bun run dev:setup
   ```

   The command writes `CONVEX_DEPLOYMENT`, `CONVEX_URL`, and `CONVEX_SITE_URL` to `packages/backend/.env.local`, which git ignores.

3. From `packages/backend`, set the deployment's environment variables. Better Auth needs both before anyone can sign in.

   ```bash
   bunx convex env set SITE_URL http://localhost:3001
   bunx convex env set BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
   ```

   `SITE_URL` is the web app's origin. Sign-in from any other origin gets HTTP 403. The one exception is the desktop app's `http://localhost:47821`, which `convex/auth/betterAuth.ts` also trusts.

   Changing `BETTER_AUTH_SECRET` later breaks sign-in. The stored JWKS key was encrypted with the old secret, so `/api/auth/convex/token` fails with "Failed to decrypt private key". Delete the key and Better Auth makes a new one on the next request:

   ```bash
   bunx convex data jwks --component betterAuth   # note the _id
   bunx convex run --component betterAuth adapter:deleteOne '{"input":{"model":"jwks","where":[{"field":"_id","operator":"eq","value":"<_id>"}]}}'
   ```

4. Create `apps/web/.env` with the two URLs from `packages/backend/.env.local`. Git ignores this file.

   ```bash
   VITE_CONVEX_URL=https://<deployment>.convex.cloud
   VITE_CONVEX_SITE_URL=https://<deployment>.convex.site
   ```

   `apps/web/.env.schema` validates both values. The app refuses to start with the `example.convex` placeholders.

5. Start the backend and the web app:

   ```bash
   bun run dev
   ```

   The command runs `convex dev`, which pushes functions on every save, next to the web dev server. Open [http://localhost:3001](http://localhost:3001). You see the **Login** page.

6. Create your first account from `packages/backend`. The web app has no sign-up page.

   ```bash
   bunx convex run staff/admin:createAccount '{"username":"you","password":"<at least 8 characters>","name":"Your Name","role":"manager"}'
   ```

Attendance works without Google Sheets. Until you [connect a Sheet](#connect-the-google-sheet), every mark shows **Not written** with "Google Sheet not set up".

To run the desktop shell, use `bun run dev:desktop`. It loads the web dev server on port 3001 with hot reload. It runs next to an installed stable or canary app, because dev keeps its profile in its own `faceid-dev` folder and serves its bundle on port 47822.

## Deploy for the club

Run these commands from `packages/backend`. Add `--prod` to target production.

### Manage staff accounts

Public sign-up is closed, so staff accounts come from the CLI. A role is either `manager` or `attendance`.

```bash
# Create the first manager, or any new staff account
bunx convex run staff/admin:createAccount '{"username":"quanly","password":"...","name":"Quản Lý","role":"manager"}'
# Change the role of an existing account, or lock it with "active": false
bunx convex run staff/admin:grant '{"username":"quanly","role":"attendance"}'
```

### Connect the Google Sheet

Google Sheets needs a service account that has editor access to the club Sheet:

```bash
bunx convex env set GOOGLE_SERVICE_ACCOUNT_JSON_B64 "$(base64 -w0 service-account.json)"
# Optional layout overrides, shown with their defaults
bunx convex env set SHEET_NAME_COLUMN A
bunx convex env set SHEET_ID_COLUMN B
bunx convex env set SHEET_PERSON_START_ROW 6
bunx convex env set SHEET_DATE_HEADER_ROW 5
bunx convex env set SHEET_DATE_START_COLUMN C
```

Then a manager picks the Sheet and the tab in **Cài đặt**.

### Import Face IDs from the legacy app

1. From the legacy `APP_WINDOWS` folder, run [tools/legacy-export/export_members.py](tools/legacy-export/export_members.py):

   ```bash
   py -3 path/to/tku-face-id/tools/legacy-export/export_members.py members.jsonl
   ```

2. From `packages/backend`, import the output:

   ```bash
   bunx convex import --table members --append members.jsonl
   ```

3. Delete `members.jsonl`. It contains every member's face embedding.

The legacy embeddings work as they are. The TypeScript pipeline matches OpenCV's output, with an embedding cosine of at least 0.99999 in `apps/web/src/lib/face/parity`.

## Test

- `bun run --filter web test` runs the face pipeline, matcher, and attendance tracker tests. The OpenCV parity test runs only when `.verify/parity/reference.json` exists. To create that file, run `apps/web/src/lib/face/parity/make_reference.py`.
- `bun run --filter @workspace/backend test` runs the Google Sheet rule tests and the Convex function tests (attendance marking, the Sheet lease, Sheet settings).
- The `.agents/skills/verify-tku-face-id` skill starts a local Convex backend and the web app. It drives sign-in, registration, and attendance in a real browser with a fake camera.

## Release a version

[Changesets](https://github.com/changesets/changesets) versions the desktop app, `faceid` in `apps/desktop`. No other package gets a version.

Use Conventional Commits for PR titles and commit subjects. For example, write `fix(desktop): restore channel switching`. The scope is optional. Add `!` before the colon for a breaking change. Allowed types are `feat`, `fix`, `perf`, `refactor`, `build`, `ci`, `docs`, `style`, `test`, `chore` and `revert`.

`bun install` sets up a `commit-msg` hook that checks each message with [commitlint](https://commitlint.js.org). The rules live in `commitlint.config.mjs`. CI does not check commit messages or the format of PR titles. A PR title still decides whether CI asks for a changeset, so check it by hand. Squash any temporary fixup commits before submitting.

For a user-facing change, run `bunx changeset`. Pick `faceid` and a bump, then write one [English and Vietnamese entry](.changeset/README.md) for the change. Run `bun run check:changesets` to check the format. CI runs the same check on PRs. Changesets determine the version bump, so a `feat` title alone won't raise the minor version.

A release is a GitHub draft plus its files staged in R2. It goes public only after every platform built and lint, format and typecheck passed. The `release.yml` workflow runs both channels.

- **Canary.** Checks at 03:00, 09:00, 15:00 and 21:00 UTC+7. Scheduled builds run only when app or build files differ from the last published canary. Docs, tests, release notes and stable version bumps alone do not trigger a build. Pending changesets set the version, so a minor changeset after `0.1.3` makes the next canary `0.2.0-canary.1`. Run `bun run release:canary` to bypass the scheduled change check.
- **Stable.** Run `bun run release:stable`. It promotes the latest canary's commit and its changelog entry. The workflow then commits the version bump and `apps/desktop/CHANGELOG.md` to `canary`. There is no version PR.

Canary notes include new bilingual Changesets since the previous published canary. Stable notes include all pending Changesets at the promoted commit. Both channels use a bilingual maintenance message when there are no entries.

A failed run leaves a draft. Rerun the same workflow to resume it, and platforms that already have an installer are skipped.

electron-builder reads the app version from `apps/desktop/package.json`, so the desktop build always matches the release. `apps/desktop/scripts/build.ts` holds the packaging config for every OS.

## Customize the UI

The web app gets its shadcn/ui primitives from `packages/ui`.

- Design tokens and global styles live in `packages/ui/src/styles/globals.css`.
- Shared primitives live in `packages/ui/src/components/*`.
- shadcn aliases and style config live in `packages/ui/components.json` and `apps/web/components.json`.

To add shared primitives, run this from the project root:

```bash
bunx --bun shadcn@latest add accordion dialog popover sheet table -c packages/ui
```

Import them from the package:

```tsx
import { Button } from "@workspace/ui/components/button";
```

To add blocks that only the web app uses, run the shadcn CLI from `apps/web` instead.

## Configure the environment

Each app owns its environment schema in `.env.schema`. Varlock generates `src/env.ts` during `bun install`. After you change a schema, run `bun run env:generate`. Commit schemas, and keep secrets in ignored env files or on the deployment platform.

In application code, import the generated `ENV` accessor. Shared packages get configuration or initialized clients from the app. See [Varlock's monorepo guide](https://varlock.dev/guides/monorepos/).

`bunfig.toml` turns off Bun's automatic env loading. The framework integration or the server bootstrap loads Varlock instead. Node deployments must ship Varlock and its dependencies next to the app schema.

Run standalone Node or Bun tools that use Varlock from the owning app's directory, so they load that app's schema and env files. `env:generate` writes TypeScript files only. It does not load environment values for the next command.

## Format and lint

- `bun run check` lints, then formats. Every lint rule lives in the root `vite.config.ts`: the readability rules, and the `apps/web` import boundaries.
- `bun install` sets up the Vite+ Git hooks in each clone and worktree. Run `bun run prepare` to set them up again. See [Vite+ commit hooks](https://viteplus.dev/guide/commit-hooks).

## Scripts

| Script                         | What it does                                      |
| ------------------------------ | ------------------------------------------------- |
| `bun run dev`                  | Start the Convex backend and the web app          |
| `bun run dev:web`              | Start only the web app                            |
| `bun run dev:server`           | Start only the Convex backend                     |
| `bun run dev:setup`            | Link and configure a Convex deployment            |
| `bun run dev:desktop`          | Start the Electron desktop app with hot reload    |
| `bun run build`                | Build every app                                   |
| `bun run build:desktop`        | Build the stable desktop app                      |
| `bun run build:desktop:canary` | Build the canary desktop app                      |
| `bun run check-types`          | Check TypeScript types in every package           |
| `bun run check`                | Lint, then format                                 |
| `bun run lint`                 | Run Vite+ lint                                    |
| `bun run format`               | Run Vite+ formatting                              |
| `bun run staged`               | Run Vite+ checks on staged files                  |
| `bun run prepare`              | Install the Vite+ Git hooks with `vp config`      |
| `bun run env:generate`         | Regenerate `src/env.ts` from the web app's schema |
