#!/usr/bin/env node
// Verification harness for tku-face-id. Run from the repo root with Node >= 23:
//   node .agents/skills/verify-tku-face-id/scripts/verify.ts <launch|doctor|drive|cleanup> [...]
import { spawn, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { measureToggle, toggleTwiceInPlace } from "./motion.ts";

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
  env: NodeJS.ProcessEnv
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
  if (prior && (alive(prior.convexPid) || alive(prior.webPid))) {
    throw new Error(
      "an instance from this harness is already running; run doctor or cleanup first"
    );
  }
  for (const port of [3210, 3211, WEB_PORT]) {
    if (await portBusy(port)) {
      throw new Error(
        `port ${port} is in use by a process this harness did not start; refusing to double-drive`
      );
    }
  }
  if (fresh) rmSync(LOCAL_DB, { recursive: true, force: true });
  mkdirSync(join(SCRATCH, "tmp"), { recursive: true });

  // Agent mode rewrites packages/backend/.env.local when it configures the local deployment; put the user's copy back.
  const envLocal = existsSync(ENV_LOCAL) ? readFileSync(ENV_LOCAL) : null;
  const backend = startLogged(
    "convex",
    process.execPath,
    [convexMain, "dev", "--typecheck", "disable", "--tail-logs", "always"],
    BACKEND,
    convexEnv
  );
  writeFileSync(
    STATE,
    JSON.stringify({ convexPid: backend.pid, webPid: 0, startedAt: new Date().toISOString() })
  );
  try {
    await waitFor(
      "Convex functions ready",
      () => readFileSync(backend.log, "utf8").includes("Convex functions ready"),
      240_000
    );
  } finally {
    if (envLocal) writeFileSync(ENV_LOCAL, envLocal);
    else rmSync(ENV_LOCAL, { force: true });
  }

  convex(["env", "set", "SITE_URL", WEB_URL]);
  if (!convex(["env", "list", "--names-only"]).includes("BETTER_AUTH_SECRET")) {
    convex(["env", "set", "BETTER_AUTH_SECRET", randomBytes(32).toString("hex")]);
  }

  const web = startLogged(
    "web",
    process.execPath,
    [vpMain, "dev", "--port", String(WEB_PORT), "--strictPort"],
    WEB,
    {
      ...process.env,
      VITE_CONVEX_URL: CONVEX_URL,
      VITE_CONVEX_SITE_URL: CONVEX_SITE_URL,
    }
  );
  writeFileSync(
    STATE,
    JSON.stringify({
      convexPid: backend.pid,
      webPid: web.pid,
      startedAt: new Date().toISOString(),
    })
  );
  await waitFor(
    `web dev server on ${WEB_URL}`,
    async () => (await fetch(WEB_URL).catch(() => null))?.ok ?? false,
    120_000
  );
  await warmUp(web.log);
  await doctor();
  console.log(`READY web=${WEB_URL} convex=${CONVEX_URL} logs=${LOGS}`);
}

// Vite discovers dependencies on first request and then force-reloads open pages, which wipes a half-filled
// form mid-journey. Requesting every source module up front lets the optimizer settle before any browser connects.
async function warmUp(webLog: string) {
  const reloads = () => readFileSync(webLog, "utf8").split("optimized dependencies changed").length;
  const files = readdirSync(join(WEB, "src"), { recursive: true, encoding: "utf8" }).filter(
    (f) => /\.tsx?$/.test(f) && !f.includes(".test.")
  );
  for (let round = 0; round < 5; round++) {
    const before = reloads();
    await Promise.all(
      files.map((f) => fetch(`${WEB_URL}/src/${f.replaceAll("\\", "/")}`).catch(() => null))
    );
    await sleep(3000);
    if (reloads() === before) return;
  }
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
    const login = await page
      .getByRole("heading", { name: "Đăng nhập" })
      .waitFor({ timeout: 20_000 })
      .then(
        () => true,
        () => false
      );
    checks.push(["signed-out visit to / lands on the Đăng nhập page", login]);
  } finally {
    await browser.close();
  }

  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  }
  if (checks.some(([, ok]) => !ok)) {
    throw new Error("doctor found problems; read .verify/logs/*.log");
  }
}

// System Chrome first so no browser download is needed; bundled Chromium as fallback.
async function launchBrowser(chromium: typeof import("playwright").chromium, args: string[] = []) {
  const headless = process.env.HEADED !== "1";
  return chromium
    .launch({ channel: "chrome", headless, args })
    .catch(() => chromium.launch({ headless, args }));
}

type Page = import("playwright").Page;
type Locator = import("playwright").Locator;
type Role = "manager" | "attendance";
type Account = { username: string; password: string; name: string; role: Role };

const FIXTURES = join(SCRATCH, "fixtures");
const PERSON_B = process.env.FACE_FIXTURE_B ?? join(FIXTURES, "person-b.y4m");
// Person A turning their head, for the scan's automatic capture. A photo cannot pitch, so this is a recording.
const PERSON_A_POSES = process.env.FACE_FIXTURE_A_POSES ?? join(FIXTURES, "person-a-poses.y4m");

