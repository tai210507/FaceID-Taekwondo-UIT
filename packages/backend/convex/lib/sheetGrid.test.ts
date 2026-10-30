import { describe, expect, test } from "vite-plus/test";

import { clubDate, sheetHeaderDate } from "./clubDate";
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
  type SheetLayout,
} from "./sheetGrid";

const layout: SheetLayout = {
  nameColumn: 1,
  idColumn: 2,
  personStartRow: 6,
  dateHeaderRow: 5,
  dateStartColumn: 3,
};

// Rows 1-4 are the club's title block; row 5 holds dates from column C; people start at row 6.
const grid = [
  ["CLB Taekwondo UIT"],
  [],
  [],
  [],
  ["Họ tên", "MSSV", "20/10/2026", "23/10/2026", ""],
  ["Nguyễn Văn An", "22520001", "1", ""],
  ["Trần Thị Bình", "22520002", "", "1"],
];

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
    const blank = [[], [], [], [], ["Họ tên", "MSSV", "Ghi chú"]];
    expect(() => dateColumn(blank, layout, "27/10/2026")).toThrow(/chưa có cột ngày/);
  });

  test("refuses duplicate columns for the same day", () => {
    const dup = [[], [], [], [], ["", "", "23/10", "23/10/2026"]];
    expect(() => dateColumn(dup, layout, "23/10/2026")).toThrow(/nhiều cột ngày/);
  });
});

describe("attendance cell", () => {
  test("writes into an empty cell, reports an existing 1, and never overwrites anything else", () => {
    expect(attendanceCell("", "E6")).toEqual({ result: "new" });
    expect(attendanceCell(" 1 ", "E6")).toEqual({ result: "already" });
    expect(() => attendanceCell("P", "E6")).toThrow(/không ghi đè/);
  });

  test("finds the member's row and rejects unknown or duplicated MSSV", () => {
    expect(personRow(grid, layout, "22520002")).toBe(7);
    expect(() => personRow(grid, layout, "99999999")).toThrow(/chưa có trong Sheet/);
    expect(() => personRow([...grid, ["Copy", "22520001"]], layout, "22520001")).toThrow(
      /bị trùng/,
    );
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
    expect(() => personPlan(grid, layout, "22520001", "Phạm Dũng")).toThrow(/thuộc về/);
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
    expect(() => previewGrid([...grid, ["Không MSSV"]], layout)).toThrow(/Dòng 8/);
  });

  test("accepts a spreadsheet URL or a bare id", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(parseSpreadsheetId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(parseSpreadsheetId(id)).toBe(id);
    expect(() => parseSpreadsheetId("https://example.com/x")).toThrow();
  });
});
