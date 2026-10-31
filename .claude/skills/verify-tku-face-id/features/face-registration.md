# Face ID registration and members

A manager registers a club member by entering the MSSV and full name, confirming consent, and capturing five face samples from the camera. The member then appears in the members list, where staff can search and a manager can delete. Status: built.

## Sub-features

- `reg-form` blocks `Bắt đầu chụp` until MSSV, name, and the consent checkbox are filled.
- `reg-overwrite` shows `MSSV này đã có Face ID. Ghi đè bằng mẫu mới.` for an existing MSSV and requires it.
- `reg-capture` takes a sample per `Chụp mẫu (n/5)` press only when exactly one face is in frame, at least 550 ms apart. Otherwise it warns `Hãy để đúng một khuôn mặt trong camera rồi chụp lại.`
- `reg-save` stores 5 embeddings of 128 floats and shows `Đã lưu Face ID của <name>.`
- `reg-sheet-row` then plans the Google Sheet row. If the MSSV is missing, it offers `Thêm vào Sheet` for the next empty row. Without a configured Sheet it warns and skips.
- `reg-search` filters by name (accents ignored) or MSSV.
- `reg-delete` removes the selected members after an `Xóa N Face ID?` confirmation.

## How to get to it (user POV)

- Sidebar `Người tập`, then the `Đăng ký Face ID` button (manager only).
- Row checkboxes, then `Xóa đã chọn (N)` (manager only).
- The `Tìm theo tên hoặc MSSV` search box.

## Driving it with Playwright

Preconditions:

- Baseline launch. The `face` journey seeds its own manager.
- `.verify/fixtures/person-a.y4m` exists (see `../SKILL.md`, Drive).
- No other member is enrolled with person A's face. Use `--fresh`, or the margin rule will refuse to choose between two identical people.

- **Run the journey.** Run `node .claude/skills/verify-tku-face-id/scripts/verify.ts drive face`. Its first half covers registration.
- **Form.** In dialog `Đăng ký Face ID`, fills `Mã người tập / MSSV` = `VERIFY-A` and `Họ và tên theo Google Sheet` = `Người Tập Kiểm Thử`, checks the consent checkbox, and checks `Ghi đè` when it is present. Screenshot `01`.
- **Capture.** Chooses `Bắt đầu chụp`, then `Chụp mẫu` five times. Each press waits for `Đã chụp n/5 mẫu`. Screenshot `02`.
- **Saved.** The toast `Đã lưu Face ID của Người Tập Kiểm Thử.` appears, and cell `VERIFY-A` (exact) is in table `Danh sách Face ID`. Screenshot `03`.
- **Side effect.** The `members` row for `VERIFY-A` holds 5 embeddings of 128 floats.

Search and delete are not in the journey. Drive delete by checking `Chọn <name>`, choosing `Xóa đã chọn (1)`, then `Xóa`. The row must leave both the table and the `members` table.

## Gotchas

- Chrome's built-in fake camera, used when no fixture file is given, shows a pattern with no face. Capture then refuses every press. That is a valid negative check, but not a registration.
- Fixture faces must be about 30 px wide or more at 640x480, or YuNet scores them below 0.9 and sees no face.
- The capture button stays disabled until both models have loaded. The first load fetches about 39 MB of models and 30 MB of ONNX Runtime wasm.
- Fixtures are biometric data. Use a consenting volunteer or a synthetic face, keep them out of git, and never use real members' photos.
