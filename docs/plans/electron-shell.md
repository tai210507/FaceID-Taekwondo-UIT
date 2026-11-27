# Electron desktop shell plan

Club staff run the attendance app on Windows, macOS, and Linux. Today the desktop shell is Electrobun. It bundles a 110 MB `bun.exe` on Windows, WebView2 there, and CEF on macOS and Linux. This plan moves the shell to Electron, so every OS runs one pinned Chromium, and the main process drops from about 200 MB to about 70 MB of private memory at idle on Windows. The cost is a bigger download. The Windows installer grows from 58 MB to about 162 MB. Updates download only the changed blocks.

The rule the plan enforces is that the web app stays the same on every surface. The shell serves it on `http://localhost:47821`, the origin `packages/backend/convex/auth/betterAuth.ts` trusts, and talks to it through one bridge, `window.desktop`.

Status. The code for every unit below exists on branch `feat/electron-shell`, uncommitted. It was written before this plan. Boxes are checked only where the evidence exists. Nothing gets committed, pushed, or released until the operator approves this plan.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. Check a box only when that evidence exists, such as a log line, a screenshot, a test run, or a measurement. An unchecked box with a note says what is missing.

## Decisions

These are calls the operator can reverse. Each names what changes if reversed.

1. **Packaging is electron-builder.** It builds NSIS on Windows, a DMG and zip on macOS, and an AppImage on Linux, and it writes the manifests that `electron-updater` reads. Electron Forge was the alternative. It has no differential NSIS updates.
2. **The main process is bundled.** `apps/desktop/scripts/build.ts` bundles `src/main/index.ts` with Bun into `out/main.js`, `electron-updater` included. The packaged app ships no `node_modules`. This sidesteps electron-builder's dependency walk over Bun's isolated installs.
3. **Existing Electrobun installs reinstall once.** They keep polling Electrobun's `*-update.json` and never see Electron releases. Staff run `install.ps1` or `install.sh` once. The new Windows installer removes the old Electrobun copy first. Reversing this means one last Electrobun release that downloads and runs the Electron installer.
4. **Staff sign in again once.** Electron keeps its own browser profile, so the old saved session and device settings do not carry over.
5. **macOS updates open the disk image in the browser.** The club has no Apple Developer ID, and `electron-updater` cannot install over an unsigned macOS app. The app still checks and shows the update button. Reversing this needs a Developer ID and notarization.
6. **Linux ships an AppImage** in place of `-Setup.tar.gz`, because AppImage is the Linux format `electron-updater` updates in place. Recent Ubuntu releases need `libfuse2t64` for it. `install.sh` says so when FUSE 2 is missing.
7. **Each channel is its own app.** Stable is `vn.taekwondouit.faceid` in `Programs\faceid`. Canary is `vn.taekwondouit.faceid.canary` in `Programs\faceid-canary`. Each has a fixed NSIS GUID, so either installer can find and remove the other, because both serve port 47821.
8. **Every update payload carries its version** (`faceid-<version>-<win|macos|linux>-<arch>.<ext>`). A differential update fetches the installed version's blockmap by swapping the version in the file name. Publishing also never changes a file that an older manifest names. Version-less copies, `win-<arch>-Taekwondo-UIT-Face-ID-Setup.exe`, `linux-<arch>-TaekwondoUITFaceID.AppImage` and the macOS DMG, stay for the install scripts and the channel switch. The publish job prunes older payloads and keeps their blockmaps.
9. **Windows installs are always per user.** `customInstallMode` skips the all-users page, so no install needs admin and the other channel is only ever looked for under HKCU.
10. **The other channel and old Electrobun copies are removed after the new files are installed** (`customInstall`), so cancelling the wizard leaves the existing install alone. A failed removal shows a message, because both copies use the same port.
11. **arm64 builds on Windows and macOS publish their own manifest** (`latest-arm64.yml`, `latest-arm64-mac.yml`). Those manifest names carry no CPU, so the x64 and arm64 jobs would otherwise overwrite each other in one channel folder.
12. **Updates ask for one byte range per request** (`useMultipleRangeRequest: false`), because R2, like S3, does not serve multipart ranges.

## Checklist

### P0. Baseline

- [x] Measure the Electrobun Windows build. 172 MB unpacked, of which `bun.exe` is 110 MB and the SFace model plus ONNX WASM are 52 MB. The installer is 58 MB. Evidence: `du` on `apps/desktop/build/dev-win-x64`, earlier in this session.
- [x] Measure Electrobun idle memory. About 400 MB private in total, `bun.exe` 204 MB, WebView2 about 190 MB. One sample, 25 s after launch, camera off.
- [x] Measure a bare Electron 45.5.0 shell serving `apps/web/dist`. 231 MB and 251 MB private over two runs, main process about 70 MB. Screen parity with the Electrobun sample was not confirmed.

### P1. Shell and bridge

