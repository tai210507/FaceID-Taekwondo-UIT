---
"faceid": patch
---

Install the Windows app for the current user, without an admin prompt, in the folder that Electrobun's updater expects.

The installer now puts the app in `%LOCALAPPDATA%\vn.taekwondouit.faceid\<channel>\app` and registers it under `HKCU`, one entry per channel. Installing one channel removes the other. If an older version is installed under Program Files, the installer asks for admin rights once and removes it. The Vietnamese installer text no longer shows as garbled characters.
