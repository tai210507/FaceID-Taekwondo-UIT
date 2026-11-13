# faceid

## 0.1.3

### Patch Changes

- [`50cbb88`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/50cbb88f470aca67d09fb8ebd4d61262728e8bba) Thanks [@gbaolt](https://github.com/gbaolt)! - Add "About & updates" to the desktop user menu. It shows the installed version and channel, checks for updates on request, and switches between the Stable and Nightly channels by downloading the other channel's installer, closing the app and replacing the install.

- [#30](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/30) [`22d4542`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/22d4542d3095560d0b77f2ca983efbe75008f300) Thanks [@gbaolt](https://github.com/gbaolt)! - Run the desktop app's main process on Bun instead of the experimental Cottontail runtime. The window opens about 7 times faster and the main process uses less than half the memory. Full update downloads grow from about 60 MB to 86 MB.

- [#24](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/24) [`daee9aa`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/daee9aa3a027d349d7e6e0b9b1df331663b816db) Thanks [@gbaolt](https://github.com/gbaolt)! - Merge the desktop title bar and top bar into one row. The sidebar toggle, the Taekwondo UIT brand, the page breadcrumb, and the window buttons now share a single 40 px bar, and macOS shows its traffic lights at the left of it.

- [#26](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/26) [`c8a88d6`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/c8a88d673f2c6eeeec603c9e8e0e14f80223e2d4) Thanks [@gbaolt](https://github.com/gbaolt)! - Show and install updates inside the desktop app. The title bar offers "Update to <version>" when a newer build is published, shows download progress, and restarts into the new version only when staff click "Restart to update". Nightly builds show a Nightly pill, and the sidebar footer shows the installed version.

- [#34](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/34) [`7eeaf7e`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/7eeaf7eda227851840c860306da08c0a6303f21b) Thanks [@gbaolt](https://github.com/gbaolt)! - Return to a page you left in the last 5 minutes and it shows its data straight away, without loading again. This includes the registered faces the attendance camera needs, which used to reload every time you came back to Attendance. Changes made while you were on another page still appear, so nothing you see is out of date.

- [#23](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/23) [`aacc505`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/aacc5055f48664f83e12e28ccdf6471c6d92196e) Thanks [@gbaolt](https://github.com/gbaolt)! - Install the Windows app for the current user, without an admin prompt, in the folder that Electrobun's updater expects.

  The installer now puts the app in `%LOCALAPPDATA%\vn.taekwondouit.faceid\<channel>\app` and registers it under `HKCU`, one entry per channel. Installing one channel removes the other. If an older version is installed under Program Files, the installer asks for admin rights once and removes it. The Vietnamese installer text no longer shows as garbled characters.

- [#34](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/34) [`7eeaf7e`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/7eeaf7eda227851840c860306da08c0a6303f21b) Thanks [@gbaolt](https://github.com/gbaolt)! - Stop a slow Google Sheets write from adding the same date column twice. When Google Sheets does not answer within 10 seconds, the app now gives up on that request and retries the write. Hover a check-in's pending badge to see "Google Sheets did not answer in time.", and if every retry fails the check-in shows that error. Before, a request that hung for over a minute let a second write start alongside it.

- [#34](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/34) [`7eeaf7e`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/7eeaf7eda227851840c860306da08c0a6303f21b) Thanks [@gbaolt](https://github.com/gbaolt)! - Press Ctrl+B (⌘B on macOS) to collapse or expand the sidebar. In the collapsed rail, today's count, the version and your avatar now stay in line with the page icons while the sidebar folds, instead of sliding across it. The About & updates dialog no longer ends in an empty row.

- [#22](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/22) [`760328b`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/760328b684bbdf68da068efa76e76d0c40712e33) Thanks [@gbaolt](https://github.com/gbaolt)! - Move the theme and language settings into the user menu. Open your avatar to find Appearance (Light, Dark, System) and Language, and the top bar no longer carries the language and theme buttons.

## 0.1.2

### Patch Changes

- [#20](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/20) [`a593c4b`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/a593c4b3f49511a8e50d04f1b92130ec32f02c52) Thanks [@gbaolt](https://github.com/gbaolt)! - Fix the Windows desktop window covering the taskbar when maximized, and restore the native maximize and minimize animations.

  Electrobun's `hiddenInset` window style on Windows omits `WS_SYSMENU`, `WS_MINIMIZEBOX` and `WS_MAXIMIZEBOX` (upstream: blackboardsh/electrobun#558). Without them, Windows maximizes the window to the full monitor and skips the work-area adjustment and the native window animations. The main process now adds those style bits when the window is created and uses `ShowWindow` for minimize, maximize and restore. This replaces the earlier manual work-area placement, so Windows handles the window sizing, the restore position, and auto-hide taskbars.

## 0.1.1

### Patch Changes

- [#16](https://github.com/tai210507/FaceID-Taekwondo-UIT/pull/16) [`1ca0014`](https://github.com/tai210507/FaceID-Taekwondo-UIT/commit/1ca0014d1bd0970295e2f8c469847e88891eb3f4) Thanks [@gbaolt](https://github.com/gbaolt)! - - Use the glass-style app icon on every platform, and show the app name instead of "cottontail" in Task Manager.
  - Update primary color to tailwind's `sky-500` (oklch(0.5 0.134 242.749)) to match the app icon.
  - Update button styling with brand new default variant and outline variant.

## 0.1.0

## First release

First release of the Taekwondo UIT Face ID attendance desktop app.

- Face ID registration and recognition on device (YuNet and SFace on onnxruntime-web).
- Attendance, members, and settings screens, with arrivals chart and today filters.
- Staff sign-in with username and password.
- Attendance written to Google Sheets.
- English and Vietnamese UI.
