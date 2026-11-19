import { STUDENT_ID } from "../../members/domain/enrollment";
import { RuleError } from "../../shared/errors";

// Pure rules for the club's attendance Sheet, ported from the legacy faceid-gateway Edge Function.
// Layout: name in one column, MSSV in another, people from `personStartRow`, DD/MM/YYYY headers in
// `dateHeaderRow` from `dateStartColumn`. All row and column numbers here are 1-based, like A1 notation.

export interface SheetLayout {
  nameColumn: number;
  idColumn: number;
  personStartRow: number;
  dateHeaderRow: number;
  dateStartColumn: number;
}

export type Grid = readonly (readonly string[])[];

export function columnName(column: number): string {
  let rest = column;
  let s = "";

  while (rest > 0) {
    rest--;
    s = String.fromCharCode(65 + (rest % 26)) + s;
    rest = Math.floor(rest / 26);
  }

  return s;
}

export function columnNumber(name: string): number {
  let n = 0;
  for (const c of name.toUpperCase()) {
    if (c < "A" || c > "Z") throw new RuleError("errors.sheet.invalid_column", { name });
    n = n * 26 + c.charCodeAt(0) - 64;
  }
  return n;
}

const DATE_LIKE = /(?:\d{1,2}[/.-]\d{1,2}|\d{4}[/.-]\d{1,2})/;

