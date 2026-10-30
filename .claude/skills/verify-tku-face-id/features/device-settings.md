# Device settings

Each machine keeps its own camera choice and recognition tuning, the replacement for the legacy per-laptop `config.json`. The values live in the browser's `localStorage` and never reach the server. Status: built.

## Sub-features

- `dev-camera` picks a camera from `Camera` or keeps `Mặc định của hệ thống`. Attendance and registration open that device.
- `dev-tuning` sets `Ngưỡng nhận diện` (0.3 to 0.9, default 0.5), `Cách biệt tối thiểu` (0 to 0.3, default 0.05), `Số khung hình liên tiếp` (1 to 15, default 4), and `Tốc độ AI (khung/giây)` (3 to 15, default 8). Values outside the range are clamped on read.
- `dev-reset` restores the defaults with `Khôi phục mặc định`.

## How to get to it (user POV)

- Sidebar `Cài đặt`, card `Máy này`.

## Driving it with Playwright

Preconditions:

- Baseline launch and a signed-in staff account of either role.

- **Tune.** Fill `Số khung hình liên tiếp` = `8`. Reload the page. The field still shows `8`, and `localStorage["tku-face-id:device-settings"]` holds `"framesRequired":8`.
- **Clamp.** Fill `Ngưỡng nhận diện` = `5`. After a reload the field shows `0.9`.
- **Effect.** With `Số khung hình liên tiếp` = `15` and `Tốc độ AI` = `3`, the `face` journey's recognition step takes at least 5 seconds, since 15 frames at 3 per second is 5 seconds.
- **Reset.** Choose `Khôi phục mặc định`. The fields show the defaults.

## Gotchas

- Camera labels are empty until the page has had camera permission once. The options then read `Camera 1`, `Camera 2`. With Chrome's fake device there is a single fake camera.
- Settings are per browser profile. A Playwright run starts with a fresh profile, so it always sees the defaults.