// Accounts are seed data: public sign-up is closed, so staff accounts only come from this CLI path.
function seedAccount(role: Role, label: string): Account {
  const account = {
    username: `verify_${role[0]}${Date.now()}`,
    password: "Verify-password-123!",
    name: label,
    role,
  };
  convex(["run", "staff/admin:createAccount", JSON.stringify(account)]);
  return account;
}

function evidence(dir: string) {
  const steps: Record<string, unknown>[] = [];
  const shot = async (page: Page, name: string) => {
    const file = join(dir, `${String(steps.length + 1).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    steps.push({ step: name, url: page.url(), screenshot: file });
  };
  return { steps, shot };
}

async function signIn(page: Page, account: Account) {
  await page.goto(`${WEB_URL}/login`);
  await page.getByLabel("Tên đăng nhập").fill(account.username);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.getByRole("navigation", { name: "Chính" }).waitFor({ timeout: 20_000 });
}

// `convex data` prints nothing at all for an empty table.
const table = <T>(name: string, extra: string[] = []): T[] =>
  JSON.parse(convex(["data", name, "--format", "jsonArray", "--limit", "1000", ...extra]) || "[]");

async function driveAuth(dir: string) {
  const { chromium } = await import("playwright");
  const { steps, shot } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  const staff = seedAccount("attendance", "Verify Staff");

  const signUp = await fetch(`${CONVEX_SITE_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: WEB_URL },
    body: JSON.stringify({
      email: `stranger-${Date.now()}@example.test`,
      password: "stranger-123",
      name: "X",
    }),
  });
  if (signUp.status !== 403) {
    throw new Error(`public sign-up must be refused, got HTTP ${signUp.status}`);
  }

  const browser = await launchBrowser(chromium);
  try {
    const page = await browser.newPage();
    await page.goto(`${WEB_URL}/members`);
    await page.getByRole("heading", { name: "Đăng nhập" }).waitFor({ timeout: 20_000 });
    await shot(page, "signed-out-members-redirects-to-login");

    await page.getByLabel("Tên đăng nhập").fill(manager.username);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("Wrong-password-1!");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await page.getByText("Sai tên đăng nhập hoặc mật khẩu.").waitFor({ timeout: 20_000 });
    await shot(page, "wrong-password-rejected");

    await signIn(page, manager);
    await page.getByRole("heading", { name: "Điểm danh", exact: true }).waitFor();
    await page.getByRole("button", { name: /^Tài khoản: .*, Quản lý$/ }).click();
    await page.getByRole("menu").getByText(manager.name).waitFor();
    await shot(page, "manager-signed-in");

    await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
    await page.getByRole("heading", { name: "Đăng nhập" }).waitFor({ timeout: 20_000 });
    await shot(page, "signed-out");

    await signIn(page, staff);
    await page.getByRole("link", { name: "Thành viên" }).click();
    await page.getByRole("heading", { name: "Thành viên", exact: true }).waitFor();
    if (await page.getByRole("button", { name: "Đăng ký Face ID" }).count()) {
      throw new Error("attendance-role staff must not see Đăng ký Face ID");
    }
    await shot(page, "attendance-role-members-read-only");
  } finally {
    await browser.close();
  }

  const users = table<{ email: string }>("user", ["--component", "betterAuth"]);
  if (users.some((u) => u.email.startsWith("stranger-"))) {
    throw new Error("a public sign-up created a user row");
  }
  return {
    manager: manager.username,
    staff: staff.username,
    publicSignUpStatus: signUp.status,
    steps,
  };
}

