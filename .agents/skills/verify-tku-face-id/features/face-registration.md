# Face ID registration and members

A manager registers a club member by entering the MSSV and full name, confirming consent, and scanning their face from five angles. The member then appears in the members list, where staff can search and a manager can delete. Status: built.

## Sub-features

- `reg-form` blocks `Bắt đầu` until MSSV, name, and the consent checkbox `Thành viên đồng ý cho CLB lưu mẫu khuôn mặt để điểm danh.` are filled.
- `reg-overwrite` shows `MSSV này đã có Face ID. Ghi đè bằng mẫu mới.` for an existing MSSV and requires it. Saving without it is refused with `MSSV này đã có Face ID.`
- `reg-capture` walks five steps, `Bước n/5`: straight, left, right, up, down. Each names the pose (`Xoay nhẹ đầu sang trái, mắt vẫn nhìn camera.`) and captures on its own once the face holds that angle for 2 frames in a row over a 12-frame mean. Angles are read from YuNet's landmarks projected onto the eye-line axis: yaw is the nose's sideways offset from the eye midpoint in eye widths, pitch is the nose's height between the eyes and mouth. Face-on needs |yaw| < 0.12. Each turn is measured from the face-on sample: 0.15 of yaw, 0.035 of pitch up or 0.03 down, with tilts allowing up to 0.15 of yaw drift. The line under the pose says `Chưa tới. Tiếp tục xoay từ từ.` while turning, `Đúng rồi. Giữ yên...` while holding, `Giữ mặt hướng về camera. Chỉ ngẩng hoặc cúi cằm.` when turned during a tilt, or what to fix (`Tiến lại gần camera hơn một chút.`, ...). The ring's four arcs are the turns and its thin inner circle is face-on. Each stays muted until captured, then turns the primary color.
- `reg-save` stores 5 embeddings of 128 floats. The last frame blurs behind a drawn check and `Face ID của <name> đã được thiết lập.` A failed save draws a red cross instead, shows `Chưa lưu được Face ID.` with the reason, and offers `Quét lại` or `Sửa thông tin`. The server accepts 5 to 20 samples.
- `reg-sheet-row` then plans the Google Sheet row. If the MSSV is missing, it offers `Thêm vào Sheet` (or `Bỏ qua`) for the row after the last used row. Without a configured Sheet it warns `Chưa kiểm tra được Google Sheet: ...` and moves on.
- `reg-check-in` runs after the Sheet step. With `Điểm danh sau khi đăng ký Face ID` on (see [device-settings.md](./device-settings.md)) it marks the member for today and shows `Đã điểm danh hôm nay cho <name>.` With it off it asks `Điểm danh hôm nay cho <name>?` with `Điểm danh` and `Để sau`. `Xong` closes the dialog.
- `reg-search` filters by name (accents ignored) or MSSV and keeps the query in the URL as `?q=`. No match shows `Không tìm thấy ai`.
- `reg-table` sorts by given name (the name's last word) by default. Each column header (`Họ và tên`, `MSSV`, `Hôm nay`, `Ngày đăng ký`) opens `Tăng dần` / `Giảm dần`. Over 10 rows it pages, 20 a page by default, with `Sang trang sau` and `Số dòng mỗi trang`. Sort, page, page size, `?q=` and `?today=` (`Có mặt` / `Chưa đến`) all live in the URL and survive a reload. `Hiển thị` (wide screens) hides columns. The header checkbox `Chọn tất cả người đang hiển thị` selects the current page.
- `reg-actions` (manager only). Each row's `Thao tác cho {name}` menu offers `Đổi tên` and `Đổi MSSV` (the cell becomes a text field, Enter saves, Esc cancels), `Hôm nay` > `Có mặt` / `Chưa đến`, `Sửa thông tin` (a dialog with both fields and `Có mặt hôm nay`) and `Xóa Face ID`. A name or MSSV change also rewrites that member's cells in the Sheet, and is refused when the new MSSV is taken in the app or the Sheet. Selecting rows opens a floating bar with `Điểm danh có mặt`, `Chuyển về chưa đến` and `Xóa đã chọn (n)`. `Chưa đến` clears today's Sheet cell only when it holds 1. Deleting never touches the Sheet. Every action shows one progress toast. With a Sheet connected, `Lấy từ Sheet` in the page header copies each member's name from the Sheet row with the same MSSV, under the lease, and reports how many changed and how many members the Sheet does not list. It never changes an MSSV or writes to the Sheet.
- `reg-delete` removes the selected members after an `Xóa N Face ID?` confirmation and toasts `Đã xóa N Face ID.` The Google Sheet is not changed.

## How to get to it (user POV)

- Sidebar `Thành viên`, then the `Đăng ký Face ID` button (manager only).
- Row checkboxes `Chọn <name>`, then `Xóa đã chọn (N)` (manager only).
- The `Tìm theo tên hoặc MSSV` search box, or Ctrl+K and a member's name or MSSV (see [shell.md](./shell.md)).

## Driving it with Playwright

Preconditions:

- Baseline launch. The `face` journey seeds its own manager.
- `.verify/fixtures/person-a-poses.y4m` exists (see `../SKILL.md`, Drive).
- No other member is enrolled with person A's face. Use `--fresh`, or the margin rule will refuse to choose between two identical people.

- **Run the journey.** Run `node .agents/skills/verify-tku-face-id/scripts/verify.ts drive face`. Its first half covers registration.
- **Table** (journey `members-table`, no camera). Seeds 25 members through `convex import` with placeholder embeddings, then checks the given-name order, page 2 across a reload, a descending sort, an MSSV search, an inline rename, MSSV change and check-in through the row menu, the edit dialog undoing all three, the today filter, marking and un-marking the 20 selected from the action bar, a cancelled delete that keeps the selection, and deleting the 20. Last it connects a fake `sheetSettings` row, requires `Lấy từ Sheet` to appear and fail with the no-service-account toast, and empties `sheetSettings` again. The pull itself is proven only by `members/members.test.ts` against a mocked `fetch`. It ends with `convex data members` holding only the 5 unselected. It reuses the database, so its MSSVs carry a run stamp.
- **Form.** In dialog `Đăng ký Face ID`, fills `Mã thành viên / MSSV` = `VERIFY-A` and `Họ và tên theo Google Sheet` = `Thành Viên Kiểm Thử`, checks the consent checkbox, and checks `Ghi đè` when it is present. Screenshot `01`.
- **Scan.** Chooses `Bắt đầu` and waits for `Bước 2/5` to `Bước 5/5` as the clip turns. Screenshot `02` is step 2, with the inner face-on circle lit.
- **Saved.** `Face ID của Thành Viên Kiểm Thử đã được thiết lập.` shows over the check. Screenshot `03`. Chooses `Để sau`, then `Xong`, and waits for the dialog to close. Cell `VERIFY-A` (exact) is in table `Danh sách Face ID`. Screenshot `04`.
- **Side effect.** The `members` row for `VERIFY-A` holds 5 embeddings of 128 floats.

The `face-auto` journey turns `Điểm danh sau khi đăng ký Face ID` on, requires it to survive a reload, registers `VERIFY-A` again, waits for `Đã điểm danh hôm nay cho Thành Viên Kiểm Thử.` with no `Để sau` button, and requires exactly one `attendance` row for today. Run it on a `--fresh` launch to prove the row is its own.

Search is not in the journey. Drive it after `face`, on the same instance. Delete is the journey's last step:

- **Search.** Fill searchbox `Tìm theo tên hoặc MSSV` with `nguoi tap`. Cell `VERIFY-A` stays and the URL holds `?q=nguoi+tap`. Fill `zzz` and expect `Không tìm thấy ai`.
- **Delete** (the last part of the `face` journey). Check `Chọn Thành Viên Kiểm Thử`, choose `Xóa đã chọn (1)`, then button `Xóa` (exact) inside the `alertdialog`. The `alertdialog` closes, the toast `Đã xóa 1 Face ID.` appears, and `convex data members` no longer has `VERIFY-A`. Run delete last, since the attendance checks need the member.

## Gotchas

- A photo cannot drive the scan. Warped photos of Lena reached face-on and left in the browser, but right, up and down frames fell under YuNet's 0.9 score and read as no face. Use a recording (see `../SKILL.md`, Drive).

- Wait for the dialog to close before the next click. A click during its 150 ms exit lands on the closing dialog and is lost.

- Chrome's built-in fake camera, used when no fixture file is given, shows a pattern with no face. The scan then never takes a sample. That is a valid negative check, but not a registration.
- Fixture faces must be about 30 px wide or more at 640x480, or YuNet scores them below 0.9 and sees no face.
- Scanning starts only once both models have loaded. The first load fetches about 39 MB of models and 30 MB of ONNX Runtime wasm. A failed model download shows `Không tải được model AI. Kiểm tra kết nối và thử lại.` with the file and HTTP status in the browser console.
- Scope `Xóa` to the `alertdialog`, or it also matches `Xóa đã chọn (1)`.
- Fixtures are biometric data. Use a consenting volunteer or a synthetic face, keep them out of git, and never use real members' photos.
