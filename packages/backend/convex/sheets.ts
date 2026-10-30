import { ConvexError, v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
  action,
  type ActionCtx,
} from "./_generated/server";
import { sheetHeaderDate } from "./lib/clubDate";
import {
  SheetRuleError,
  attendanceCell,
  columnName,
  columnNumber,
  dateColumn,
  parseSpreadsheetId,
  parseTab,
  personPlan,
  personRow,
  previewGrid,
  type Grid,
  type SheetLayout,
} from "./lib/sheetGrid";
import { requireStaff, type Staff } from "./staff";

// Network shell around lib/sheetGrid.ts. Env (set with `convex env set`):
//   GOOGLE_SERVICE_ACCOUNT_JSON_B64  base64 of the service account JSON (same secret the legacy gateway used)
//   SHEET_NAME_COLUMN, SHEET_ID_COLUMN, SHEET_PERSON_START_ROW, SHEET_DATE_HEADER_ROW, SHEET_DATE_START_COLUMN

const LOCK_MS = 70_000;
const MAX_ATTEMPTS = 5;

class RetryableError extends Error {}
// Another device holds the lease. Not a failure: retry soon without spending an attempt.
class SheetBusy extends RetryableError {}

function layout(): SheetLayout {
  const env = (name: string, fallback: string) => process.env[name] || fallback;
  return {
    nameColumn: columnNumber(env("SHEET_NAME_COLUMN", "A")),
    idColumn: columnNumber(env("SHEET_ID_COLUMN", "B")),
    personStartRow: Number(env("SHEET_PERSON_START_ROW", "6")),
    dateHeaderRow: Number(env("SHEET_DATE_HEADER_ROW", "5")),
    dateStartColumn: columnNumber(env("SHEET_DATE_START_COLUMN", "C")),
  };
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

let cachedToken: { value: string; expiresAt: number } | null = null;

async function googleToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64;
  if (!raw) throw new SheetRuleError("Máy chủ chưa cấu hình Google Service Account.");
  let credential: { client_email?: string; private_key?: string };
  try {
    credential = JSON.parse(atob(raw));
  } catch {
    throw new SheetRuleError("Google Service Account trên máy chủ bị lỗi định dạng.");
  }
  if (!credential.client_email || !credential.private_key)
    throw new SheetRuleError("Google Service Account thiếu trường bắt buộc.");
  const der = Uint8Array.from(
    atob(credential.private_key.replace(/-----[A-Z ]+-----|\s/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const encode = (o: object) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: credential.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3000,
  })}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)),
  );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64url(signature)}`,
    }),
  });
  if (!response.ok)
    throw new RetryableError(`Không lấy được Google access token (HTTP ${response.status}).`);
  const token = (await response.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    value: token.access_token,
    expiresAt: Date.now() + Math.min((token.expires_in ?? 3600) - 90, 3300) * 1000,
  };
  return token.access_token;
}

async function sheets<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await googleToken()}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) cachedToken = null;
  if (!response.ok) {
    const message = `Google Sheets HTTP ${response.status}: ${(await response.text()).slice(0, 170)}`;
    throw response.status === 429 || response.status >= 500
      ? new RetryableError(message)
      : new SheetRuleError(message);
  }
  return (await response.json()) as T;
}

const quoteTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

interface Tab {
  spreadsheetId: string;
  tab: string;
  sheetId: number;
  columnCount: number;
  rowCount: number;
}

async function openTab(spreadsheetId: string, tab: string): Promise<Tab> {
  const meta = await sheets<{
    sheets?: {
      properties: {
        title: string;
        sheetId: number;
        gridProperties: { columnCount: number; rowCount: number };
      };
    }[];
  }>(
    "GET",
    `${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(title,sheetId,gridProperties(columnCount,rowCount)))`,
  );
  const found = meta.sheets?.map((s) => s.properties).find((p) => p.title === tab);
  if (!found) throw new SheetRuleError(`Không tìm thấy tab "${tab}" trên Sheet này.`);
  return { spreadsheetId, tab, sheetId: found.sheetId, ...found.gridProperties };
}

async function readGrid(t: Tab): Promise<Grid> {
  const range = encodeURIComponent(`${quoteTab(t.tab)}!A1:ZZZ`);
  const data = await sheets<{ values?: string[][] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values/${range}?valueRenderOption=FORMATTED_VALUE`,
  );
  return data.values ?? [];
}

