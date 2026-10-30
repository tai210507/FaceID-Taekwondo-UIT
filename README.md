# tku-face-id

Face ID attendance for CLB Taekwondo UIT. Staff sign in, a manager registers members' faces, and a camera session recognizes members and marks them present in the club's Google Sheet. Face detection and recognition (OpenCV Zoo's YuNet and SFace models on onnxruntime-web) run on the device. Convex stores staff roles, face embeddings, and attendance, and writes the Sheet. The same web app runs in a browser and in the Electrobun desktop shell.

This replaces the Python/pywebview app in FaceID-Taekwondo-UIT. See [docs/migration-plan.md](docs/migration-plan.md) for the decisions behind the port.

The project was scaffolded with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack).

## Features

- **TypeScript** - For type safety and improved developer experience
- **TanStack Router** - File-based routing with full type safety
- **TailwindCSS** - Utility-first CSS for rapid UI development
- **Shared UI package** - shadcn/ui primitives live in `packages/ui`
- **Convex** - Reactive backend-as-a-service platform
- **Authentication** - Better-Auth
- **Electrobun** - Lightweight desktop shell for web frontends
- **Oxlint** - Oxlint + Oxfmt (linting & formatting)
- **Vite+** - Unified Vite toolchain, workspace task runner, linting, and formatting

## Getting Started

First, install the dependencies:

```bash
bun install
```

## Convex Setup

This project uses Convex as a backend. You'll need to set up Convex before running the app:

```bash
bun run dev:setup
```

Follow the prompts to create a new Convex project and connect it to your application.

Copy environment variables from `packages/backend/.env.local` to `apps/*/.env`.

Then, run the development server:

```bash
bun run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser to see the web application.
Your app will connect to the Convex cloud backend automatically.

## Club Deployment Setup

Staff accounts are provisioned from the CLI. Public sign-up is closed. Run these from `packages/backend` against the target deployment (add `--prod` for production):

```bash
# First manager, or any new staff account (role: manager | attendance)
npx convex run staff:createAccount '{"email":"ql@example.com","password":"...","name":"Quản Lý","role":"manager"}'
# Change the role of an existing account, or lock it with "active": false
npx convex run staff:grant '{"email":"ql@example.com","role":"attendance"}'
```

Google Sheets needs a service account that has editor access to the club Sheet:

```bash
npx convex env set GOOGLE_SERVICE_ACCOUNT_JSON_B64 "$(base64 -w0 service-account.json)"
# Optional layout overrides, shown with their defaults
npx convex env set SHEET_NAME_COLUMN A
npx convex env set SHEET_ID_COLUMN B
npx convex env set SHEET_PERSON_START_ROW 6
npx convex env set SHEET_DATE_HEADER_ROW 5
npx convex env set SHEET_DATE_START_COLUMN C
```

Then a manager picks the Sheet and tab in **Cài đặt**.

To bring over the Face IDs registered in the legacy app, a manager runs [tools/legacy-export/export_members.py](tools/legacy-export/export_members.py) from the legacy `APP_WINDOWS` folder. Then import its output with `npx convex import --table members --append members.jsonl`, and delete the file afterwards. The embeddings are compatible: the TypeScript pipeline matches OpenCV's output (embedding cosine ≥ 0.99999 in `apps/web/src/face/parity`).

## Testing

- `bun run --filter web test` runs the face pipeline, matcher, and attendance tracker tests. The OpenCV parity test runs only when `.verify/parity/reference.json` exists. Generate it with `apps/web/src/face/parity/make_reference.py`.
- `bun run --filter @tku-face-id/backend test` runs the Google Sheet rule tests.
- `.claude/skills/verify-tku-face-id` launches a local Convex backend and the web app, and drives sign-in, registration, and attendance in a real browser with a fake camera.

## UI Customization

React web apps in this stack share shadcn/ui primitives through `packages/ui`.

- Change design tokens and global styles in `packages/ui/src/styles/globals.css`
- Update shared primitives in `packages/ui/src/components/*`
- Adjust shadcn aliases or style config in `packages/ui/components.json` and `apps/web/components.json`

### Add more shared components

Run this from the project root to add more primitives to the shared UI package:

```bash
npx shadcn@latest add accordion dialog popover sheet table -c packages/ui
```

Import shared components like this:

```tsx
import { Button } from "@tku-face-id/ui/components/button";
```

### Add app-specific blocks

If you want to add app-specific blocks instead of shared primitives, run the shadcn CLI from `apps/web`.

## Environment Configuration

Each app owns its environment schema in `.env.schema`. Varlock generates `src/env.ts` during installation; run `bun run env:generate` after changing a schema. Commit schemas, and keep secrets in ignored env files or your deployment platform.

Import the generated `ENV` accessor in application code. Shared database and auth packages receive configuration or initialized clients from the application. See [Varlock's monorepo guide](https://varlock.dev/guides/monorepos/).

Bun's automatic env loading is disabled in `bunfig.toml`; the framework integration or server bootstrap loads Varlock. Node deployments must include Varlock and its dependencies alongside the app schema.

Run standalone Node/Bun tools that use Varlock from the owning app directory so they load that app's schema and env files. `env:generate` only generates TypeScript files; it does not initialize environment values in a subsequent command.

## Git Hooks and Formatting

- Optional native Vite+ hooks: `bun run hooks:setup`
- Docs: [Vite+ commit hooks](https://viteplus.dev/guide/commit-hooks)
- Run checks: `bun run check`

## Project Structure

```
tku-face-id/
├── apps/
│   ├── web/         # Web app: React + TanStack Router, on-device face pipeline (src/face)
│   ├── desktop/     # Electrobun shell that serves the web bundle on localhost:47821
├── packages/
│   ├── ui/          # Shared shadcn/ui components and styles
│   ├── backend/     # Convex: staff roles, members, attendance, Google Sheets
├── tools/legacy-export/  # One-off export of the legacy app's Face IDs
```

## Available Scripts

- `bun run dev`: Start all applications in development mode
- `bun run build`: Build all applications
- `bun run dev:web`: Start only the web application
- `bun run dev:setup`: Setup and configure your Convex project
- `bun run check-types`: Check TypeScript types across all apps
- `bun run check`: Run Vite+ format/lint checks and workspace TypeScript checks
- `bun run lint`: Run Vite+ lint checks
- `bun run format`: Run Vite+ formatting
- `bun run staged`: Run Vite+ checks against staged files
- `bun run hooks:setup`: Install Vite+ native Git hooks with `vp config`
- `bun run dev:desktop`: Start the Electrobun desktop app with HMR
- `bun run build:desktop`: Build the stable Electrobun desktop app
- `bun run build:desktop:canary`: Build the canary Electrobun desktop app
