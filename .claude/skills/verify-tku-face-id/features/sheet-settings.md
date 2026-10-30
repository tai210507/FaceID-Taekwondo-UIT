# Google Sheet settings

Each attendance mark is also written to the club's Google Sheet as `1` in today's date column on the member's row. Today's column is inserted after the last date column when it is missing, and a non-empty cell is never overwritten. On `Cài đặt`, staff can test the connection and open the Sheet. A manager can preview a different link and tab, then confirm the switch. Status: built. The live Google write path has not been verified, because the harness has no service account. Report it as `unverified (no credentials)` unless you configured one.

## Sub-features

- `sheet-write` puts `1` in the member's cell for today and marks the row `Đã ghi <cell>`. An existing `1` gives `Đã có <cell>`.
- `sheet-date` inserts today's `DD/MM/YYYY` header after the last date column.
- `sheet-guard` refuses to overwrite a cell holding anything but `1`, and refuses an MSSV that is missing or duplicated. These become `Chưa ghi` with the reason.
- `sheet-retry` retries transient failures (HTTP 429/5xx, network) up to 5 attempts, and waits without spending attempts while another device holds the lock.
- `sheet-test` (`Kiểm tra kết nối`) is read-only and takes no lock.
- `sheet-switch` (`Đổi Google Sheet`, then `Kiểm tra`, then `Xác nhận đổi`) validates the layout, then saves only if neither the Sheet nor the settings changed since the preview.

## How to get to it (user POV)

- Sidebar `Cài đặt`, card `Google Sheet`.
- The `Google Sheet` column of `Có mặt hôm nay` on `Điểm danh`.

## Driving it with Playwright

Preconditions:

- Baseline launch. On the local deployment, set `GOOGLE_SERVICE_ACCOUNT_JSON_B64` (base64 of the service account JSON) with `convex env set`. Optionally set `SHEET_NAME_COLUMN`, `SHEET_ID_COLUMN`, `SHEET_PERSON_START_ROW`, `SHEET_DATE_HEADER_ROW`, and `SHEET_DATE_START_COLUMN` (defaults `A`, `B`, `6`, `5`, `C`).
- A test spreadsheet shared with the service account as editor, laid out like the club's, with at least one `DD/MM/YYYY` header in row 5 and a row for `VERIFY-A`. Never use the club's live Sheet.

- **Switch.** As a manager, choose `Chọn Google Sheet` (or `Đổi Google Sheet`), fill `Đường dẫn Google Sheet hoặc ID` and `Tên tab`, then choose `Kiểm tra`. The status `Tab "<tab>" hợp lệ: N người tập, M cột ngày.` appears. Choose `Xác nhận đổi`. The toast `Đã chuyển sang tab "<tab>".` appears and the card shows the tab.
- **Write.** Run the `face` journey. Today's `attendance` row reaches `{ status: "written", cell: "<col><row>" }`, and a Sheets API read of that cell returns `1`.
- **Idempotent.** Choose the retry button on the row, or mark again on the same day. No second write happens and the cell still holds `1`.
- **Negative, no credentials.** Without the env var, the switch preview fails with `Máy chủ chưa cấu hình Google Service Account.` and marks end `Chưa ghi`.

The pure rules (date matching, column insertion point, no-overwrite, person plan, preview validation) are unit-tested in `packages/backend/convex/lib/sheetGrid.test.ts`. Run `bun run --filter @tku-face-id/backend test`.

## Gotchas

- With no service account configured, a failed write is the expected result, not a pass of `sheet-write`.
- The Sheets API is the one external boundary. If you stub it, stub only `fetch` inside `packages/backend/convex/sheets.ts`, and say so in the report.
- A header like `23/10` without a year matches any year. That is legacy behavior, kept on purpose.
