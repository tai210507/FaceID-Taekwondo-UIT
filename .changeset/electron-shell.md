---
"faceid": minor
---

Run the desktop app on Electron instead of Electrobun, so every OS uses the same Chromium. The app uses about 150 MB less memory at idle on Windows. The Windows installer grows from 58 MB to 162 MB, but updates download only what changed, about 1 MB when just the version differs.

Installs from before this version do not update to it on their own. Install it once with `install.ps1` or `install.sh`. On Windows the installer removes the old app first. Staff sign in again after the switch.

Linux now installs an AppImage, which updates in place. On macOS, an update opens the new disk image in the browser, because the app is not signed with an Apple Developer ID.
