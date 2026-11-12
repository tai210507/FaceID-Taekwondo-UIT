import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { backend, signedInAs } from "../../test/backend";
import { api } from "../_generated/api";
import { clubDate, sheetHeaderDate } from "../shared/clubDate";

const studentId = "22520001";
const member = { studentId, name: "Nguyen Van An", embeddings: [], updatedBy: "u" };

beforeAll(async () => {
  const { privateKey } = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign"]
  );

  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`;

  process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 = btoa(
    JSON.stringify({ client_email: "test@example.iam.gserviceaccount.com", private_key: pem })
  );
});

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });

/** A fake Google: token + Sheets endpoints for a tab whose B6 holds the member and C5 holds today. */
function fakeGoogle(overrides: { batchGet?: () => Reply | undefined; idColumn?: string[][] } = {}) {
  const writes: unknown[] = [];
  const fetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const reply = url.startsWith("https://oauth2.googleapis.com/token")
      ? ok({ access_token: "token", expires_in: 3600 })
      : url.includes("?fields=sheets")
        ? ok({
            sheets: [
              {
                properties: {
                  title: "Sheet1",
                  sheetId: 0,
                  gridProperties: { columnCount: 26, rowCount: 100 },
                },
              },
            ],
          })
        : url.includes("values:batchGet")
          ? (overrides.batchGet?.() ??
            ok({
              valueRanges: [
                { values: overrides.idColumn ?? [[studentId]] },
                { values: [[sheetHeaderDate(clubDate())]] },
              ],
            }))
          : url.includes("valueRenderOption=FORMULA")
            ? ok({ values: [] })
            : url.includes("values:batchUpdate")
              ? (writes.push(JSON.parse(String(init?.body))), ok({}))
              : { status: 404, body: `unexpected ${init?.method} ${url}` };
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });

  vi.stubGlobal("fetch", fetch);

  return { fetch, writes };
}

async function markToday() {
  const t = backend();

  await t.run(async (ctx) => {
    await ctx.db.insert("members", member);
    await ctx.db.insert("sheetSettings", {
      spreadsheetId: "sheet",
      tab: "Sheet1",
      version: 1,
      updatedBy: "u",
    });
  });

  const staff = await signedInAs(t, "attendance");
  const { id } = await staff.mutation(api.attendance.mutations.mark, { studentId });

  await t.finishAllScheduledFunctions(vi.runAllTimers);

  const row = await t.run((ctx) => ctx.db.get(id));

  return row!.sheet;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Sheet write through the workpool", () => {
  test("writes 1 into the member's cell for today", async () => {
    const { writes } = fakeGoogle();
    expect(await markToday()).toEqual({ status: "written", cell: "C6" });
    expect(writes).toEqual([
      {
        valueInputOption: "RAW",
        data: [{ range: "'Sheet1'!C6", majorDimension: "ROWS", values: [[1]] }],
      },
    ]);
  });

  test("retries a Google outage and then writes", async () => {
    let outages = 2;
    const { writes } = fakeGoogle({
      batchGet: () => (outages-- > 0 ? { status: 503, body: "unavailable" } : undefined),
    });
    expect(await markToday()).toEqual({ status: "written", cell: "C6" });
    expect(writes).toHaveLength(1);
  });

  test("gives every Google call a deadline and retries one that times out", async () => {
    let timeouts = 1;
    const { fetch, writes } = fakeGoogle({
      batchGet: () => {
        if (timeouts-- > 0) throw new DOMException("The operation timed out.", "TimeoutError");
        return undefined;
      },
    });
    expect(await markToday()).toEqual({ status: "written", cell: "C6" });
    expect(writes).toHaveLength(1);
    expect(fetch.mock.calls.every(([, init]) => init?.signal instanceof AbortSignal)).toBe(true);
  });

  test("fails the row after the retries run out", async () => {
    fakeGoogle({ batchGet: () => ({ status: 503, body: "unavailable" }) });
    expect(await markToday()).toEqual({
      status: "failed",
      error: { key: "errors.sheet.http", values: { status: 503, detail: '"unavailable"' } },
    });
  });

  test("fails a Sheet rule error at once, without retrying", async () => {
    const { fetch } = fakeGoogle({ idColumn: [] });
    expect(await markToday()).toEqual({
      status: "failed",
      error: { key: "errors.sheet.student_missing", values: { studentId } },
    });
    const reads = fetch.mock.calls.filter(([url]) => String(url).includes("values:batchGet"));
    expect(reads).toHaveLength(1);
  });
});
