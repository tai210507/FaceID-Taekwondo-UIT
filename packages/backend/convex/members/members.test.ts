import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { backend, signedInAs } from "../../test/backend";
import { api } from "../_generated/api";
import { clubDate, sheetHeaderDate } from "../shared/clubDate";

const an = { studentId: "22520001", name: "Nguyen Van An", embeddings: [], updatedBy: "u" };
const binh = { studentId: "22520002", name: "Tran Thi Binh", embeddings: [], updatedBy: "u" };
const sheetTarget = { spreadsheetId: "sheet", tab: "Sheet1", version: 1, updatedBy: "u" };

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

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A fake Google Sheet: `rows` start at row 6 as [name, MSSV], C5 is today, and every day cell reads `dayCell`. */
function fakeSheet(rows: string[][], dayCell = "1") {
  const writes: { data: { range: string; values: unknown[][] }[] }[] = [];
  const requests: string[] = [];
  const today = sheetHeaderDate(clubDate());
  const reply = (url: string, init?: RequestInit): unknown => {
    requests.push(`${init?.method ?? "GET"} ${url}`);
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return { access_token: "token", expires_in: 3600 };
    }
    if (url.includes("?fields=sheets")) {
      const gridProperties = { columnCount: 26, rowCount: 100 };
      return { sheets: [{ properties: { title: "Sheet1", sheetId: 0, gridProperties } }] };
    }
    if (url.includes("values:batchGet")) {
      return { valueRanges: [{ values: rows.map((r) => [r[1]]) }, { values: [[today]] }] };
    }
    if (url.includes("valueRenderOption=FORMULA")) return { values: [[dayCell]] };
    if (url.includes("valueRenderOption=FORMATTED_VALUE")) {
      return { values: [[], [], [], [], ["", "", today], ...rows] };
    }
    if (url.includes("values:batchUpdate")) {
      writes.push(JSON.parse(String(init?.body)));
      return {};
    }
    throw new Error(`unexpected ${init?.method} ${url}`);
  };
  const fetch = vi.fn(
    async (input: string | URL, init?: RequestInit) =>
      new Response(JSON.stringify(reply(String(input), init)))
  );
  vi.stubGlobal("fetch", fetch);
  const cells = () => writes.flatMap((w) => w.data.map((d) => [d.range, d.values[0]![0]]));
  return { fetch, writes, requests, cells };
}

async function setUp(withSheet: boolean) {
  const t = backend();
  await t.run(async (ctx) => {
    await ctx.db.insert("members", an);
    await ctx.db.insert("members", binh);
    if (withSheet) await ctx.db.insert("sheetSettings", sheetTarget);
  });
  return { t, manager: await signedInAs(t, "manager") };
}

const memberIds = (t: Awaited<ReturnType<typeof setUp>>["t"]) =>
  t.run(async (ctx) => (await ctx.db.query("members").collect()).map((m) => m.studentId));

describe("members.edit", () => {
  test("renames and changes the ID in the app, carrying the member's marks along", async () => {
    const { t, manager } = await setUp(false);
    await manager.mutation(api.attendance.mutations.mark, { studentId: an.studentId });

    await manager.action(api.members.actions.edit, {
      studentId: an.studentId,
      name: "  Nguyen   Van Anh ",
      newStudentId: "22529999",
    });

    const { members, marks } = await t.run(async (ctx) => ({
      members: await ctx.db.query("members").collect(),
      marks: await ctx.db.query("attendance").collect(),
    }));
    expect(members.map((m) => [m.studentId, m.name])).toContainEqual([
      "22529999",
      "Nguyen Van Anh",
    ]);
    expect(marks.map((m) => [m.studentId, m.name])).toEqual([["22529999", "Nguyen Van Anh"]]);
  });

  test("refuses an ID another member has", async () => {
    const { manager } = await setUp(false);
    await expect(
      manager.action(api.members.actions.edit, {
        studentId: an.studentId,
        name: an.name,
        newStudentId: binh.studentId,
      })
    ).rejects.toMatchObject({ data: { key: "errors.member.id_taken" } });
  });

  test("is for managers only", async () => {
    const staff = await signedInAs(backend(), "attendance");
    await expect(
      staff.action(api.members.actions.edit, {
        studentId: an.studentId,
        name: an.name,
        newStudentId: an.studentId,
      })
    ).rejects.toMatchObject({ data: { key: "errors.manager_only" } });
  });

  test("rewrites the name and ID cells of the member's Sheet row in place", async () => {
    const { cells, requests } = fakeSheet([
      [an.name, an.studentId],
      [binh.name, binh.studentId],
    ]);
    const { manager } = await setUp(true);

    await manager.action(api.members.actions.edit, {
      studentId: an.studentId,
      name: "Nguyen Van Anh",
      newStudentId: "22529999",
    });

    expect(cells()).toEqual([
      ["'Sheet1'!A6", "Nguyen Van Anh"],
      ["'Sheet1'!B6", "22529999"],
    ]);
    const structural = requests.filter((r) => r.endsWith(":batchUpdate") && !r.includes("values:"));
    expect(structural).toEqual([]);
  });

  test("refuses an ID the Sheet already lists, changing nothing", async () => {
    const { writes } = fakeSheet([
      [an.name, an.studentId],
      ["Someone Else", "22529999"],
    ]);
    const { t, manager } = await setUp(true);

    await expect(
      manager.action(api.members.actions.edit, {
        studentId: an.studentId,
        name: an.name,
        newStudentId: "22529999",
      })
    ).rejects.toMatchObject({ data: { key: "errors.sheet.id_taken" } });
    expect(writes).toEqual([]);
    expect(await memberIds(t)).toContain(an.studentId);
  });
});