- [x] `apps/desktop/src/main/index.ts` serves the bundle on `127.0.0.1:47821` with `.wasm` as `application/wasm`, an SPA fallback with `no-cache`, and a traversal guard. Evidence: CDP probe returned `application/wasm`, `WebAssembly.compileStreaming` succeeded, `/members/whatever` returned `index.html` with `no-cache`, and `/..%2f..%2fpackage.json` returned `index.html`.
- [x] `src/main/preload.ts` exposes `window.desktop.send` and `window.desktop.onUpdates`. The host accepts messages only from the page's own origin. Evidence: CDP read `Object.keys(window.desktop)` as `send, onUpdates`, and a `state` request returned `{ app: { channel: "dev" } }`.
- [x] The web app uses the bridge in `lib/desktop.ts`, `lib/external-links.ts`, `services/updates/hooks.ts`, and `components/app-shell/title-bar.tsx`. Drag regions use `[-webkit-app-region:drag]`. Evidence: computed `-webkit-app-region` on the title bar read `drag`.
- [x] Window buttons. Windows and Linux draw their own through `titleBarOverlay`, which replaced the drawn buttons and their screen-size guess (see P10).
- [x] Sign in through the Electron window against the local harness. Evidence: drive landed on `http://localhost:47821/` signed in as a manager, screenshot `2-signed-in.png`.
- [x] Camera permission. Evidence: `getUserMedia({ video: true })` returned a live 640x480 track with no prompt. No frame was captured.
- [ ] A full Face ID scan in Electron with a real member. Not run. The `face` journey drives Chrome with a fake camera, not this window.

### P2. Packaging

- [x] `bun scripts/build.ts canary` builds the Windows x64 NSIS installer and collects only publishable files into `artifacts/`. Evidence: `faceid-0.1.3-nightly.1-win-x64.exe` (161,600,091 bytes), its blockmap, `latest.yml`, and the version-less copy.
- [x] Exe version info names the app. Evidence: FileDescription and ProductName `Taekwondo UIT Face ID (Canary)`, CompanyName `Taekwondo UIT`, FileVersion `0.1.3.1`. This replaces `scripts/name-exes.ts`.
- [ ] macOS DMG and zip, ad-hoc signed. Not built. Needs a macOS runner.
- [ ] Linux AppImage for x64 and arm64. Not built. Needs a Linux runner. The Electron sandbox under Ubuntu 24.04's AppArmor rules is a known risk for AppImages.
- [ ] Windows arm64. Not built. Needs the `windows-11-arm` runner.

### P3. Updates

- [x] Update round trip on Windows. Installed 0.1.3-nightly.1, served 0.1.3-nightly.2 from a local generic server. The app went `checking`, `available 0.1.3-nightly.2`, `downloading 0` to `100`, `ready`. Restart installed silently and relaunched. Evidence: registry DisplayVersion `0.1.3-nightly.2`, exe FileVersion `0.1.3.2`, four app processes running.
- [x] Differential download. Evidence: the server log shows both blockmaps fetched and 8 single-range requests totalling 1.02 MB. Both versions differed only in their version stamp, so a real release downloads more.
- [x] A manual check with the server down shows an error. Evidence: `net::ERR_CONNECTION_REFUSED` in the pushed state.
- [ ] macOS update opens the DMG URL. Not run.
- [ ] Linux AppImage updates in place. Not run.
- [ ] Channel switch on Windows downloads and runs the other channel's installer. Not run.

### P4. Installer migration

- [x] A per-user install, no UAC, Start menu shortcut, uninstall entry under the fixed GUID. Evidence: registry key `00af2e52-0c36-4985-b7e4-7eae51e0bca4` with `QuietUninstallString`, and `Taekwondo UIT Face ID (Canary).lnk`.
- [x] `installer/installer.nsh` runs an old Electrobun install's silent uninstaller. Evidence: the real `vn.taekwondouit.faceid.stable` entry's `QuietUninstallString` was pointed at a marker command for the test, the installer created the marker, and the entry was restored from `legacy-stable-key.reg`.
- [x] Silent uninstall removes the folder and the entry. Evidence: `Programs\faceid-canary` and the GUID key were gone afterwards.
- [x] Installing one channel removes the other. Evidence: a stand-in HKCU entry under the stable GUID, its `QuietUninstallString` pointed at a marker command, and the canary installer created the marker. A real stable Electron install was not used, because none exists yet.
- [x] The Program Files install from 0.1.2 and earlier is removed with one UAC prompt. Evidence: the operator accepted the prompt, and afterwards `D:\Program Files\Taekwondo UIT Face ID` and its 32-bit HKLM key were gone. A read-only NSIS probe had first shown the key sits in the 32-bit view, not the 64-bit view the first draft read.
- [x] Rerun the install after the review fixes. Evidence: `/S` exited 0 after 18 s, the app landed in `%LOCALAPPDATA%\Programs\faceid-canary`, the Electrobun stable entry's marker was created, and its real entry was restored from `legacy-stable-key-2.reg`. The installed app listened on 47821, served `/` as `text/html`, and answered `/%E0%A4%A` with 400. `/S /allusers` still asks to elevate, because electron-builder reads that flag before `customInstallMode`. Staff never pass it. The install-mode page itself was not driven.

