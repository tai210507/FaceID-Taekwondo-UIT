import { RuleError } from "../../shared/errors";
import { columnName, columnNumber, dateColumn, type Grid, type SheetLayout } from "../domain/grid";
import { sheetsApi } from "./client";

// Env (set with `convex env set`), each optional:
//   SHEET_NAME_COLUMN, SHEET_ID_COLUMN, SHEET_PERSON_START_ROW, SHEET_DATE_HEADER_ROW, SHEET_DATE_START_COLUMN

export function sheetLayout(): SheetLayout {
  const env = (name: string, fallback: string) => process.env[name] || fallback;
  return {
    nameColumn: columnNumber(env("SHEET_NAME_COLUMN", "A")),
    idColumn: columnNumber(env("SHEET_ID_COLUMN", "B")),
    personStartRow: Number(env("SHEET_PERSON_START_ROW", "6")),
    dateHeaderRow: Number(env("SHEET_DATE_HEADER_ROW", "5")),
    dateStartColumn: columnNumber(env("SHEET_DATE_START_COLUMN", "C")),
  };
}

const quoteTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

export interface Tab {
  spreadsheetId: string;
  tab: string;
  sheetId: number;
  columnCount: number;
  rowCount: number;
}

export async function openTab(spreadsheetId: string, tab: string): Promise<Tab> {
  const meta = await sheetsApi<{
    sheets?: {
      properties: {
        title: string;
        sheetId: number;
        gridProperties: { columnCount: number; rowCount: number };
      };
    }[];
  }>(
    "GET",
    `${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(title,sheetId,gridProperties(columnCount,rowCount)))`
  );
  const found = meta.sheets?.map((s) => s.properties).find((p) => p.title === tab);
  if (!found) throw new RuleError("errors.sheet.tab_not_found", { tab });
  return { spreadsheetId, tab, sheetId: found.sheetId, ...found.gridProperties };
}

export async function readGrid(t: Tab): Promise<Grid> {
  const range = encodeURIComponent(`${quoteTab(t.tab)}!A1:ZZZ`);
  const data = await sheetsApi<{ values?: string[][] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values/${range}?valueRenderOption=FORMATTED_VALUE`
  );
  return data.values ?? [];
}

// The attendance fast path reads only the MSSV column and the date header row, not the whole history.
export async function readAttendanceGrid(t: Tab, l: SheetLayout): Promise<Grid> {
  const id = columnName(l.idColumn);
  const ranges = [
    `${quoteTab(t.tab)}!${id}${l.personStartRow}:${id}`,
    `${quoteTab(t.tab)}!${columnName(l.dateStartColumn)}${l.dateHeaderRow}:ZZZ${l.dateHeaderRow}`,
  ];
  const data = await sheetsApi<{ valueRanges?: { values?: string[][] }[] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values:batchGet?${ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&")}&valueRenderOption=FORMATTED_VALUE`
  );
  const ids = data.valueRanges?.[0]?.values ?? [];
  const header = data.valueRanges?.[1]?.values?.[0] ?? [];
  const grid: string[][] = Array.from(
    { length: Math.max(l.dateHeaderRow, l.personStartRow - 1 + ids.length) },
    () => []
  );
  ids.forEach((row, i) => (grid[l.personStartRow - 1 + i]![l.idColumn - 1] = String(row[0] ?? "")));
  header.forEach(
    (value, j) => (grid[l.dateHeaderRow - 1]![l.dateStartColumn - 1 + j] = String(value ?? ""))
  );
  return grid;
}

export async function readCell(t: Tab, address: string): Promise<string> {
  const data = await sheetsApi<{ values?: string[][] }>(
    "GET",
    `${encodeURIComponent(t.spreadsheetId)}/values/${encodeURIComponent(`${quoteTab(t.tab)}!${address}`)}?valueRenderOption=FORMULA`
  );
  return String(data.values?.[0]?.[0] ?? "");
}

export async function writeCells(t: Tab, cells: { address: string; value: string | number }[]) {
  await sheetsApi("POST", `${encodeURIComponent(t.spreadsheetId)}/values:batchUpdate`, {
    valueInputOption: "RAW",
    data: cells.map(({ address, value }) => ({
      range: `${quoteTab(t.tab)}!${address}`,
      majorDimension: "ROWS",
      values: [[value]],
    })),
  });
}

/** Grows the tab so `row` exists. */
export async function ensureRow(t: Tab, row: number) {
  if (row <= t.rowCount) return;
  await sheetsApi("POST", `${encodeURIComponent(t.spreadsheetId)}:batchUpdate`, {
    requests: [
      { appendDimension: { sheetId: t.sheetId, dimension: "ROWS", length: row - t.rowCount } },
    ],
  });
}

/** Finds the column for a DD/MM/YYYY day, inserting it after the last date column when missing. */
export async function ensureDateColumn(
  t: Tab,
  l: SheetLayout,
  date: string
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
  await sheetsApi("POST", `${encodeURIComponent(t.spreadsheetId)}:batchUpdate`, {
    requests: [request],
  });
  await writeCells(t, [{ address: `${columnName(c)}${l.dateHeaderRow}`, value: date }]);
  const updated = await readAttendanceGrid(t, l);
  const verified = dateColumn(updated, l, date);
  if (!verified.exists || verified.column !== c)
    throw new RuleError("errors.sheet.date_column_mismatch");
  return { column: c, grid: updated };
}