describe("members.remove", () => {
  test("deletes Face IDs without touching the Sheet", async () => {
    const { fetch } = fakeSheet([[an.name, an.studentId]]);
    const { t, manager } = await setUp(true);

    await manager.mutation(api.members.mutations.remove, { studentIds: [an.studentId] });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetch).not.toHaveBeenCalled();
    expect(await memberIds(t)).toEqual([binh.studentId]);
  });
});

describe("attendance.unmark", () => {
  test("removes today's mark and clears its 1 in the Sheet, leaving the row", async () => {
    const { writes, cells } = fakeSheet([[an.name, an.studentId]]);
    const { t, manager } = await setUp(true);
    await manager.mutation(api.attendance.mutations.mark, { studentId: an.studentId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    writes.length = 0;

    await manager.mutation(api.attendance.mutations.unmark, { studentIds: [an.studentId] });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await t.run((ctx) => ctx.db.query("attendance").collect())).toEqual([]);
    expect(cells()).toEqual([["'Sheet1'!C6", ""]]);
  });

  test("leaves a cell that holds anything other than a 1", async () => {
    const { writes } = fakeSheet([[an.name, an.studentId]], "late");
    const { t, manager } = await setUp(true);
    await t.run((ctx) =>
      ctx.db.insert("attendance", {
        date: clubDate(),
        studentId: an.studentId,
        name: an.name,
        markedBy: "u",
        markedAt: 0,
        sheet: { status: "already", cell: "C6" },
      })
    );

    await manager.mutation(api.attendance.mutations.unmark, { studentIds: [an.studentId] });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(writes).toEqual([]);
  });
});

describe("members.pull", () => {
  test("copies Sheet names onto members and their marks, without writing to the Sheet", async () => {
    const { writes } = fakeSheet([
      ["Nguyen Van Anh", an.studentId],
      [binh.name, binh.studentId],
    ]);
    const { t, manager } = await setUp(true);
    await t.run((ctx) => ctx.db.insert("members", { ...an, studentId: "22520003" }));
    await manager.mutation(api.attendance.mutations.mark, { studentId: an.studentId });

    const result = await manager.action(api.members.actions.pull, {});

    expect(result).toEqual({ renamed: 1, missing: 1 });
    const { names, marks } = await t.run(async (ctx) => ({
      names: (await ctx.db.query("members").collect()).map((m) => [m.studentId, m.name]),
      marks: (await ctx.db.query("attendance").collect()).map((m) => m.name),
    }));
    expect(names).toEqual([
      [an.studentId, "Nguyen Van Anh"],
      [binh.studentId, binh.name],
      ["22520003", an.name],
    ]);
    expect(marks).toEqual(["Nguyen Van Anh"]);
    expect(writes).toEqual([]);
  });

  test("skips an MSSV the Sheet lists twice", async () => {
    fakeSheet([
      ["Nguyen Van Anh", an.studentId],
      ["Someone Else", an.studentId],
    ]);
    const { manager } = await setUp(true);

    expect(await manager.action(api.members.actions.pull, {})).toEqual({ renamed: 0, missing: 2 });
  });

  test("needs a connected Sheet", async () => {
    const { manager } = await setUp(false);
    await expect(manager.action(api.members.actions.pull, {})).rejects.toMatchObject({
      data: { key: "errors.sheet.not_configured" },
    });
  });
});
