---
"faceid": patch
---

Fix the Windows desktop window covering the taskbar when maximized, and restore the native maximize and minimize animations.

Electrobun's `hiddenInset` window style on Windows omits `WS_SYSMENU`, `WS_MINIMIZEBOX` and `WS_MAXIMIZEBOX` (upstream: blackboardsh/electrobun#558). Without them, Windows maximizes the window to the full monitor and skips the work-area adjustment and the native window animations. The main process now adds those style bits when the window is created and uses `ShowWindow` for minimize, maximize and restore. This replaces the earlier manual work-area placement, so Windows handles the window sizing, the restore position, and auto-hide taskbars.