### P5. Release workflow

- [x] `.github/workflows/release.yml` drops the Electrobun rename and NSIS steps. Manifests copy last as `text/yaml`. Old Windows payloads are pruned. The unused `file_version` output is gone from the workflow and `release-version.mjs`. Evidence: `bun test ./.github/scripts`, 14 pass.
- [ ] One real run of the installers matrix on all six platforms. Not run, because the workflow publishes to R2. It needs a dry-run path or the operator's go on a nightly.

### P6. Install scripts

- [x] `install.ps1` downloads the same file name as before. No change needed.
- [x] `install.sh` installs the AppImage at a fixed path with a menu entry. Until the channel has an AppImage it falls back to the last Electrobun `-Setup.tar.gz`, because the script goes live at the start of a release run. Evidence: `sh -n` passes. It has not run on Linux.

### P7. Docs and changeset

- [x] `AGENTS.md`, `DEVELOPMENT.md`, `README.md`, and the verify skill's desktop section name Electron and the new commands.
- [x] `.changeset/electron-shell.md` bumps `faceid` minor and tells staff about the one-time reinstall and sign-in.

### P8. Checks and review

- [x] `bun run check` and `bun run check-types` pass.
- [x] Web tests. 85 of 87 pass. The 2 failures are `parity.test.ts` lena-small and messi5-small, which fail the same way on `canary` without this change.
- [x] Independent review of the diff by Gemini 4 Neon (medium) and Sol 6.2 (high). Every confirmed finding is fixed. `bun run check`, `bun run check-types` and `bun test ./.github/scripts` pass after the fixes, and `bun scripts/build.ts canary` still builds.
- [ ] Re-measure idle memory with the packaged app, not the bare probe. Not run.

### P9. Land

- [ ] Operator approves this plan.
- [x] Fix confirmed review findings. The HKLM key is read in the 32-bit view. Install mode is forced per user. Removal moved to `customInstall` and reports failures. The wait loop is skipped when UAC is declined. Payloads are versioned on every platform. The AppImage name uses `x64` rather than electron-builder's `x86_64`. Old payloads are pruned on every platform. A bad URL escape gets a 400. On Linux, the lock and port are freed before an AppImage restart. A macOS retry after an error checks again and catches browser-open failures. `install.sh` checks `/sbin/ldconfig` and starts the app with `nohup`.
- [x] Commit on `feat/electron-shell` and open a PR to `canary` (#42).
- [ ] Prove the macOS and Linux builds on CI before the first nightly that ships Electron.

### P10. Hardening borrowed from T3 Code

Ideas from T3 Code's desktop app (MIT), rewritten in this repo's style. No code was copied. Evidence comes from the dev build on Windows at 125 % scale, driven over CDP, unless noted.

- [x] A crashed page reloads after 500 ms, at most 3 times a minute. Evidence: CDP `Page.crash` logged `page crashed ... Reloading in 500 ms` and the page came back on `/login`. `planReload` has unit tests.
- [x] Native window buttons through `titleBarOverlay`, colored for the page's theme. Evidence: `windowControlsOverlay.visible` was true, the header padded 145 px for 137 px of buttons, and screen captures showed dark symbols on light and light on dark.
- [x] Navigation off the app's origin is blocked. Evidence: `location.href = "http://example.invalid/"` left the page on `/login`.
- [x] The window shows after first paint on the remembered theme's background.
- [x] Position, size, maximize and theme persist in `window-state.json`. A position off every screen falls back to the default. Evidence: 1000x700 at 200,150 survived two relaunches unchanged, a saved off-screen maximized window opened maximized on screen. Electron reports a hidden-title-bar window 6x7 px larger than it opened, which the save subtracts.
- [x] A startup failure names the cause and offers Retry, Copy details, or Quit. Evidence: with port 47821 held, the dialog read "Port 47821 is taken. Another copy of Face ID may be running...".
- [x] `logs/main.log` records startup, crashes, load failures and updater errors, rotating at 1 MB.
- [x] A restart whose update did not install shows an update error on the next launch. Evidence: a planted `pending-update` of 9.9.8 gave `Version 9.9.8 did not install`.
- [x] A second launch during startup focuses the window once it exists.
- [x] An unplugged camera shows a message and reopens when a device is plugged in. Evidence: in the local harness, an `ended` event on the track showed the message, a `devicechange` event reopened the camera, and a closed scan stayed off.

## Risks

- **Unsigned macOS.** Ad-hoc signing lets Apple Silicon launch the app, but a DMG downloaded in a browser is quarantined, and Gatekeeper may block it until staff allow it in System Settings. `install.sh` downloads with `curl`, which sets no quarantine flag.
- **AppImage on Ubuntu 24.04.** Unprivileged user namespaces are restricted, so Electron's sandbox can refuse to start. If CI or a club machine hits this, the fix is an AppArmor profile or a `.deb` target.
- **Stranded installs.** A machine nobody reinstalls stays on the last Electrobun version forever.
