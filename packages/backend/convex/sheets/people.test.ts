import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";

import { backend, signedInAs } from "../../test/backend";
import { api } from "../_generated/api";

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

afterEach(() => vi.unstubAllGlobals());

/** A fake Google whose tab holds the club's title block, a date header, and three people rows. */
function fakeGoogle() {
  const grid = [
    ["Taekwondo UIT"],
    [],
    [],
    [],
    ["Họ và tên", "MSSV", "20/10/2026"],
    ["Nguyễn Văn An", "22520001", "1"],
    ["Trần Thị Bình", "22520002"],
    ["Chỉ Có Tên", ""],
  ];

  const replies: [string, unknown][] = [
    ["https://oauth2.googleapis.com/token", { access_token: "token", expires_in: 3600 }],
    ["?fields=sheets", { sheets: [{ properties: { title: "Sheet1", sheetId: 0 } }] }],
    ["FORMATTED_VALUE", { values: grid }],
  ];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      const reply = replies.find(([part]) => url.includes(part));

      return reply
        ? new Response(JSON.stringify(reply[1]))
        : new Response(`unexpected ${url}`, { status: 404 });
    })
  );
}

async function connectedSheet() {
  const t = backend();
  await t.run((ctx) =>
    ctx.db.insert("sheetSettings", {
      spreadsheetId: "sheet",
      tab: "Sheet1",
      version: 1,
      updatedBy: "u",
    })
  );
  return t;
}

test("a manager gets everyone listed in the connected Sheet", async () => {
  fakeGoogle();
  const manager = await signedInAs(await connectedSheet(), "manager");

  expect(await manager.action(api.sheets.actions.people, {})).toEqual([
    { studentId: "22520001", name: "Nguyễn Văn An" },
    { studentId: "22520002", name: "Trần Thị Bình" },
  ]);
});

test("attendance staff cannot list the Sheet", async () => {
  fakeGoogle();
  const staff = await signedInAs(await connectedSheet(), "attendance");

  await expect(staff.action(api.sheets.actions.people, {})).rejects.toThrow();
});
