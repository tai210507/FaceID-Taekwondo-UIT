# Google Sheet settings

Each attendance mark is also written to the club's Google Sheet as `1` in today's date column on the member's row. Today's column is inserted after the last date column when it is missing, and a non-empty cell is never overwritten. The writes run one at a time through the `sheetWrites` Workpool. On `Cài đặt`, staff can test the connection and open the Sheet. A manager can preview a different link and tab, then confirm the switch. Status: built. The live Google write path has not been verified, because the harness has no service account or test spreadsheet. Report it as `unverified (no credentials)` unless you configured both.

## Sub-features

- `sheet-write` puts `1` in the member's cell for today and marks the row `Đã ghi <cell>`. An existing `1` gives `Đã có <cell>`.
- `sheet-date` inserts today's `DD/MM/YYYY` header after the last date column.
- `sheet-guard` refuses to overwrite a cell holding anything but `1`, and refuses an MSSV that is missing or duplicated. These rule errors fail the row at once as `Chưa ghi` with the reason, with no retry.
- `sheet-retry` retries transient failures (HTTP 429/5xx, token errors, and a Sheet lock held by another write) through the Workpool, up to 5 attempts with backoff starting at 15 s and doubling. Each retry counts an attempt, shown as `Đang thử lại (n)`. When attempts run out the row becomes `Chưa ghi` with the last error.
- `sheet-test` (`Kiểm tra kết nối`) is read-only and takes no lock. It is disabled until a Sheet is configured, and succeeds with `Kết nối được tab "<tab>".`
- `sheet-switch` (`Chọn Google Sheet` or `Đổi Google Sheet`, then `Kiểm tra`, then `Xác nhận đổi`) validates the layout, then saves only if neither the Sheet nor the settings changed since the preview.

## How to get to it (user POV)

- Sidebar `Cài đặt`, card `Google Sheet`. The sidebar shows `Chưa kết nối Google Sheet` while none is configured.
- The `Google Sheet` column of the `Hôm nay` roster on `Điểm danh`.

## Driving it with Playwright

Preconditions for the negative path:

- Baseline launch. The local deployment has no `GOOGLE_SERVICE_ACCOUNT_JSON_B64`, so no Sheet can be configured.

- **Run the journey.** `node .agents/skills/verify-tku-face-id/scripts/verify.ts drive settings`. Its Sheet half requires `Kiểm tra kết nối` to be disabled, chooses `Chọn Google Sheet`, fills `Đường dẫn Google Sheet hoặc ID` with a well-formed 40-character ID, keeps `Tên tab` = `HKI`, and chooses `Kiểm tra` (exact). The toast `Máy chủ chưa cấu hình Google Service Account.` appears and `Xác nhận đổi` stays disabled. Screenshot `03`. The side effect check requires the `sheetSettings` table to stay empty.
- **Marks without a Sheet.** The `face` journey's row ends `{ status: "failed", error: { key: "errors.sheet.not_configured" } }`, shown as `Chưa ghi`.

Preconditions for the credentialed path:

- On the local deployment, set `GOOGLE_SERVICE_ACCOUNT_JSON_B64` (base64 of the service account JSON) with `convex env set`. Optionally set `SHEET_NAME_COLUMN`, `SHEET_ID_COLUMN`, `SHEET_PERSON_START_ROW`, `SHEET_DATE_HEADER_ROW`, and `SHEET_DATE_START_COLUMN` (defaults `A`, `B`, `6`, `5`, `C`).
- A test spreadsheet shared with the service account as editor, laid out like the club's, with at least one `DD/MM/YYYY` header in row 5 and a row for `VERIFY-A`. Never use the club's live Sheet.

- **Switch.** As a manager, choose `Chọn Google Sheet`, fill `Đường dẫn Google Sheet hoặc ID` and `Tên tab`, then choose `Kiểm tra`. The status `Tab "<tab>" hợp lệ: N thành viên, M cột ngày.` appears. Choose `Xác nhận đổi`. The toast `Đã chuyển sang tab "<tab>".` appears and the card shows the tab. `Kiểm tra kết nối` then toasts `Kết nối được tab "<tab>".`
- **Write.** Run the `face` journey. Today's `attendance` row goes from `Đang ghi` to `{ status: "written", cell: "<col><row>" }`, and a Sheets API read of that cell returns `1`.
- **Idempotent.** Mark the same member again on the same day. No new row and no second write happen, and the cell still holds `1`. The retry button only exists on failed rows.

Without credentials, the backend tests cover the write path. `sheets/sync.test.ts` runs `mark` through the real Workpool against a fake Google (`fetch` stubbed for the token and Sheets endpoints): a written cell, recovery from two 503s, failure after retries run out, and a rule error that fails without retry. `sheets/lease-and-settings.test.ts` covers the lock lease and settings versioning, and `sheets/domain/grid.test.ts` the pure rules. Run `vp run --filter @workspace/backend test` from the repo root, or `bun run test` in `packages/backend`. Report these as stubbed, not as a live Google write.

## Gotchas

- With no service account configured, a failed write is the expected result, not a pass of `sheet-write`.
- A link shorter than 20 characters fails as an invalid link before any credential check, so the negative path needs a well-formed ID.
- The Sheets API is the one external boundary. If you stub it, stub only `fetch`, as `packages/backend/convex/sheets/sync.test.ts` does, and say so in the report.
- A header like `23/10` without a year matches any year. That is legacy behavior, kept on purpose.
