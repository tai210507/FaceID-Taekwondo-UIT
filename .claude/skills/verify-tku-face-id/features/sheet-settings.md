# Google Sheet settings

Each attendance mark is also written to the club's Google Sheet as `1` in today's date column on the member's row. The date column is created when missing. A manager can test the connection, preview a different sheet link and tab, then confirm the switch. Status: planned (migration phases 4 and 5). Not built. Report it as `not built`.

## Sub-features

- `sheet-write` puts `1` in the right cell and never overwrites a non-empty cell.
- `sheet-date` creates today's column after the last date column.
- `sheet-retry` retries a failed write and shows the pending or failed state.
- `sheet-test` runs a read-only connection test.
- `sheet-switch` previews, then switches the sheet. Manager only.

## How to get to it (user POV)

- Settings page, Google Sheet section. Phase 5 sets the final labels.

## Driving it with Playwright

Preconditions:

- Baseline launch, with Convex env set for a Google service account and a test spreadsheet the account can edit. Never use the club's live sheet. Record the phase 4 env var names here.

- **Write.** Complete an attendance journey. The attendance row's sheet status becomes `written`, and a Sheets API read of the cell returns `1`.
- **Switch.** Preview the test sheet and tab. The preview shows the people count and date columns. Confirm it, and the settings show the new tab.

## Gotchas

- With no service account configured, the write must end in a visible failed state. That is a valid negative check, not a pass of `sheet-write`.
- The Sheets API is the one external boundary. If you stub it, stub only the Convex action that calls it, and say so in the report.
