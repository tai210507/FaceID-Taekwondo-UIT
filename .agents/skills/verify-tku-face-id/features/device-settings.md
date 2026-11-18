# Device settings

Each machine keeps its own camera choice and recognition tuning, the replacement for the legacy per-laptop `config.json`. The values live in the browser's `localStorage["tku-face-id:device-settings"]` and never reach the server. Status: built.

## Sub-features

- `dev-camera` picks a camera from the `Camera` select or keeps `Mặc định của hệ thống`. Attendance and registration open that device.
- `dev-tuning` sets four sliders: `Ngưỡng nhận diện` (0.30 to 0.90, default 0.50), `Cách biệt tối thiểu` (0.00 to 0.30, default 0.05), `Số khung hình liên tiếp` (1 to 15, default 4), and `Tốc độ AI (khung/giây)` (3 to 15, default 8). Attendance uses all four. Registration uses only the camera and `Tốc độ AI`.
- `dev-check-in` is the switch `Điểm danh sau khi đăng ký Face ID`, off by default. On, a member is checked in for today as soon as their Face ID is saved. Off, registration asks each time. The `face-auto` journey covers it.
- `dev-clamp` checks stored values on every read: out-of-range values are clamped, non-numbers fall back to the default, and the two whole-number settings are rounded.
- `dev-reset` writes the defaults back with `Khôi phục mặc định`.

## How to get to it (user POV)

- Sidebar `Cài đặt`, card `Máy này`.

## Driving it with Playwright

Preconditions:

- Baseline launch. The journey seeds its own manager.

- **Run the journey.** `node .agents/skills/verify-tku-face-id/scripts/verify.ts drive settings`. Its device half covers this feature.
- **Tune.** Focuses slider `Số khung hình liên tiếp` and presses `End`; `aria-valuenow` becomes `15`. After a reload it still reads `15`, and the stored JSON holds `"framesRequired":15`. Screenshot `01`.
- **Clamp.** Writes `{"threshold":5,"aiFps":2.6}` to the storage key and reloads. `Ngưỡng nhận diện` reads `0.9` (the visible output shows `0.90`), `Tốc độ AI (khung/giây)` reads `3`, and `Số khung hình liên tiếp` is back to `4`. Screenshot `02`.
- **Reset.** Chooses `Khôi phục mặc định`. The sliders read `0.5` and `8`.
- **Effect** (not in the journey). With `Số khung hình liên tiếp` = `15` and `Tốc độ AI` = `3`, the `face` journey's recognition step takes at least 5 seconds, since 15 frames at 3 per second is 5 seconds.

## Gotchas

- The tuning fields are sliders, not text inputs. Playwright's `fill` does not work on them. Drive them with the keyboard (`Home`, `End`, arrows) and read `aria-valuenow`. The UI cannot enter an out-of-range value, so clamping is only reachable by writing the storage key.
- Before the page has had camera permission once, devices report no ID and are left out, so the `Camera` list holds only `Mặc định của hệ thống`. A device with an ID but no label shows as `Camera N`.
- Settings are per browser profile. A Playwright run starts with a fresh profile, so it always sees the defaults.
- Language, theme, and sidebar state are also per browser. See [shell.md](./shell.md).