/** True when a header cell names the given DD/MM/YYYY day, in DD/MM, DD/MM/YYYY, or YYYY-MM-DD form. */
export function headerIsDate(value: string, ddmmyyyy: string): boolean {
  const [dd, mm, yyyy] = ddmmyyyy.split("/").map(Number);
  const iso = /(?:^|[^\d])(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/g;
  const dmy = /(?:^|[^\d])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?(?!\d)/g;

  for (const m of value.matchAll(iso)) {
    if (+m[1]! === yyyy && +m[2]! === mm && +m[3]! === dd) return true;
  }

  for (const m of value.matchAll(dmy)) {
    if (+m[1]! === dd && +m[2]! === mm && (!m[3] || +m[3] === yyyy)) return true;
  }

  return false;
}

const cell = (grid: Grid, row: number, column: number) =>
  String(grid[row - 1]?.[column - 1] ?? "").trim();

export function rowsWithId(grid: Grid, layout: SheetLayout, studentId: string): number[] {
  const rows: number[] = [];

  for (let r = layout.personStartRow; r <= grid.length; r++) {
    if (cell(grid, r, layout.idColumn) === studentId) rows.push(r);
  }

  return rows;
}

export function personRow(grid: Grid, layout: SheetLayout, studentId: string): number {
  const rows = rowsWithId(grid, layout, studentId);
  if (rows.length === 0) throw new RuleError("errors.sheet.student_missing", { studentId });
  if (rows.length > 1) throw new RuleError("errors.sheet.duplicate_student", { studentId });
  return rows[0]!;
}

/** Where today's column is, or where it must be inserted (right after the last date header). */
export function dateColumn(
  grid: Grid,
  layout: SheetLayout,
  ddmmyyyy: string
): { column: number; exists: boolean } {
  const header = grid[layout.dateHeaderRow - 1] ?? [];
  const matches: number[] = [];
  let lastDate = -1;

  for (let c = layout.dateStartColumn; c <= header.length; c++) {
    const value = cell(grid, layout.dateHeaderRow, c);
    if (headerIsDate(value, ddmmyyyy)) matches.push(c);
    if (DATE_LIKE.test(value)) lastDate = c;
  }

  if (matches.length > 1) {
    throw new RuleError("errors.sheet.multiple_date_columns", { date: ddmmyyyy });
  }
  if (matches.length === 1) return { column: matches[0]!, exists: true };

  // Never guess into an ambiguous header row: require at least one existing date column.
  if (lastDate === -1) {
    throw new RuleError("errors.sheet.no_date_column", {
      row: layout.dateHeaderRow,
      column: columnName(layout.dateStartColumn),
    });
  }

  return { column: lastDate + 1, exists: false };
}

export type AttendanceCell = { result: "new" | "already" };

/** The attendance cell holds 1 when present. Anything else non-empty is a human edit we must not overwrite. */
export function attendanceCell(current: string, address: string): AttendanceCell {
  const value = current.trim();
  if (value === "1") return { result: "already" };
  if (value !== "") throw new RuleError("errors.sheet.cell_occupied", { address });
  return { result: "new" };
}

const fold = (s: string) =>
  s.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").trim();

/** Whether a member needs a new Sheet row. An existing row must carry the same name (accents ignored). */
export function personPlan(
  grid: Grid,
  layout: SheetLayout,
  studentId: string,
  name: string
): { state: "already" | "new"; row: number } {
  const rows = rowsWithId(grid, layout, studentId);
  if (rows.length > 1) throw new RuleError("errors.sheet.duplicate_student", { studentId });

  if (rows.length === 1) {
    const current = cell(grid, rows[0]!, layout.nameColumn);

    if (fold(current) !== fold(name)) {
      throw new RuleError("errors.sheet.student_belongs_to", { studentId, owner: current });
    }

    return { state: "already", row: rows[0]! };
  }

  let last = layout.personStartRow - 1;

  for (let r = layout.personStartRow; r <= grid.length; r++) {
    if (grid[r - 1]?.some((v) => String(v).trim() !== "")) last = r;
  }

  return { state: "new", row: last + 1 };
}

export type SheetPerson = { studentId: string; name: string };

/** The people listed in the Sheet, in row order. Rows missing an MSSV or a name are left out. */
export function sheetPeople(grid: Grid, layout: SheetLayout): SheetPerson[] {
  const people: SheetPerson[] = [];

  for (let r = layout.personStartRow; r <= grid.length; r++) {
    const studentId = cell(grid, r, layout.idColumn);
    const name = cell(grid, r, layout.nameColumn);
    if (studentId && name) people.push({ studentId, name });
  }

  return people;
}

export interface SheetPreview {
  peopleCount: number;
  lastPersonRow: number;
  dateHeaders: number;
  /** Stable identity of headers + MSSV set; a switch must see the same fingerprint the manager previewed. */
  fingerprintSource: string;
}

/** Validates that a tab follows the club layout and summarizes it. Read-only. */
export function previewGrid(grid: Grid, layout: SheetLayout): SheetPreview {
  const header = (grid[layout.dateHeaderRow - 1] ?? [])
    .slice(layout.dateStartColumn - 1)
    .map(String);

  if (!header.some((v) => DATE_LIKE.test(v))) {
    throw new RuleError("errors.sheet.no_date_column", {
      row: layout.dateHeaderRow,
      column: columnName(layout.dateStartColumn),
    });
  }

  const ids = new Set<string>();
  let lastPersonRow = layout.personStartRow - 1;

  for (let r = layout.personStartRow; r <= grid.length; r++) {
    const id = cell(grid, r, layout.idColumn);
    const name = cell(grid, r, layout.nameColumn);

    if (!id && !name) continue;
    if (!id || !name) throw new RuleError("errors.sheet.row_incomplete", { row: r });
    if (!STUDENT_ID.test(id)) throw new RuleError("errors.sheet.invalid_student_id", { row: r });
    if (ids.has(id)) throw new RuleError("errors.sheet.student_listed_twice", { studentId: id });

    ids.add(id);

    lastPersonRow = r;
  }

  return {
    peopleCount: ids.size,
    lastPersonRow,
    dateHeaders: header.filter((v) => v.trim()).length,
    fingerprintSource: JSON.stringify({ header, ids: [...ids].sort() }),
  };
}

export function parseSpreadsheetId(input: string): string {
  const value = input.trim();
  const id =
    value.match(
      /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,150})(?:[/?#].*)?$/
    )?.[1] ?? value;

  if (!/^[A-Za-z0-9_-]{20,150}$/.test(id)) throw new RuleError("errors.sheet.invalid_link");

  return id;
}

export function parseTab(input: string): string {
  const tab = input.trim();
  const control = [...tab].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127);

  if (!tab || tab.length > 90 || control) throw new RuleError("errors.sheet.invalid_tab");

  return tab;
}
