# Attendance session

Staff start an attendance session on the `Điểm danh` page. The camera preview boxes every face, labeled `<MSSV> · <score>` for a match, `<MSSV> · OK` once marked, or `Không rõ`. A member matched on 4 consecutive inference frames (by default) is marked present for today once. They appear in `Có mặt hôm nay` with the Google Sheet write status. Status: built.

## Sub-features

- `att-start` disables `Bắt đầu điểm danh` while no Face ID exists.
- `att-recognize` labels a registered face with its MSSV and leaves anyone else `Không rõ`.
- `att-mark-once` writes one `attendance` row per member per club day (UTC+7), however long they stay in frame.
- `att-sheet-status` shows `Đang ghi`, `Đang thử lại (n)`, `Đã ghi <cell>`, `Đã có <cell>`, or `Chưa ghi` with the reason. A manager can retry a failed row.
- `att-stop` releases the camera with `Dừng điểm danh`.

## How to get to it (user POV)

- Sidebar `Điểm danh` (the app's home, `/`), then `Bắt đầu điểm danh`.

## Driving it with Playwright

Preconditions:

- Baseline launch, `.verify/fixtures/person-a.y4m` and `person-b.y4m` exist, and person A is enrolled only as `VERIFY-A`. The `face` journey registers it first.

- **Run the journey.** `node .claude/skills/verify-tku-face-id/scripts/verify.ts drive face`. Its second half covers attendance.
- **Start.** Chooses `Bắt đầu điểm danh` with person A on the fake camera.
- **Recognize.** The list `Khuôn mặt đang thấy` gains an item starting `VERIFY-A · `, and cell `VERIFY-A` (exact) appears in table `Có mặt hôm nay`. Screenshot `04`.
- **Idempotence.** After 10 more seconds, screenshot `05`, there is still exactly one `attendance` row for `VERIFY-A` today.
- **Negative.** A new browser shows person B, and `Khuôn mặt đang thấy` lists `Không rõ`. After 10 seconds the `attendance` row count has not changed. Screenshot `06`.
- **Side effect.** `result.json` holds today's row. Without a configured Sheet, its `sheet` is `{ status: "failed", error: "Chưa cấu hình Google Sheet..." }`. That proves the scheduled Sheet job ran and failed visibly.

## Gotchas

- The camera picture is mirrored, like the legacy app, because stored embeddings (including imported ones) came from mirrored frames. Do not "fix" the mirroring without re-registering everyone.
- Two members enrolled with the same face make both unrecognizable. The margin rule needs the best person to lead the second by 0.05. This is correct behavior.
- Chrome loops a Y4M clip forever. A clip of one still photo works because the generator jitters it by a pixel or two per frame.
- Do not run two journeys against one instance at the same time. They share the `attendance` table counts.
