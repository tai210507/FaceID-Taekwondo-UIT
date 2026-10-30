# Backend status

The home page shows whether the web app reaches the Convex backend. API Status reads `Checking...`, then `Connected` with a green dot, or `Error`. Status: built. The migration plan replaces the template home page with the attendance overview. Move this check into the overview's connection indicator when that lands.

## Sub-features

- `status-connected` shows `Connected` once `healthCheck:get` answers `OK`.

## How to get to it (user POV)

- Open `http://localhost:3101/`, or choose `Home` in the header.

## Driving it with Playwright

Preconditions:

- Baseline launch.

- **Check.** Run `node .claude/skills/verify-tku-face-id/scripts/verify.ts doctor`. The line `PASS  home page shows API Status Connected (web -> local convex)` proves the browser path. `PASS  healthCheck:get returns OK` proves the backend path alone.

## Gotchas

- `Checking...` that never resolves means the web server was built against a different `VITE_CONVEX_URL`. The harness overrides it per launch. A web server started by hand reads `apps/web/.env`, which points at a cloud deployment.
