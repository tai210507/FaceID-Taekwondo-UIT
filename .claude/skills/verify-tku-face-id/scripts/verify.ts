#!/usr/bin/env node
// Verification harness for tku-face-id. Run from the repo root with Node >= 23:
//   node .claude/skills/verify-tku-face-id/scripts/verify.ts <launch|doctor|drive|cleanup> [...]
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const SCRATCH = join(ROOT, ".verify");
const STATE = join(SCRATCH, "state.json");
const LOGS = join(SCRATCH, "logs");
const EVIDENCE = join(SCRATCH, "evidence");
const BACKEND = join(ROOT, "packages/backend");
const WEB = join(ROOT, "apps/web");
const LOCAL_DB = join(BACKEND, ".convex/local/default");

const WEB_PORT = 3101;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const CONVEX_URL = "http://127.0.0.1:3210";
const CONVEX_SITE_URL = "http://127.0.0.1:3211";
// Convex agent mode always names the local deployment this; the CLI picks fixed ports 3210/3211.
const DEPLOYMENT = "anonymous:anonymous-agent";
const IS_WIN = process.platform === "win32";

type State = { convexPid: number; webPid: number; startedAt: string };

// Run the JS entry points under this Node so recorded PIDs own their whole process tree
// (the node_modules/.bin shims on Windows exit after spawning and orphan their children).
const convexMain = join(BACKEND, "node_modules/convex/bin/main.js");
const vpMain = join(ROOT, "node_modules/vite-plus/bin/vp");
const ENV_LOCAL = join(BACKEND, ".env.local");
const convexEnv = {
  ...process.env,
  CONVEX_AGENT_MODE: "anonymous",
  CONVEX_DEPLOYMENT: DEPLOYMENT,
  CONVEX_TMPDIR: join(SCRATCH, "tmp"),
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readState = (): State | null =>
  existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : null;

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function portBusy(port: number, host = "127.0.0.1") {
  return new Promise<boolean>((done) => {
    const s = createConnection({ port, host });
    s.once("connect", () => (s.destroy(), done(true)));
    s.once("error", () => done(false));
  });
}

async function waitFor(what: string, check: () => Promise<boolean> | boolean, timeoutMs: number) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(1000);
  }
  throw new Error(`timed out after ${timeoutMs / 1000}s waiting for ${what}`);
}

function killTree(pid: number) {
  if (!alive(pid)) return;
  if (IS_WIN) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      process.kill(pid, "SIGTERM");
    }
  }
}

function startLogged(
  name: string,
  cmd: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
) {
  mkdirSync(LOGS, { recursive: true });
  const log = join(LOGS, `${name}.log`);
  const fd = openSync(log, "w");
  const child = spawn(cmd, args, {
    cwd,
    env,
    detached: true,
    stdio: ["ignore", fd, fd],
    windowsHide: true,
  });
  child.unref();
  return { pid: child.pid!, log };
}