async function cameraBrowser(fixture: string) {
  if (!existsSync(fixture)) {
    throw new Error(
      `fake camera fixture missing: ${fixture}. Generate it with scripts/make_fake_camera.py (see features/face-registration.md)`
    );
  }
  const { chromium } = await import("playwright");
  return launchBrowser(chromium, [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${fixture}`,
  ]);
}

// Each step captures on its own once the looping clip shows that step's angle.
async function scanFace(dialog: Locator, afterFirst: () => Promise<void>) {
  for (let n = 2; n <= 5; n++) {
    await dialog.getByText(`Bước ${n}/5`).waitFor({ timeout: 60_000 });
    if (n === 2) {
      await dialog.page().waitForTimeout(400);
      await afterFirst();
    }
  }
}

async function driveFace(dir: string) {
  const { steps, shot } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  // Fixed id: the fixture face must be enrolled exactly once, or the margin rule rightly refuses to pick.
  const studentId = "VERIFY-A";
  const memberName = "Thành Viên Kiểm Thử";

  const a = await cameraBrowser(PERSON_A_POSES);
  try {
    const page = await a.newPage();
    await signIn(page, manager);
    await page.getByRole("link", { name: "Thành viên" }).click();
    await page.getByRole("heading", { name: "Thành viên", exact: true }).waitFor();
    await page.getByRole("button", { name: "Đăng ký Face ID" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Chưa có trong Sheet? Thêm thành viên mới" }).click();
    await dialog.getByLabel("Mã thành viên / MSSV").fill(studentId);
    await dialog.getByLabel("Họ và tên theo Google Sheet").fill(memberName);
    await dialog.getByRole("checkbox", { name: /đồng ý/ }).click();
    const overwrite = dialog.getByRole("checkbox", { name: /Ghi đè/ });
    if (await overwrite.count()) await overwrite.click();
    await shot(page, "register-form-filled");
    await dialog.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await scanFace(dialog, async () => shot(page, "scanning-step-2"));
    await dialog
      .getByText(`Face ID của ${memberName} đã được thiết lập.`)
      .waitFor({ timeout: 60_000 });
    await shot(page, "scan-succeeded");
    // Auto check-in is off by default, so the dialog asks; decline so the camera does the marking below.
    await dialog.getByRole("button", { name: "Để sau" }).click();
    await dialog.getByRole("button", { name: "Xong" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("cell", { name: studentId, exact: true }).waitFor({ timeout: 20_000 });
    await shot(page, "member-listed-after-registration");

    await page.getByRole("link", { name: "Điểm danh" }).click();
    await shot(page, "attendance-page");
    await page.getByRole("button", { name: "Bắt đầu điểm danh" }).click();
    await page
      .getByRole("list", { name: "Khuôn mặt đang thấy" })
      .getByText(`${studentId} · `)
      .first()
      .waitFor({ state: "attached", timeout: 60_000 });
    await page
      .getByRole("table", { name: "Có mặt hôm nay" })
      .getByRole("cell", { name: studentId, exact: true })
      .waitFor({ timeout: 30_000 });
    await shot(page, "recognized-and-marked");
    await page.waitForTimeout(10_000);
    await shot(page, "still-one-row-after-10s");
    await page.getByRole("button", { name: "Dừng điểm danh" }).click();
  } finally {
    await a.close();
  }

  const member = table<{ studentId: string; embeddings: number[][] }>("members").find(
    (m) => m.studentId === studentId
  );
  if (
    !member ||
    member.embeddings.length !== 5 ||
    member.embeddings.some((e) => e.length !== 128)
  ) {
    throw new Error(`member row for ${studentId} must hold 5 embeddings of 128 floats`);
  }
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const afterA = table<{
    studentId: string;
    date: string;
    sheet: { status: string; error?: string | { key: string; values?: object } };
  }>("attendance").filter((r) => r.studentId === studentId && r.date === today);
  if (afterA.length !== 1) {
    throw new Error(
      `expected exactly 1 attendance row for ${studentId} on ${today}, got ${afterA.length}`
    );
  }

  const rowsBefore = table("attendance").length;
  const b = await cameraBrowser(PERSON_B);
  try {
    const page = await b.newPage();
    await signIn(page, manager);
    await page.getByRole("button", { name: "Bắt đầu điểm danh" }).click();
    await page
      .getByRole("list", { name: "Khuôn mặt đang thấy" })
      .getByText("Không rõ")
      .first()
      .waitFor({ state: "attached", timeout: 60_000 });
    await page.waitForTimeout(10_000);
    await shot(page, "different-person-not-marked");

    await page.getByRole("link", { name: "Thành viên" }).click();
    await page.getByRole("checkbox", { name: `Chọn ${memberName}` }).click();
    await page.getByRole("button", { name: "Xóa đã chọn (1)" }).click();
    const confirm = page.getByRole("alertdialog");
    await confirm.getByText("Xóa 1 Face ID?").waitFor();
    await confirm.getByRole("button", { name: "Hủy" }).click();
    await page.getByText("Đã chọn 1").waitFor();
    await page.getByRole("button", { name: "Xóa đã chọn (1)" }).click();
    await confirm.getByRole("button", { name: "Xóa", exact: true }).click();
    await confirm.waitFor({ state: "hidden", timeout: 10_000 });
    await page.getByText("Đã xóa 1 Face ID.").waitFor();
    await shot(page, "deleted-and-dialog-closed");
  } finally {
    await b.close();
  }
  const rowsAfter = table("attendance").length;
  if (rowsAfter !== rowsBefore) {
    throw new Error(`a different person must not be marked; rows ${rowsBefore} -> ${rowsAfter}`);
  }
  if (table<{ studentId: string }>("members").some((m) => m.studentId === studentId)) {
    throw new Error(`${studentId} must be gone after delete`);
  }

  return {
    studentId,
    embeddings: `${member.embeddings.length}x${member.embeddings[0]!.length}`,
    attendance: afterA[0],
    steps,
  };
}

async function driveSettings(dir: string) {
  const { chromium } = await import("playwright");
  const { steps, shot } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  const browser = await launchBrowser(chromium);
  try {
    const page = await browser.newPage();
    await signIn(page, manager);
    await page.getByRole("link", { name: "Cài đặt" }).click();
    const slider = (name: string) => page.getByRole("slider", { name, exact: true });
    const valueOf = async (name: string) =>
      Number(await slider(name).getAttribute("aria-valuenow"));
    const expectValue = async (name: string, want: number) => {
      const got = await valueOf(name);
      if (got !== want) throw new Error(`slider ${name} must read ${want}, got ${got}`);
    };
    const frames = "Số khung hình liên tiếp";

    await slider(frames).focus();
    await page.keyboard.press("End");
    await expectValue(frames, 15);
    await page.reload();
    await expectValue(frames, 15);
    const stored = await page.evaluate(() => localStorage.getItem("tku-face-id:device-settings"));
    if (!stored?.includes('"framesRequired":15')) {
      throw new Error(`device settings must persist framesRequired 15, got ${stored}`);
    }
    await shot(page, "frames-persisted-after-reload");

    await page.evaluate(() =>
      localStorage.setItem(
        "tku-face-id:device-settings",
        JSON.stringify({ threshold: 5, aiFps: 2.6 })
      )
    );
    await page.reload();
    await expectValue("Ngưỡng nhận diện", 0.9);
    await expectValue("Tốc độ AI (khung/giây)", 3);
    await expectValue(frames, 4);
    await shot(page, "out-of-range-values-clamped");

    await page.getByRole("button", { name: "Khôi phục mặc định" }).click();
    await expectValue("Ngưỡng nhận diện", 0.5);
    await expectValue("Tốc độ AI (khung/giây)", 8);

    if (await page.getByRole("button", { name: "Kiểm tra kết nối" }).isEnabled()) {
      throw new Error("Kiểm tra kết nối must be disabled before a Sheet is configured");
    }
    await page.getByRole("button", { name: "Chọn Google Sheet" }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Đường dẫn Google Sheet hoặc ID")
      .fill("1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdef");
    await dialog.getByRole("button", { name: "Kiểm tra", exact: true }).click();
    await page
      .getByText("Máy chủ chưa cấu hình Google Service Account.")
      .waitFor({ timeout: 20_000 });
    if (await dialog.getByRole("button", { name: "Xác nhận đổi" }).isEnabled()) {
      throw new Error("Xác nhận đổi must stay disabled after a failed check");
    }
    await shot(page, "sheet-check-without-service-account");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: /^Tài khoản: / }).click();
    // The submenu trigger re-renders under the pointer, so it is opened from the keyboard.
    await page.getByRole("menuitem", { name: "Ngôn ngữ" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await page.getByRole("button", { name: "Restore defaults" }).waitFor();
    if ((await page.evaluate(() => document.documentElement.lang)) !== "en") {
      throw new Error("switching to EN must set <html lang=en>");
    }
    await shot(page, "english-locale");
    // Picking a language keeps the menu open; one Escape closes the submenu, the next the menu.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("[role=menu]"));
    await page.getByRole("button", { name: /^Account: / }).click();
    await page.getByRole("menuitem", { name: "Language" }).focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("menuitemradio", { name: "Tiếng Việt" }).click();
    await page.getByRole("button", { name: "Khôi phục mặc định" }).waitFor();
  } finally {
    await browser.close();
  }

  const sheetSettings = table("sheetSettings");
  if (sheetSettings.length !== 0) {
    throw new Error("a failed Sheet check must not save sheetSettings");
  }
  return { sheetSettingsRows: sheetSettings.length, steps };
}

// Frozen so the login clock and the club date render the same on every run.
const PARITY_TIME = new Date("2026-11-12T12:00:00+07:00");
const PARITY_VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 800 },
];
const PAGES = [
  { path: "/", heading: "Điểm danh" },
  { path: "/members", heading: "Thành viên" },
  { path: "/settings", heading: "Cài đặt" },
];

/** Screenshots of every screen, for `compare` against the same journey on another commit. */
async function driveParity(dir: string) {
  const { chromium } = await import("playwright");
  const { steps } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  const browser = await launchBrowser(chromium);
  const settle = (page: Page) => page.waitForTimeout(1500);
  const shot = async (page: Page, name: string) => {
    const file = join(dir, `${name}.png`);
    await page.screenshot({ path: file, fullPage: true, animations: "disabled", caret: "hide" });
    steps.push({ step: name, url: page.url(), screenshot: file });
  };
  try {
    for (const viewport of PARITY_VIEWPORTS) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.clock.setFixedTime(PARITY_TIME);
      await page.goto(`${WEB_URL}/login`);
      await page.getByRole("heading", { name: "Đăng nhập" }).waitFor({ timeout: 20_000 });
      await settle(page);
      await shot(page, `${viewport.name}-login`);
      await signIn(page, manager);
      for (const { path, heading } of PAGES) {
        await page.goto(`${WEB_URL}${path}`);
        await page.getByRole("heading", { name: heading, exact: true }).waitFor();
        await settle(page);
        await shot(page, `${viewport.name}-${path === "/" ? "attendance" : path.slice(1)}`);
      }
      if (viewport.name === "desktop") {
        await page.goto(WEB_URL);
        await page.getByRole("heading", { name: "Điểm danh", exact: true }).waitFor();
        await page.keyboard.press("Control+k");
        await page.getByRole("dialog").waitFor();
        await settle(page);
        await shot(page, "desktop-command-menu");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Thu gọn thanh bên" }).click();
        await settle(page);
        await shot(page, "desktop-sidebar-collapsed");
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return { screens: steps.length, steps };
}

/** Counts differing pixels between same-named screenshots in two parity runs. */
async function compare(before: string, after: string) {
  const { chromium } = await import("playwright");
  const names = readdirSync(before).filter((f) => f.endsWith(".png"));
  if (!names.length) throw new Error(`no screenshots in ${before}`);
  const browser = await launchBrowser(chromium);
  const page = await browser.newPage();
  let failed = 0;
  try {
    for (const name of names) {
      const target = join(after, name);
      if (!existsSync(target)) {
        console.log(`MISSING ${name}`);
        failed++;
        continue;
      }
      const a = readFileSync(join(before, name));
      const b = readFileSync(target);
      const diff = a.equals(b)
        ? 0
        : await page.evaluate(
            async ([a, b]) => {
              const load = async (src: string) => {
                const img = new Image();
                img.src = src;
                await img.decode();
                const canvas = document.createElement("canvas");
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext("2d")!;
                ctx.drawImage(img, 0, 0);
                return ctx.getImageData(0, 0, img.width, img.height);
              };
              const [x, y] = [await load(a), await load(b)];
              if (x.width !== y.width || x.height !== y.height) return -1;
              let n = 0;
              for (let i = 0; i < x.data.length; i += 4) {
                if (
                  x.data[i] !== y.data[i] ||
                  x.data[i + 1] !== y.data[i + 1] ||
                  x.data[i + 2] !== y.data[i + 2]
                ) {
                  n++;
                }
              }
              return n;
            },
            [a, b].map((buf) => `data:image/png;base64,${buf.toString("base64")}`)
          );
      if (diff !== 0) failed++;
      console.log(
        `${diff === 0 ? "SAME" : "DIFF"} ${name} ${diff === -1 ? "size changed" : `${diff} px`}`
      );
    }
  } finally {
    await browser.close();
  }
  if (failed) throw new Error(`${failed} of ${names.length} screens differ`);
  console.log(`all ${names.length} screens identical`);
}

// The sidebar differs in a browser, on Windows and on a Mac. A stub bridge renders the desktop two without Electron.
const MOTION_RUNS = [
  { name: "web", platform: null, path: "/" },
  { name: "windows", platform: "Win32", path: "/" },
  { name: "mac", platform: "MacIntel", path: "/" },
  { name: "members", platform: null, path: "/members" },
  { name: "settings", platform: null, path: "/settings" },
];

/** Requires every part of the shell and the page to move in a straight line, in step with the sidebar, both ways. */
async function driveMotion(dir: string) {
  const { chromium } = await import("playwright");
  const manager = seedAccount("manager", "Verify Manager");
  if (table("members").length < 10) seedMembers(Date.now() % 100_000);
  const browser = await launchBrowser(chromium);
  try {
    const runs = MOTION_RUNS.map(async ({ name, platform, path }) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.addInitScript((platform) => {
        if (!platform) return;
        Object.defineProperty(navigator, "platform", { get: () => platform });
        const updates = {
          app: { channel: "canary", version: "1.2.3-canary.4" },
          update: { status: "idle" },
        };
        window.desktop = {
          send: () => {},
          onUpdates: (listener) => {
            setTimeout(() => listener(updates));
            return () => {};
          },
        };
      }, platform);
      await signIn(page, manager);
      if (path !== "/") await page.goto(`${WEB_URL}${path}`);
      await page.getByRole("navigation", { name: "Chính" }).waitFor();
      await page.waitForTimeout(500);
      // Data that lands mid-measurement would read as parts appearing.
      await page.waitForFunction(() => !document.querySelector("[data-slot=skeleton]"));
      await page.waitForTimeout(1000);

      const collapse = await measureToggle(page);
      await page.screenshot({ path: join(dir, `${name}-rail.png`) });
      const expand = await measureToggle(page);
      await page.screenshot({ path: join(dir, `${name}-full.png`) });
      const interrupted = await measureToggle(page, true);
      assert.deepEqual(
        await toggleTwiceInPlace(page),
        [true, false, true],
        `${name}: toggle moved`
      );
      return [
        { name: `${name} collapse`, ...collapse },
        { name: `${name} expand`, ...expand },
        { name: `${name} interrupted`, ...interrupted },
      ];
    });
    const motions = (await Promise.all(runs)).flat();
    writeFileSync(join(dir, "motion.json"), JSON.stringify(motions, null, 2));

    const faults = motions.flatMap(({ name, tracks, pops }) => [
      ...(tracks.length ? [] : [`${name}: nothing was measured`]),
      ...tracks
        .filter((t) => Math.max(t.jump, t.bend, t.drift) > 1)
        .map((t) => `${name}: ${t.part} jump=${t.jump} bend=${t.bend} drift=${t.drift}`),
      ...pops.map((pop) => `${name}: ${pop}`),
    ]);
    assert.deepEqual(faults, []);
    return motions.map(({ name, tracks }) => ({ name, tracks: tracks.length }));
  } finally {
    await browser.close();
  }
}

async function driveFaceAuto(dir: string) {
  const { steps, shot } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  const studentId = "VERIFY-A";
  const memberName = "Thành Viên Kiểm Thử";

  const a = await cameraBrowser(PERSON_A_POSES);
  try {
    const page = await a.newPage();
    await signIn(page, manager);
    await page.getByRole("link", { name: "Cài đặt" }).click();
    const toggle = page.getByRole("switch", { name: "Điểm danh sau khi đăng ký Face ID" });
    if ((await toggle.getAttribute("aria-checked")) !== "true") await toggle.click();
    await page.reload();
    if ((await toggle.getAttribute("aria-checked")) !== "true") {
      throw new Error("auto check-in switch did not survive a reload");
    }
    await shot(page, "auto-check-in-on");

    await page.getByRole("link", { name: "Thành viên" }).click();
    await page.getByRole("heading", { name: "Thành viên", exact: true }).waitFor();
    await page.getByRole("button", { name: "Đăng ký Face ID" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Chưa có trong Sheet? Thêm thành viên mới" }).click();
    await dialog.getByLabel("Mã thành viên / MSSV").fill(studentId);
    await dialog.getByLabel("Họ và tên theo Google Sheet").fill(memberName);
    await dialog.getByRole("checkbox", { name: /đồng ý/ }).click();
    const overwrite = dialog.getByRole("checkbox", { name: /Ghi đè/ });
    if (await overwrite.count()) await overwrite.click();
    await dialog.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await scanFace(dialog, async () => shot(page, "scanning-step-2"));
    await dialog.getByText(`Đã điểm danh hôm nay cho ${memberName}.`).waitFor({ timeout: 90_000 });
    await shot(page, "registered-and-checked-in");
    if (await dialog.getByRole("button", { name: "Để sau" }).count()) {
      throw new Error("the check-in question showed although auto check-in is on");
    }
    await dialog.getByRole("button", { name: "Xong" }).click();
  } finally {
    await a.close();
  }

  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const rows = table<{ studentId: string; date: string }>("attendance").filter(
    (r) => r.studentId === studentId && r.date === today
  );
  if (rows.length !== 1) {
    throw new Error(
      `expected exactly 1 attendance row for ${studentId} on ${today}, got ${rows.length}`
    );
  }
  return { steps, attendanceRow: rows[0] };
}

const GIVEN_NAMES = ["Ánh", "An", "Bình", "Chi", "Dũng", "Đạt", "Giang", "Hà", "Hải", "Hùng"];
const FAMILY_NAMES = ["Nguyễn Văn", "Trần Thị", "Lê Minh"];

/** Adds 25 members as data: registering faces through the camera would only re-test the `face` journey. */
function seedMembers(stamp: number) {
  const seeded = Array.from({ length: 25 }, (_, i) => ({
    studentId: `MT${stamp}-${String(i + 1).padStart(2, "0")}`,
    name: `${FAMILY_NAMES[i % 3]} ${GIVEN_NAMES[i % 10]}`,
    embeddings: Array.from({ length: 5 }, () => Array.from({ length: 128 }, () => 0.1)),
    updatedBy: "verify",
  }));
  const seedFile = join(SCRATCH, "tmp", "members.jsonl");
  mkdirSync(dirname(seedFile), { recursive: true });
  writeFileSync(seedFile, seeded.map((m) => JSON.stringify(m)).join("\n"));
  convex(["import", "--table", "members", "--append", "-y", seedFile]);
  return seeded;
}

async function driveMembersTable(dir: string) {
  const { steps, shot } = evidence(dir);
  const manager = seedAccount("manager", "Verify Manager");
  const stamp = Date.now() % 100_000;
  const seeded = seedMembers(stamp);

  const collator = new Intl.Collator("vi");
  const given = (name: string) => name.split(" ").at(-1) ?? "";
  const byGivenName = (a: string, b: string) =>
    collator.compare(given(a), given(b)) || collator.compare(a, b);

  const { chromium } = await import("playwright");
  const browser = await launchBrowser(chromium);
  try {
    const page = await browser.newPage();
    await signIn(page, manager);
    await page.goto(`${WEB_URL}/members?q=MT${stamp}`);
    const list = page.getByRole("table", { name: "Danh sách Face ID" });
    const names = () => list.locator("tbody tr td:nth-child(2)").allInnerTexts();
    await list.getByText(seeded[0]!.studentId, { exact: true }).waitFor({ timeout: 20_000 });

    const expected = seeded.map((m) => m.name).toSorted(byGivenName);
    assert.deepEqual(
      await names(),
      expected.slice(0, 20),
      "default order is by given name, 20 a page"
    );
    await shot(page, "default-given-name-order");

    await page.getByRole("button", { name: "Sang trang sau" }).click();
    await page.waitForURL(/page=2/);
    assert.deepEqual(await names(), expected.slice(20), "page 2 holds the last 5");
    await page.reload();
    await list.getByText(expected[20]!, { exact: true }).waitFor({ timeout: 20_000 });
    assert.deepEqual(await names(), expected.slice(20), "page survives a reload");
    await shot(page, "page-2-after-reload");

    await list.getByRole("button", { name: "Họ và tên", exact: true }).click();
    await page.getByRole("menuitemcheckbox", { name: "Giảm dần" }).click();
    await page.waitForURL((url) => !url.search.includes("page="));
    assert.equal((await names())[0], expected.at(-1), "descending puts the last given name first");
    await shot(page, "sorted-descending");

    const search = page.getByLabel("Tìm theo tên hoặc MSSV");
    await search.fill(seeded[6]!.studentId);
    await page.waitForURL(new RegExp(`q=${seeded[6]!.studentId}`));
    assert.deepEqual(await names(), [seeded[6]!.name], "search by MSSV finds one member");

    const target = seeded[6]!;
    const renamed = `${target.name} Mới`;
    const movedId = `${target.studentId}X`;
    const stored = () => table<{ studentId: string; name: string }>("members");
    const marks = (prefix: string) =>
      table<{ studentId: string }>("attendance").filter((r) => r.studentId.startsWith(prefix));
    const openMenu = (name: string) =>
      page.getByRole("button", { name: `Thao tác cho ${name}` }).click();

    await openMenu(target.name);
    await page.getByRole("menuitem", { name: "Đổi tên" }).click();
    await list.getByRole("textbox", { name: "Họ và tên" }).fill(renamed);
    await page.keyboard.press("Enter");
    await page.getByText(`Đã lưu ${renamed}.`).waitFor({ timeout: 20_000 });
    assert.ok(
      stored().some((m) => m.name === renamed),
      "inline rename reaches storage"
    );

    await openMenu(renamed);
    await page.getByRole("menuitem", { name: "Đổi MSSV" }).click();
    await list.getByRole("textbox", { name: "MSSV" }).fill(movedId);
    await page.keyboard.press("Enter");
    await search.fill(movedId);
    await list.getByText(movedId, { exact: true }).waitFor({ timeout: 20_000 });
    assert.ok(
      stored().some((m) => m.studentId === movedId),
      "inline MSSV change reaches storage"
    );

    await openMenu(renamed);
    await page.getByRole("menuitem", { name: "Hôm nay" }).click();
    await page.getByRole("menuitemradio", { name: "Có mặt" }).click();
    await page.getByText("Đã điểm danh có mặt cho 1 thành viên.").waitFor({ timeout: 20_000 });
    assert.equal(marks(movedId).length, 1, "the row menu marks today");
    await shot(page, "row-edited-inline");

    await openMenu(renamed);
    await page.getByRole("menuitem", { name: "Sửa thông tin" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Họ và tên" }).fill(target.name);
    await dialog.getByRole("textbox", { name: "MSSV" }).fill(target.studentId);
    await dialog.getByRole("checkbox", { name: "Có mặt hôm nay" }).click();
    await shot(page, "edit-dialog");
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await page.getByText(`Đã lưu ${target.name}.`).waitFor({ timeout: 20_000 });
    await dialog.waitFor({ state: "hidden" });
    assert.ok(
      stored().some((m) => m.studentId === target.studentId && m.name === target.name),
      "the edit dialog restores name and MSSV"
    );
    assert.equal(marks(`MT${stamp}-`).length, 0, "the edit dialog un-marks today");
    await search.fill(`MT${stamp}`);

    await page.getByRole("button", { name: /^Có mặt/ }).click();
    await page.getByText("Không tìm thấy ai").waitFor();
    await shot(page, "present-filter-empty");
    await page.getByRole("button", { name: /^Chưa đến/ }).click();
    await page.waitForURL(/today=absent/);
    assert.equal((await names()).length, 20, "everyone is absent, first page full");

    await page.getByRole("button", { name: /^Tất cả/ }).click();
    await page.waitForURL((url) => !url.search.includes("today="));

    const widths = () =>
      Promise.all(
        ["MSSV", "Hôm nay", "Ngày đăng ký"].map(async (name) =>
          Math.round(
            (await list.getByRole("columnheader").filter({ hasText: name }).boundingBox())!.width
          )
        )
      );
    const before = await widths();
    assert.equal(
      new Set(before).size,
      1,
      `MSSV, Hôm nay and Ngày đăng ký share one width: ${before}`
    );

    const rightEdge = async (l: typeof list) => {
      const box = (await l.boundingBox())!;
      return Math.round(box.x + box.width);
    };
    const firstRow = list.locator("tbody tr").first();
    const menuCell = firstRow.locator("td").last();
    const checkCell = firstRow.locator("td").first();
    for (const [label, l] of [
      ["menu", menuCell],
      ["checkbox", checkCell],
    ] as const) {
      const box = (await l.boundingBox())!;
      assert.ok(
        Math.abs(box.width - box.height) <= 1,
        `${label} cell is square: ${box.width}x${box.height}`
      );
    }
    const borders = await firstRow.evaluate((tr) => {
      const cells = [...tr.children].map((c) => getComputedStyle(c));
      return [
        cells[0]!.borderRightWidth,
        cells[1]!.borderLeftWidth,
        cells.at(-1)!.borderLeftWidth,
        cells.at(-2)!.borderRightWidth,
      ];
    });
    assert.deepEqual(
      borders,
      ["0px", "0px", "0px", "0px"],
      "the pinned columns share no border with their neighbours"
    );
    const shadows = await firstRow.evaluate((tr) =>
      [tr.firstElementChild!, tr.lastElementChild!].map(
        (c) => getComputedStyle(c, "::before").boxShadow
      )
    );
    assert.ok(
      shadows.every((sh) => sh.includes("1px 0px 0px 0px") || sh.includes("-1px 0px 0px 0px")),
      `each pinned column draws one 1px divider: ${shadows}`
    );
    const searchEnd = await rightEdge(search);
    const nameEnd = await rightEdge(firstRow.locator("td").nth(1));
    assert.ok(
      Math.abs(searchEnd - nameEnd) <= 1,
      `name column ends at the search box: ${nameEnd} vs ${searchEnd}`
    );

    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 640, height: viewport.height });
    const scroller = list.locator("xpath=..");
    await scroller.evaluate((el) => (el.scrollLeft = 0));
    assert.ok(
      await scroller.evaluate((el) => el.scrollWidth > el.clientWidth),
      "the table scrolls at 640px"
    );
    await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth / 2));
    assert.ok(
      Math.abs((await rightEdge(scroller)) - (await rightEdge(menuCell))) <= 1,
      "the menu column stays at the right edge while the table scrolls"
    );
    assert.ok(
      Math.abs((await scroller.boundingBox())!.x - (await checkCell.boundingBox())!.x) <= 1,
      "the checkbox column stays at the left edge while the table scrolls"
    );
    await shot(page, "pinned-menu-scrolled");
    await scroller.evaluate((el) => (el.scrollLeft = 0));
    await page.setViewportSize(viewport);

    await list.getByRole("checkbox", { name: "Chọn tất cả người đang hiển thị" }).click();
    await page.getByText("Đã chọn 20").waitFor();
    await shot(page, "page-selected");
    await page.getByRole("button", { name: "Điểm danh có mặt" }).click();
    await page.getByText("Đã điểm danh có mặt cho 20 thành viên.").waitFor({ timeout: 20_000 });
    assert.equal(marks(`MT${stamp}-`).length, 20, "the action bar marks the selection present");
    await list.getByText("Có mặt", { exact: false }).first().waitFor();
    assert.deepEqual(await widths(), before, "column widths hold once members are checked in");
    await shot(page, "checked-in-widths");
    await list.getByRole("checkbox", { name: "Chọn tất cả người đang hiển thị" }).click();
    await page.getByRole("button", { name: "Chuyển về chưa đến" }).click();
    await page.getByText("Đã chuyển 20 thành viên về chưa đến.").waitFor({ timeout: 20_000 });
    assert.equal(marks(`MT${stamp}-`).length, 0, "the action bar un-marks the selection");
    await list.getByRole("checkbox", { name: "Chọn tất cả người đang hiển thị" }).click();
    await page.getByRole("button", { name: "Xóa đã chọn (20)" }).click();
    const confirm = page.getByRole("alertdialog");
    await confirm.getByRole("button", { name: "Hủy" }).click();
    await page.getByText("Đã chọn 20").waitFor();
    await page.getByRole("button", { name: "Xóa đã chọn (20)" }).click();
    await confirm.getByRole("button", { name: "Xóa", exact: true }).click();
    await page.getByText("Đã xóa 20 Face ID.").waitFor({ timeout: 20_000 });
    await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 5);
    await shot(page, "after-delete");

    const left = table<{ studentId: string }>("members").filter((m) =>
      m.studentId.startsWith(`MT${stamp}-`)
    );
    assert.deepEqual(
      left.map((m) => m.studentId).toSorted(),
      seeded
        .filter((m) => expected.slice(0, 5).includes(m.name))
        .map((m) => m.studentId)
        .toSorted(),
      "only the 5 unselected members remain in storage"
    );

    const pull = page.getByRole("button", { name: "Lấy từ Sheet" });
    assert.equal(await pull.count(), 0, "pull is hidden without a connected Sheet");
    const sheetFile = join(SCRATCH, "tmp", "sheet.jsonl");
    writeFileSync(
      sheetFile,
      JSON.stringify({ spreadsheetId: "verify", tab: "Sheet1", version: 1, updatedBy: "verify" })
    );
    convex(["import", "--table", "sheetSettings", "--replace", "-y", sheetFile]);
    try {
      await pull.click();
      await page
        .getByText("Máy chủ chưa cấu hình Google Service Account.")
        .waitFor({ timeout: 20_000 });
      await shot(page, "pull-without-service-account");
    } finally {
      writeFileSync(sheetFile, "");
      convex(["import", "--table", "sheetSettings", "--replace", "-y", sheetFile]);
    }
    return { steps, remaining: left.length };
  } finally {
    await browser.close();
  }
}

const JOURNEYS: Record<string, (dir: string) => Promise<unknown>> = {
  "members-table": driveMembersTable,
  parity: driveParity,
  motion: driveMotion,
  auth: driveAuth,
  face: driveFace,
  "face-auto": driveFaceAuto,
  settings: driveSettings,
};

async function drive(journey: string) {
  const run = JOURNEYS[journey];
  if (!run) {
    throw new Error(`unknown journey "${journey}"; known: ${Object.keys(JOURNEYS).join(", ")}`);
  }
  const dir = join(EVIDENCE, `${new Date().toISOString().replace(/[:.]/g, "-")}-${journey}`);
  mkdirSync(dir, { recursive: true });
  try {
    const result = await run(dir);
    writeFileSync(join(dir, "result.json"), JSON.stringify({ journey, ok: true, result }, null, 2));
    console.log(`PASS ${journey} evidence=${dir}`);
  } catch (err) {
    writeFileSync(
      join(dir, "result.json"),
      JSON.stringify({ journey, ok: false, error: String(err) }, null, 2)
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
  else if (cmd === "compare") await compare(arg, process.argv[4]);
  else {
    throw new Error(
      "usage: verify.ts <launch [--fresh] | doctor | drive <journey> | compare <dir> <dir> | cleanup [--wipe-db]>"
    );
  }
} catch (err) {
  console.error(String(err instanceof Error ? err.message : err));
  process.exit(1);
}
