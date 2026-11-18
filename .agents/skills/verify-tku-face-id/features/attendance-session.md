# Attendance session

Staff start an attendance session on the `Điểm danh` page. The camera preview boxes every face, labeled `<MSSV> · <score>` for a match, `<MSSV> · OK` once marked, or `Không rõ`. A member matched on 4 consecutive inference frames (by default) is marked present for today once. They appear in the `Hôm nay` roster with the Google Sheet write status, and the page summary and sidebar update live. Status: built.

## Sub-features

- `att-ready` lists what the session needs before it starts: Face IDs (`Chưa có Face ID nào` with link `Đăng ký`, or `N Face ID sẵn sàng nhận diện`), the camera (with link `Đổi`), and the Sheet (`Chưa có Google Sheet, chỉ lưu trong app` with link `Cấu hình`, or the tab name).
- `att-start` disables `Bắt đầu điểm danh` while no Face ID exists.
- `att-recognize` labels a registered face with its MSSV and leaves anyone else `Không rõ`. The header reads `Đang nhận diện, N khung/giây` with a `Trực tiếp` marker.
- `att-mark-once` writes one `attendance` row per member per club day (UTC+7), however long they stay in frame, and toasts `Đã điểm danh <name>`.
- `att-sheet-status` shows a badge per row: `Đang ghi`, `Đang thử lại (n)` (the last error is the badge's tooltip), `Đã ghi <cell>`, `Đã có <cell>`, or `Chưa ghi`. For `Chưa ghi` the reason is a red line under the member's name. A manager gets a retry button named `Ghi lại <MSSV>` on that row.
- `att-roster` switches the `Hôm nay` card between `Có mặt N` (table `Có mặt hôm nay`) and `Chưa đến N` (table `Chưa điểm danh`, or `Đã đủ mọi người` when nobody is missing).
- `att-summary` shows the counts row (`Có mặt`, `Chưa đến`, `Đã ghi Google Sheet`, `Lượt gần nhất`), the `Lượt đến theo giờ` chart, and the sidebar `Hôm nay` panel with `Vừa đến`.
- `att-stop` releases the camera with `Dừng điểm danh`. The header returns to `Camera đang tắt`.

## How to get to it (user POV)

- Sidebar `Điểm danh` (the app's home, `/`), then `Bắt đầu điểm danh`.

## Driving it with Playwright

Preconditions:

- Baseline launch, `.verify/fixtures/person-a-poses.y4m` and `person-b.y4m` exist, and person A is enrolled only as `VERIFY-A`. The `face` journey registers it first.

- **Run the journey.** `node .agents/skills/verify-tku-face-id/scripts/verify.ts drive face`. Its second half covers attendance.
- **Start.** Chooses `Bắt đầu điểm danh` with person A on the fake camera.
- **Recognize.** The list `Khuôn mặt đang thấy` gains an item starting `VERIFY-A · `, and cell `VERIFY-A` (exact) appears in table `Có mặt hôm nay`. Screenshot `04`.
- **Idempotence.** After 10 more seconds, screenshot `05`, there is still exactly one `attendance` row for `VERIFY-A` today.
- **Negative.** A new browser shows person B, and `Khuôn mặt đang thấy` lists `Không rõ`. After 10 seconds the `attendance` row count has not changed. Screenshot `06`.
- **Side effect.** `result.json` holds today's row. Without a configured Sheet, its `sheet` is `{ status: "failed", error: { key: "errors.sheet.not_configured" } }`. That proves the Sheet write ran through the `sheetWrites` Workpool and failed at once, as a rule error, without retrying. Screenshot `05` shows the translated reason `Chưa cấu hình Google Sheet. Quản lý cần chọn Sheet trong Cài đặt.` under the name and the `Chưa ghi` badge.

## Gotchas

- The camera picture is mirrored, like the legacy app, because stored embeddings (including imported ones) came from mirrored frames. Do not "fix" the mirroring without re-registering everyone.
- Two members enrolled with the same face make both unrecognizable. The margin rule needs the best person to lead the second by 0.05. This is correct behavior.
- Chrome loops a Y4M clip forever. A clip of one still photo works because the generator jitters it by a pixel or two per frame.
- Table `Có mặt hôm nay` exists only while `Có mặt` is selected and at least one row exists. Before the first mark the card shows `Chưa có ai điểm danh`.
- Stored Sheet errors are message keys (`{ key, values }`), or plain text for unexpected errors. Assert on the key in storage and on the Vietnamese text in the UI.
- The sidebar `Hôm nay` total counts all members, while the summary counts members with a Face ID. They can differ.
- Do not run two journeys against one instance at the same time. They share the `attendance` table counts.