function convex(args: string[]) {
  const r = spawnSync(process.execPath, [convexMain, ...args], {
    cwd: BACKEND,
    env: convexEnv,
    encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(`convex ${args.join(" ")} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout.trim();
}

async function convexQuery(path: string) {
  const res = await fetch(`${CONVEX_URL}/api/query`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ path, args: {}, format: "json" }),
  });
  return (await res.json()) as { status: string; value?: unknown; errorMessage?: string };
}

async function launch(fresh: boolean) {
  const prior = readState();
  if (prior && (alive(prior.convexPid) || alive(prior.webPid)))
    throw new Error(
      "an instance from this harness is already running; run doctor or cleanup first",
    );
  for (const port of [3210, 3211, WEB_PORT])
    if (await portBusy(port))
      throw new Error(
        `port ${port} is in use by a process this harness did not start; refusing to double-drive`,
      );
  if (fresh) rmSync(LOCAL_DB, { recursive: true, force: true });
  mkdirSync(join(SCRATCH, "tmp"), { recursive: true });

  // Agent mode rewrites packages/backend/.env.local when it configures the local deployment; put the user's copy back.
  const envLocal = existsSync(ENV_LOCAL) ? readFileSync(ENV_LOCAL) : null;
  const backend = startLogged(
    "convex",
    process.execPath,
    [convexMain, "dev", "--typecheck", "disable", "--tail-logs", "always"],
    BACKEND,
    convexEnv,
  );
  writeFileSync(
    STATE,
    JSON.stringify({ convexPid: backend.pid, webPid: 0, startedAt: new Date().toISOString() }),
  );
  try {
    await waitFor(
      "Convex functions ready",
      () => readFileSync(backend.log, "utf8").includes("Convex functions ready"),
      240_000,
    );
  } finally {
    if (envLocal) writeFileSync(ENV_LOCAL, envLocal);
    else rmSync(ENV_LOCAL, { force: true });
  }

  convex(["env", "set", "SITE_URL", WEB_URL]);
  if (!convex(["env", "list", "--names-only"]).includes("BETTER_AUTH_SECRET"))
    convex(["env", "set", "BETTER_AUTH_SECRET", randomBytes(32).toString("hex")]);

  const web = startLogged(
    "web",
    process.execPath,
    [vpMain, "dev", "--port", String(WEB_PORT), "--strictPort"],
    WEB,
    {
      ...process.env,
      VITE_CONVEX_URL: CONVEX_URL,
      VITE_CONVEX_SITE_URL: CONVEX_SITE_URL,
    },
  );
  writeFileSync(
    STATE,
    JSON.stringify({
      convexPid: backend.pid,
      webPid: web.pid,
      startedAt: new Date().toISOString(),
    }),
  );
  await waitFor(
    `web dev server on ${WEB_URL}`,
    async () => (await fetch(WEB_URL).catch(() => null))?.ok ?? false,
    120_000,
  );
  await doctor();
  console.log(`READY web=${WEB_URL} convex=${CONVEX_URL} logs=${LOGS}`);
}

async function doctor() {
  const state = readState();
  const checks: [string, boolean, string?][] = [];
  checks.push(["state file", !!state, STATE]);
  checks.push([
    "convex dev process alive",
    !!state && alive(state.convexPid),
    `pid ${state?.convexPid}`,
  ]);
  checks.push(["web dev process alive", !!state && alive(state.webPid), `pid ${state?.webPid}`]);
  const health = await convexQuery("healthCheck:get").catch((e) => ({
    status: "error",
    errorMessage: String(e),
  }));
  checks.push([
    "healthCheck:get returns OK",
    health.status === "success" && health.value === "OK",
    JSON.stringify(health),
  ]);
  const authOk = await fetch(`${CONVEX_SITE_URL}/api/auth/ok`).catch(() => null);
  checks.push(["better-auth /api/auth/ok", authOk?.status === 200, `status ${authOk?.status}`]);
  const env = state ? convex(["env", "list", "--names-only"]) : "";
  checks.push([
    "BETTER_AUTH_SECRET + SITE_URL set",
    env.includes("BETTER_AUTH_SECRET") && env.includes("SITE_URL"),
  ]);

  const { chromium } = await import("playwright");
  const browser = await launchBrowser(chromium);
  try {
    const page = await browser.newPage();
    await page.goto(WEB_URL);
    const connected = await page
      .getByText("Connected", { exact: true })
      .waitFor({ timeout: 20_000 })
      .then(
        () => true,
        () => false,
      );
    checks.push(["home page shows API Status Connected (web -> local convex)", connected]);
  } finally {
    await browser.close();
  }

  for (const [name, ok, detail] of checks)
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (checks.some(([, ok]) => !ok))
    throw new Error("doctor found problems; read .verify/logs/*.log");
}

// System Chrome first so no browser download is needed; bundled Chromium as fallback.
async function launchBrowser(chromium: typeof import("playwright").chromium, args: string[] = []) {
  const headless = process.env.HEADED !== "1";
  return chromium
    .launch({ channel: "chrome", headless, args })
    .catch(() => chromium.launch({ headless, args }));
}

async function driveAuth(dir: string) {
  const { chromium, expect } = await loadPlaywright();
  const browser = await launchBrowser(chromium);
  const steps: Record<string, unknown>[] = [];
  const shot = async (page: import("playwright").Page, name: string) => {
    const file = join(dir, `${String(steps.length + 1).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    steps.push({ step: name, url: page.url(), screenshot: file });
  };
  const email = `verify-${Date.now()}@example.test`;
  const password = "verify-password-123";
  const name = "Verify Bot";
  try {
    const page = await browser.newPage();
    await page.goto(`${WEB_URL}/dashboard`);
    await expect(page.getByRole("heading", { name: "Create Account" })).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "signed-out-dashboard-shows-sign-up");

    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign Up", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("privateData: This is private")).toBeVisible();
    await shot(page, "after-sign-up-dashboard");

    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("menuitem", { name: email })).toBeVisible();
    await shot(page, "user-menu-open");
    await page.getByRole("menuitem", { name: "Sign Out" }).click();
    await expect(page.getByRole("heading", { name: "Create Account" })).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "after-sign-out");

    await page.getByRole("button", { name: "Already have an account? Sign In" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page.getByText("privateData: This is private")).toBeVisible({ timeout: 20_000 });
    await shot(page, "after-sign-in-dashboard");
  } finally {
    await browser.close();
  }

  const users = JSON.parse(
    convex(["data", "user", "--component", "betterAuth", "--format", "jsonArray", "--limit", "50"]),
  );
  const row = users.find((u: { email: string }) => u.email === email);
  if (!row) throw new Error(`side effect missing: no betterAuth user row for ${email}`);
  return { email, steps, dbRow: { _id: row._id, email: row.email, name: row.name } };
}

async function loadPlaywright() {
  const pw = await import("playwright");
  // Minimal expect: Playwright's library build has no test runner, so wrap locator waits.
  const expect = (locator: import("playwright").Locator) => ({
    toBeVisible: (opts: { timeout?: number } = {}) =>
      locator.first().waitFor({ state: "visible", timeout: opts.timeout ?? 10_000 }),
  });
  return { chromium: pw.chromium, expect };
}

const JOURNEYS: Record<string, (dir: string) => Promise<unknown>> = { auth: driveAuth };

async function drive(journey: string) {
  const run = JOURNEYS[journey];
  if (!run)
    throw new Error(`unknown journey "${journey}"; known: ${Object.keys(JOURNEYS).join(", ")}`);
  const dir = join(EVIDENCE, `${new Date().toISOString().replace(/[:.]/g, "-")}-${journey}`);
  mkdirSync(dir, { recursive: true });
  try {
    const result = await run(dir);
    writeFileSync(join(dir, "result.json"), JSON.stringify({ journey, ok: true, result }, null, 2));
    console.log(`PASS ${journey} evidence=${dir}`);
  } catch (err) {
    writeFileSync(
      join(dir, "result.json"),
      JSON.stringify({ journey, ok: false, error: String(err) }, null, 2),
    );
    console.log(`FAIL ${journey} evidence=${dir}`);
    throw err;
  }
}

function cleanup(wipeDb: boolean) {
  const state = readState();
  if (state) {
    killTree(state.webPid);
    killTree(state.convexPid);
  }
  rmSync(STATE, { force: true });
  rmSync(join(SCRATCH, "tmp"), { recursive: true, force: true });
  if (wipeDb) rmSync(LOCAL_DB, { recursive: true, force: true });
  console.log(`cleaned up; evidence kept in ${EVIDENCE}, logs in ${LOGS}`);
}

const [cmd, arg] = process.argv.slice(2);
const flags = new Set(process.argv.slice(3));
try {
  if (cmd === "launch") await launch(flags.has("--fresh"));
  else if (cmd === "doctor") await doctor();
  else if (cmd === "drive") await drive(arg ?? "auth");
  else if (cmd === "cleanup") cleanup(flags.has("--wipe-db"));
  else
    throw new Error(
      "usage: verify.ts <launch [--fresh] | doctor | drive <journey> | cleanup [--wipe-db]>",
    );
} catch (err) {
  console.error(String(err instanceof Error ? err.message : err));
  process.exit(1);
}
