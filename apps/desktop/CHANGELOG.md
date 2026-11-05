# faceid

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
