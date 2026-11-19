import { describe, expect, test } from "vite-plus/test";

import { clubDate, sheetHeaderDate } from "../../shared/clubDate";
import { RuleError } from "../../shared/errors";
import {
  attendanceCell,
  columnName,
  columnNumber,
  dateColumn,
  headerIsDate,
  parseSpreadsheetId,
  personPlan,
  personRow,
  previewGrid,
  sheetPeople,
  type SheetLayout,
} from "./grid";

const layout: SheetLayout = {
  nameColumn: 1,
  idColumn: 2,
  personStartRow: 6,
  dateHeaderRow: 5,
  dateStartColumn: 3,
};

// Rows 1-4 are the club's title block; row 5 holds dates from column C; people start at row 6.
const grid = [
  ["Taekwondo UIT"],
  [],
  [],
  [],
  ["Họ và tên", "MSSV", "20/10/2026", "23/10/2026", ""],
  ["Nguyễn Văn An", "22520001", "1", ""],
  ["Trần Thị Bình", "22520002", "", "1"],
];

/** The message key and values a rule violation hands to the client. */
const ruleOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof RuleError) return error.detail;
    throw error;
  }
  return undefined;
};

test("column names round-trip through A1 letters", () => {
  expect([1, 26, 27, 52, 703].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "AAA"]);
  expect(["A", "Z", "AA", "AZ", "AAA"].map(columnNumber)).toEqual([1, 26, 27, 52, 703]);
});

test("club date is the UTC+7 calendar day and renders as the Sheet header", () => {
  expect(clubDate(Date.UTC(2026, 9, 30, 16, 59))).toBe("2026-10-30");
  expect(clubDate(Date.UTC(2026, 9, 30, 17, 0))).toBe("2026-10-31");
  expect(sheetHeaderDate("2026-10-31")).toBe("31/10/2026");
});

describe("date headers", () => {
  test("match DD/MM, DD/MM/YYYY and ISO forms of the same day only", () => {
    expect(headerIsDate("23/10", "23/10/2026")).toBe(true);
    expect(headerIsDate("Buổi 23-10-2026", "23/10/2026")).toBe(true);
    expect(headerIsDate("2026-10-23", "23/10/2026")).toBe(true);
    expect(headerIsDate("23/10/2025", "23/10/2026")).toBe(false);
    expect(headerIsDate("123/10", "23/10/2026")).toBe(false);
  });

  test("finds an existing column for today", () => {
    expect(dateColumn(grid, layout, "23/10/2026")).toEqual({ column: 4, exists: true });
  });

  test("inserts a missing day right after the last date column", () => {
    expect(dateColumn(grid, layout, "27/10/2026")).toEqual({ column: 5, exists: false });
  });

  test("refuses to guess when the header row has no dates", () => {
    const blank = [[], [], [], [], ["Họ và tên", "MSSV", "Ghi chú"]];
    expect(ruleOf(() => dateColumn(blank, layout, "27/10/2026"))).toEqual({
      key: "errors.sheet.no_date_column",
      values: { row: 5, column: "C" },
    });
  });

  test("refuses duplicate columns for the same day", () => {
    const dup = [[], [], [], [], ["", "", "23/10", "23/10/2026"]];
    expect(ruleOf(() => dateColumn(dup, layout, "23/10/2026"))).toEqual({
      key: "errors.sheet.multiple_date_columns",
      values: { date: "23/10/2026" },
    });
  });
});

describe("attendance cell", () => {
  test("writes into an empty cell, reports an existing 1, and never overwrites anything else", () => {
    expect(attendanceCell("", "E6")).toEqual({ result: "new" });
    expect(attendanceCell(" 1 ", "E6")).toEqual({ result: "already" });
    expect(ruleOf(() => attendanceCell("P", "E6"))).toEqual({
      key: "errors.sheet.cell_occupied",
      values: { address: "E6" },
    });
  });

  test("finds the member's row and rejects unknown or duplicated MSSV", () => {
    expect(personRow(grid, layout, "22520002")).toBe(7);
    expect(ruleOf(() => personRow(grid, layout, "99999999"))).toEqual({
      key: "errors.sheet.student_missing",
      values: { studentId: "99999999" },
    });
    expect(ruleOf(() => personRow([...grid, ["Copy", "22520001"]], layout, "22520001"))).toEqual({
      key: "errors.sheet.duplicate_student",
      values: { studentId: "22520001" },
    });
  });
});

describe("adding a member to the Sheet", () => {
  test("plans the next empty row for a new MSSV", () => {
    expect(personPlan(grid, layout, "22520003", "Lê Văn Cường")).toEqual({ state: "new", row: 8 });
  });

  test("accepts an existing row whose name matches ignoring accents and case", () => {
    expect(personPlan(grid, layout, "22520001", "nguyen van an")).toEqual({
      state: "already",
      row: 6,
    });
  });

  test("refuses an MSSV that belongs to someone else", () => {
    expect(ruleOf(() => personPlan(grid, layout, "22520001", "Phạm Dũng"))).toEqual({
      key: "errors.sheet.student_belongs_to",
      values: { studentId: "22520001", owner: "Nguyễn Văn An" },
    });
  });
});

describe("sheet preview", () => {
  test("summarizes a tab in the club layout", () => {
    expect(previewGrid(grid, layout)).toMatchObject({
      peopleCount: 2,
      lastPersonRow: 7,
      dateHeaders: 2,
    });
  });

  test("rejects a half-filled person row", () => {
    expect(ruleOf(() => previewGrid([...grid, ["Không MSSV"]], layout))).toEqual({
      key: "errors.sheet.row_incomplete",
      values: { row: 8 },
    });
  });

  test("accepts a spreadsheet URL or a bare id", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(parseSpreadsheetId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(parseSpreadsheetId(`https://docs.google.com/spreadsheets/u/1/d/${id}/edit?gid=0`)).toBe(
      id
    );
    expect(parseSpreadsheetId(id)).toBe(id);
    expect(() => parseSpreadsheetId("https://example.com/x")).toThrow();
  });
});

describe("sheetPeople", () => {
  test("lists each person's MSSV and name in row order, skipping incomplete rows", () => {
    const withGaps = [...grid, ["", ""], ["Chỉ Có Tên", ""], ["  Lê Văn Cường ", " 22520003 "]];
    expect(sheetPeople(withGaps, layout)).toEqual([
      { studentId: "22520001", name: "Nguyễn Văn An" },
      { studentId: "22520002", name: "Trần Thị Bình" },
      { studentId: "22520003", name: "Lê Văn Cường" },
    ]);
  });
});