// The attendance fast path reads only the MSSV column and the date header row, not the whole history.
async function readAttendanceGrid(t: Tab, l: SheetLayout): Promise<Grid> {
  const id = columnName(l.idColumn);
  const ranges = [
    `${quoteTab(t.tab)}!${id}${l.personStartRow}:${id}`,
    `${quoteTab(t.tab)}!${columnName(l.dateStartColumn)}${l.dateHeaderRow}:ZZZ${l.dateHeaderRow}`,
  ];
  const data = await sheets<{ valueRanges?: { values?: string[][] }[] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values:batchGet?${ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&")}&valueRenderOption=FORMATTED_VALUE`,
  );
  const ids = data.valueRanges?.[0]?.values ?? [];
  const header = data.valueRanges?.[1]?.values?.[0] ?? [];
  const grid: string[][] = Array.from(
    { length: Math.max(l.dateHeaderRow, l.personStartRow - 1 + ids.length) },
    () => [],
  );
  ids.forEach((row, i) => (grid[l.personStartRow - 1 + i]![l.idColumn - 1] = String(row[0] ?? "")));
  header.forEach(
    (value, j) => (grid[l.dateHeaderRow - 1]![l.dateStartColumn - 1 + j] = String(value ?? "")),
  );
  return grid;
}

async function readCell(t: Tab, address: string): Promise<string> {
  const data = await sheets<{ values?: string[][] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values/${encodeURIComponent(`${quoteTab(t.tab)}!${address}`)}?valueRenderOption=FORMULA`,
  );
  return String(data.values?.[0]?.[0] ?? "");
}

async function writeCells(t: Tab, cells: { address: string; value: string | number }[]) {
  await sheets("POST", `${encodeURIComponent(t.spreadsheetId)}/values:batchUpdate`, {
    valueInputOption: "RAW",
    data: cells.map(({ address, value }) => ({
      range: `${quoteTab(t.tab)}!${address}`,
      majorDimension: "ROWS",
      values: [[value]],
    })),
  });
}

async function ensureDateColumn(
  t: Tab,
  l: SheetLayout,
  date: string,
): Promise<{ column: number; grid: Grid }> {
  const grid = await readAttendanceGrid(t, l);
  const found = dateColumn(grid, l, date);
  if (found.exists) return { column: found.column, grid };
  const c = found.column;
  const request =
    c > t.columnCount
      ? { appendDimension: { sheetId: t.sheetId, dimension: "COLUMNS", length: c - t.columnCount } }
      : {
          insertDimension: {
            range: { sheetId: t.sheetId, dimension: "COLUMNS", startIndex: c - 1, endIndex: c },
            inheritFromBefore: true,
          },
        };
  await sheets("POST", `${encodeURIComponent(t.spreadsheetId)}:batchUpdate`, {
    requests: [request],
  });
  await writeCells(t, [{ address: `${columnName(c)}${l.dateHeaderRow}`, value: date }]);
  const updated = await readAttendanceGrid(t, l);
  const verified = dateColumn(updated, l, date);
  if (!verified.exists || verified.column !== c)
    throw new SheetRuleError("Đã thêm cột ngày nhưng kiểm tra tiêu đề không khớp.");
  return { column: c, grid: updated };
}

async function withSheetLock<T>(ctx: ActionCtx, run: () => Promise<T>): Promise<T> {
  const owner = crypto.randomUUID();
  if (!(await ctx.runMutation(internal.sheets.takeLock, { owner })))
    throw new SheetBusy("Google Sheet đang bận, thử lại sau vài giây.");
  try {
    return await run();
  } finally {
    await ctx.runMutation(internal.sheets.freeLock, { owner });
  }
}

async function configuredSheet(ctx: ActionCtx): Promise<Doc<"sheetSettings">> {
  const settings = await ctx.runQuery(internal.sheets.settings, {});
  if (!settings)
    throw new SheetRuleError("Chưa cấu hình Google Sheet. Quản lý cần chọn Sheet trong Cài đặt.");
  return settings;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const writeAttendance = internalAction({
  args: { id: v.id("attendance") },
  handler: async (ctx, { id }: { id: Id<"attendance"> }) => {
    const row = await ctx.runQuery(internal.attendance.get, { id });
    if (!row || row.sheet.status !== "pending") return;
    let attempts = row.sheet.attempts;
    try {
      const settings = await configuredSheet(ctx);
      const l = layout();
      const header = sheetHeaderDate(row.date);
      const outcome = await withSheetLock(ctx, async () => {
        const t = await openTab(settings.spreadsheetId, settings.tab);
        const { column, grid } = await ensureDateColumn(t, l, header);
        const address = `${columnName(column)}${personRow(grid, l, row.studentId)}`;
        const { result } = attendanceCell(await readCell(t, address), address);
        if (result === "new") await writeCells(t, [{ address, value: 1 }]);
        return {
          status: result === "new" ? ("written" as const) : ("already" as const),
          cell: address,
        };
      });
      await ctx.runMutation(internal.attendance.setSheetStatus, { id, sheet: outcome });
    } catch (error) {
      if (error instanceof SheetBusy) {
        await ctx.scheduler.runAfter(1000 + Math.random() * 2000, internal.sheets.writeAttendance, {
          id,
        });
        return;
      }
      attempts++;
      const retry = error instanceof RetryableError && attempts < MAX_ATTEMPTS;
      await ctx.runMutation(internal.attendance.setSheetStatus, {
        id,
        sheet: retry
          ? { status: "pending", attempts, lastError: describe(error) }
          : { status: "failed", error: describe(error) },
      });
      if (retry)
        await ctx.scheduler.runAfter(attempts * 15_000, internal.sheets.writeAttendance, { id });
      else if (!(error instanceof SheetRuleError) && !(error instanceof RetryableError))
        throw error;
    }
  },
});

/** Turns domain errors into messages the client can show; anything else stays a server error. */
async function userFacing<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SheetRuleError || error instanceof RetryableError)
      throw new ConvexError(error.message);
    throw error;
  }
}

async function sha256(text: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type SheetTarget = {
  spreadsheetId: string;
  tab: string;
  peopleCount: number;
  lastPersonRow: number;
  dateHeaders: number;
  fingerprint: string;
};
type SavedSheet = { spreadsheetId: string; tab: string; version: number };

async function previewTab(spreadsheetId: string, tab: string): Promise<SheetTarget> {
  const preview = previewGrid(await readGrid(await openTab(spreadsheetId, tab)), layout());
  return {
    spreadsheetId,
    tab,
    peopleCount: preview.peopleCount,
    lastPersonRow: preview.lastPersonRow,
    dateHeaders: preview.dateHeaders,
    fingerprint: await sha256(JSON.stringify([spreadsheetId, tab, preview.fingerprintSource])),
  };
}

export const current = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const settings = await ctx.db.query("sheetSettings").first();
    return (
      settings && {
        spreadsheetId: settings.spreadsheetId,
        tab: settings.tab,
        version: settings.version,
      }
    );
  },
});

/** Read-only connection test; takes no lock so it never blocks attendance. */
export const check = action({
  args: {},
  handler: (ctx) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.check, { role: "attendance" });
      const settings = await configuredSheet(ctx);
      const t = await openTab(settings.spreadsheetId, settings.tab);
      const grid = await readAttendanceGrid(t, layout());
      return { tab: t.tab, rows: grid.length };
    }),
});

export const preview = action({
  args: { link: v.string(), tab: v.string() },
  handler: (ctx, args): Promise<SheetTarget & { expectedVersion: number }> =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.check, { role: "manager" });
      const [target, settings] = await Promise.all([
        previewTab(parseSpreadsheetId(args.link), parseTab(args.tab)),
        ctx.runQuery(internal.sheets.settings, {}),
      ]);
      return { ...target, expectedVersion: settings?.version ?? 0 };
    }),
});

export const switchSheet = action({
  args: { link: v.string(), tab: v.string(), fingerprint: v.string(), expectedVersion: v.number() },
  handler: (ctx, args): Promise<SavedSheet> =>
    userFacing(async () => {
      const staff: Staff = await ctx.runQuery(internal.staff.check, { role: "manager" });
      const spreadsheetId = parseSpreadsheetId(args.link);
      const tab = parseTab(args.tab);
      return await withSheetLock(ctx, async () => {
        const target = await previewTab(spreadsheetId, tab);
        if (target.fingerprint !== args.fingerprint)
          throw new SheetRuleError("Sheet đã thay đổi từ lúc kiểm tra. Hãy bấm Kiểm tra lại.");
        const saved: SavedSheet = await ctx.runMutation(internal.sheets.saveSettings, {
          spreadsheetId,
          tab,
          expectedVersion: args.expectedVersion,
          updatedBy: staff.userId,
        });
        return saved;
      });
    }),
});

export const planPerson = action({
  args: { studentId: v.string(), name: v.string() },
  handler: (ctx, { studentId, name }) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.check, { role: "manager" });
      const settings = await configuredSheet(ctx);
      return personPlan(
        await readGrid(await openTab(settings.spreadsheetId, settings.tab)),
        layout(),
        studentId,
        name,
      );
    }),
});

export const addPerson = action({
  args: { studentId: v.string(), name: v.string(), expectedRow: v.number() },
  handler: (ctx, { studentId, name, expectedRow }) =>
    userFacing(async () => {
      await ctx.runQuery(internal.staff.check, { role: "manager" });
      const settings = await configuredSheet(ctx);
      const l = layout();
      return await withSheetLock(ctx, async () => {
        const t = await openTab(settings.spreadsheetId, settings.tab);
        const plan = personPlan(await readGrid(t), l, studentId, name);
        if (plan.state === "already") return plan;
        if (plan.row !== expectedRow)
          throw new SheetRuleError("Sheet đã thay đổi từ lúc xác nhận. Hãy thử lại.");
        if (plan.row > t.rowCount)
          await sheets("POST", `${encodeURIComponent(t.spreadsheetId)}:batchUpdate`, {
            requests: [
              {
                appendDimension: {
                  sheetId: t.sheetId,
                  dimension: "ROWS",
                  length: plan.row - t.rowCount,
                },
              },
            ],
          });
        await writeCells(t, [
          { address: `${columnName(l.nameColumn)}${plan.row}`, value: name },
          { address: `${columnName(l.idColumn)}${plan.row}`, value: studentId },
        ]);
        return { state: "added" as const, row: plan.row };
      });
    }),
});

export const settings = internalQuery({
  args: {},
  handler: (ctx) => ctx.db.query("sheetSettings").first(),
});

export const saveSettings = internalMutation({
  args: {
    spreadsheetId: v.string(),
    tab: v.string(),
    expectedVersion: v.number(),
    updatedBy: v.string(),
  },
  handler: async (ctx, { spreadsheetId, tab, expectedVersion, updatedBy }): Promise<SavedSheet> => {
    const settings = await ctx.db.query("sheetSettings").first();
    if ((settings?.version ?? 0) !== expectedVersion)
      throw new ConvexError("Một quản lý khác đã đổi Sheet. Hãy kiểm tra lại trước khi lưu.");
    if (settings?.spreadsheetId === spreadsheetId && settings.tab === tab)
      return { spreadsheetId, tab, version: settings.version };
    const version = expectedVersion + 1;
    if (settings) await ctx.db.patch(settings._id, { spreadsheetId, tab, version, updatedBy });
    else await ctx.db.insert("sheetSettings", { spreadsheetId, tab, version, updatedBy });
    return { spreadsheetId, tab, version };
  },
});

export const takeLock = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const now = Date.now();
    const lock = await ctx.db.query("sheetLock").first();
    if (lock && lock.lockedUntil > now && lock.owner !== owner) return false;
    if (lock) await ctx.db.patch(lock._id, { owner, lockedUntil: now + LOCK_MS });
    else await ctx.db.insert("sheetLock", { owner, lockedUntil: now + LOCK_MS });
    return true;
  },
});

export const freeLock = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const lock = await ctx.db.query("sheetLock").first();
    if (lock?.owner === owner) await ctx.db.patch(lock._id, { lockedUntil: 0 });
  },
});
