# In-app updates and release channels plan

Club staff get an update button inside the desktop app, so nobody visits the GitHub release page again. Releases split into two channels. Nightly builds publish up to four times a day when `canary` changed. Stable is a manual promotion of the commit the latest nightly shipped, the way T3 Code releases. The desktop title bar becomes one T3 Code style row, and theme and language move into the user menu.

The rule the program enforces is that stable only ships a commit that nightly users already ran.

PRs in order. P1 user menu preferences. P2 merged desktop title bar. P3 per-user Windows installer. P4 release channels in CI. P5 in-app updater. P6 About and channel switch.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `pstack/skills/poteto-mode/playbooks/autopilot-stack.md`. The root builds one linear stack based on `canary`. The operator reviews and lands every PR, so P1 through P6 all stop at stack-ready.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to the operator, then stop. Start execution only on the operator's explicit go.
- [ ] Read these from the plugin cache at program start. Re-read them at every tick.
  - [ ] `pstack/skills/poteto-mode/playbooks/autopilot-stack.md`
  - [ ] `pstack/skills/poteto-mode/playbooks/autopilot-full.md`
  - [ ] `pstack/skills/swarm/SKILL.md`
  - [ ] `git show origin/canary:.claude/skills/verify-tku-face-id/SKILL.md`
  - [ ] `git show origin/canary:.github/workflows/release.yml`
  - [ ] `pstack/skills/poteto-mode/playbooks/opening-a-pr.md`
  - [ ] `pstack/skills/principle-prove-it-works/SKILL.md`
- [ ] On the operator's go, arm the audit tick as `/loop 1h` with the tick prompt below. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from trunk. Audit the operation against it and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On the operator's hold or stand-down, send every owner a zero-writes order at once.
- [x] Bucket `faceid` serves publicly at `https://faceid.tku.io.vn`. The repo stays private. Repo secrets `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and repo variables `R2_BUCKET`, `UPDATES_URL` are set (`gh secret list`, `gh variable list`, 2026-11-06). A probe file uploaded with the token returned 200 from the public URL and was deleted.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle the execution playbook names.
- [ ] Follow this dependency graph. Each owner branches from its parent's branch.
  - [ ] P1 and P3 are independent and first. Both branch from `canary`.
  - [ ] P2 after P1, because both edit `apps/web/src/components/app-shell/top-bar.tsx`.
  - [ ] P4 after P3, because CI passes the channel into the installer.
  - [ ] P5 after P2 and P4. It needs the merged title bar and the published update files.
  - [ ] P6 after P5.
- [ ] Hold the file boundaries.
  - [ ] P1 touches only `packages/ui/src/components/dropdown-menu.tsx`, `apps/web/src/features/staff/components/staff-menu.tsx`, `apps/web/src/components/app-shell/top-bar.tsx`, `apps/web/src/components/preferences.tsx`, and the i18n message files.
  - [ ] P2 touches only `apps/web/src/components/app-shell/title-bar.tsx`, `apps/web/src/components/app-shell/top-bar.tsx`, `apps/web/src/components/shell/sidebar-layout.tsx`, `apps/web/src/routes/__root.tsx`, `apps/desktop/src/bun/index.ts`, and the i18n message files.
  - [ ] P3 touches only `apps/desktop/installer/**` and the Windows step of `.github/workflows/release.yml`.
  - [ ] P4 touches only `.github/workflows/**`, `.github/scripts/**`, `apps/desktop/electrobun.config.ts`, and `.changeset/config.json`.
  - [ ] P5 and P6 touch only `apps/desktop/src/bun/**`, `apps/web/src/lib/updates.ts`, `apps/web/src/components/**`, and the i18n message files.
- [ ] Hold the review gate. P1, P2, P5, and P6 change an interaction. They wait for the operator's review in chat with screenshots and a video before merge.

### PR mechanics, for every PR

- [ ] Resolve the forge once. Default to `gh`; if `command -v origin` succeeds and Origin can resolve the repository, use `origin pr` for every PR operation. Record any fallback to `gh`. Never require `gt`.
- [ ] Open the PR ready, never draft, per **Opening a PR**. Use the run's built-in PR tool when it has one, else `origin pr create --status open --base <base-branch>` or `gh pr create --base <base-branch>` according to the resolved forge. A stack child targets its parent branch.
- [ ] Run the repo's lint and typecheck once before the PR-facing push. That is `bun run check` and `bun run check-types`. Push with hooks on.
- [ ] Run `/deslop` before each commit and `/no-comments` before review.
- [ ] Triage every Bugbot and security-reviewer comment per `../references/bugbot-triage.md`.
- [ ] Add a `.changeset/*.md` entry for `faceid` in every PR that changes the desktop app.
- [ ] Rebase onto current trunk before the code-ready report and babysit. Keep that merge base in fix rounds. Rebase again only at merge prep, on a `git merge-tree` conflict with trunk, or on a CI failure that comes from a change on trunk.

### Verdict and merge, for every PR

- [ ] A full swarm runs once, at the code-ready head. Another full swarm runs only for new behavior, a redesign, or a large new diff. A rebase, a merge-conflict resolution, or a minor fix gets a single verifier at the new head. Run each full swarm per `pstack/skills/swarm/SKILL.md`. One gates lane. The ten live lanes from the PR's **Verify, live** block. The perf lane from its **Verify, perf** block. Two or more audit lanes, each with its own focus, that read the diff and the receipts and distrust the PR body. The root audits the receipts in the merge-ready report before the verdict.
- [ ] Clean only when every lane is `PASS`. Findings go back to the owner, including a defect that a lane filed as a note. A new head gets a fresh verdict, except for results that stay valid under the patch-id rule in `playbooks/shipping.md`.
- [ ] The root appends each clean PR to the stack with its base set to its parent's branch. A link whose patch-id is unchanged after a rebase keeps its verdict. The operator lands the stack bottom-up into `canary`.

### Boot recipe, for every live lane

Each live lane runs in its own git worktree on the operator's Windows machine at the PR head, because the desktop shell, NSIS, and the camera need Windows. Drive through `.claude/skills/verify-tku-face-id/SKILL.md`.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>`.
- [ ] Run `bun install`, then `bun run dev:server` and `bun run dev:desktop` for web and title bar lanes. Wait for the log line `Electrobun desktop shell started.`. Updater and installer lanes run the built installer from the CI artifacts of that head instead.
- [ ] Deliver input only through the verify skill's commands. Read-only diagnostics are the Electrobun console log, `%LOCALAPPDATA%\vn.taekwondouit.faceid`, and `reg query`.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.

## Move theme and language into the user menu (P1)

**Depends on.** None.

**Files.**

- [ ] Edit `packages/ui/src/components/dropdown-menu.tsx`.
- [ ] Edit `apps/web/src/features/staff/components/staff-menu.tsx`.
- [ ] Edit `apps/web/src/components/app-shell/top-bar.tsx`.
- [ ] Edit `apps/web/src/components/preferences.tsx`.
- [ ] Edit the `general` i18n message files.

**Build.**

- [ ] Restyle `DropdownMenuRadioItem` with kyorbit's layout from `D:/dev/kyorbit/src/components/ui/dropdown-menu.tsx`. A filled dot with a ring sits on the left, `pl-7` holds the label, and `justify-between` pushes a muted icon to the right. Keep this app's `rounded-none` and `text-xs`. Nothing else uses the radio item today, so no caller changes.
- [ ] Add an `Appearance` submenu to `UserMenu` with `DropdownMenuSub`. The trigger shows kyorbit's sun and moon icon that swaps with the theme. A `DropdownMenuRadioGroup` bound to `useTheme()` holds Light with `MoonStar`, Dark with `SunMedium`, and System with `Monitor`.
- [ ] Add a `Language` submenu with a `Languages` trigger icon. One radio item per entry in `LOCALES`, labelled with the language's own name, with no right icon.
- [ ] Remove `LanguageSwitcher` and `ThemeToggle` from `TopBar`. Keep them on `routes/login.tsx`, which has no user menu.

**You see.**

- [ ] Opening the user menu shows Appearance and Language rows with a chevron. Hovering Appearance shows three rows with the dot on the active one, as in the kyorbit screenshot.
- [ ] The top bar shows no globe or theme button. The sign-in page still shows both.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Extend `apps/web/src/lib/__tests__/i18n.test.ts` so it fails when a new `general` key exists in one locale and not the other. Run `bun run --filter web test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Switch to Dark and then to Tiếng Việt at trunk through the top bar buttons and at head through the user menu. Save `theme-language.png`. Pass when both end with a dark page in Vietnamese and the choice survives a reload.
- [ ] Lane 2. Open Appearance and pick System, then flip the OS theme. Save `system-theme.png`. Pass when the app follows the OS without a reload.
- [ ] Lane 3. Keyboard only. Open the user menu, arrow into Appearance, press Right, pick Dark with Enter. Save `keyboard.png`. Pass when every step works without a pointer and focus rings show.
- [ ] Lane 4. Open Language and pick English. Save `language-en.png`. Pass when the dot moves and the whole page switches language.
- [ ] Lane 5. Collapse the sidebar and open the user menu from the rail. Save `rail-menu.png`. Pass when the submenus open inside the window and nothing clips.
- [ ] Lane 6. Narrow the window below the `md` breakpoint and open the compact user menu in the top bar. Save `compact-menu.png`. Pass when both submenus open on screen.
- [ ] Lane 7. Sign out. Save `login.png`. Pass when the sign-in page shows the language and theme buttons in the corner and they work.
- [ ] Lane 8. Screen reader names. Read the accessibility tree of the open Appearance submenu. Save `a11y.png`. Pass when the items expose `menuitemradio` with the checked state.
- [ ] Lane 9. Both themes. Screenshot the open Appearance submenu in light and in dark. Save `contrast.png`. Pass when the dot, label, and icon are readable in both.
- [ ] Lane 10. Vietnamese labels. Open both submenus in Tiếng Việt. Save `vi-labels.png`. Pass when no English string remains and no label wraps.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from the user menu click to the menu being painted, read from a Chrome DevTools performance trace.
- [ ] Probe. Five clicks at trunk and five at head, interleaved, on the same machine.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median exceeds the trunk median by more than 16 ms.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 1, 3, and 9 screenshots into `docs/plans/media/p1-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of the change on a lane worktree. Save it as `docs/plans/media/p1-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P1 to the stack and the operator lands it bottom-up.

## Merge the desktop title bar and top bar into one row (P2)

**Depends on.** P1.

**Files.**

- [ ] Edit `apps/web/src/components/app-shell/title-bar.tsx`.
- [ ] Edit `apps/web/src/components/app-shell/top-bar.tsx`.
- [ ] Edit `apps/web/src/components/shell/sidebar-layout.tsx`.
- [ ] Edit `apps/web/src/routes/__root.tsx`.
- [ ] Edit `apps/desktop/src/bun/index.ts`.

**Build.**

- [ ] Set `titleBarStyle: "hiddenInset"` on macOS too in `apps/desktop/src/bun/index.ts`, with `trafficLightOffset` at `x: 16` and centered in a 40 px bar, as T3 Code does in `apps/desktop/src/window/DesktopWindow.ts`.
- [ ] Make `TitleBar` 40 px and show it on every desktop platform. On macOS it reserves 72 px on the left for the traffic lights and draws no window buttons. On Windows and Linux it keeps the minimize, maximize, and close buttons on the right.
- [ ] When the desktop shell is signed in, `TitleBar` takes the content of `TopBar`. That is the sidebar toggle, the brand mark with "Taekwondo UIT", a slot for the channel pill, and the `Taekwondo UIT / <page>` breadcrumb. `TopBar` then renders nothing on desktop. The browser keeps today's `TopBar`.
- [ ] Mark every button in the bar `electrobun-webkit-app-region-no-drag`. Double clicking empty space still toggles maximize.

**You see.**

- [ ] Windows shows one 40 px row from the sidebar toggle to the close button, matching the T3 Code screenshot. macOS shows the traffic lights at the left of that row.
- [ ] The sign-in screen on desktop shows the bar with only the brand and the window buttons.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Run `bun run check-types` and `bun run --filter web test`. No logic gains a test, because this PR moves markup only.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Sign in and open Attendance at trunk and at head. Save `two-rows-vs-one.png`. Pass when trunk shows two bars totalling 88 px and head shows one 40 px bar with the same controls.
- [ ] Lane 2. Drag the window by empty bar space, then double click it. Save `drag-maximize.png`. Pass when the window moves, then maximizes.
- [ ] Lane 3. Click minimize, maximize, restore, and close. Save `controls.png`. Pass when each acts on the window and the maximize icon swaps to restore.
- [ ] Lane 4. Toggle the sidebar from the bar. Save `sidebar-toggle.png`. Pass when the sidebar collapses and the window does not start a drag.
- [ ] Lane 5. Visit every page in `NAV`. Save `breadcrumbs.png`. Pass when the breadcrumb names the current page each time.
- [ ] Lane 6. Signed out on desktop. Save `login-bar.png`. Pass when the bar shows the brand and window buttons and no sidebar toggle.
- [ ] Lane 7. Browser build at `http://localhost:3001`. Save `browser.png`. Pass when the browser shows today's `TopBar` and no title bar.
- [ ] Lane 8. Narrow the window to 800 px. Save `narrow.png`. Pass when the breadcrumb truncates and the window buttons stay visible.
- [ ] Lane 9. Light and dark themes. Save `bar-themes.png`. Pass when the bar background and border match the rest of the shell in both.
- [ ] Lane 10. macOS. If no Mac is available, record that fact and attach a build log showing `trafficLightOffset` in the window options. Save `macos.png` when a Mac exists. Pass when the traffic lights sit centered in the bar and do not overlap the brand.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from launch to the first paint of the Attendance page, from the Electrobun log timestamps and a DevTools trace.
- [ ] Probe. Five cold launches at trunk and five at head, interleaved.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median exceeds the trunk median by more than 50 ms.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 1, 6, and 9 screenshots into `docs/plans/media/p2-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of the change on a lane worktree. Save it as `docs/plans/media/p2-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P2 to the stack and the operator lands it bottom-up.

## Install the Windows app per user in the folder the updater expects (P3)

**Depends on.** None.

**Files.**

- [ ] Edit `apps/desktop/installer/windows.nsi`.
- [ ] Edit the Windows installer step in `.github/workflows/release.yml`.

**Build.**

- [ ] Take a `/DCHANNEL=stable|canary` define. Install to `$LOCALAPPDATA\vn.taekwondouit.faceid\${CHANNEL}\app` with `RequestExecutionLevel user`. Electrobun's `resolveInstalledChannelRoot` refuses to update from anywhere else.
- [ ] Drop the directory page, because the folder is fixed. Write the uninstall and install keys under `HKCU`, one key per channel.
- [ ] Name the shortcuts "Taekwondo UIT Face ID" for stable and "Taekwondo UIT Face ID Nightly" for canary.
- [ ] In `.onInit`, if the other channel's `HKCU` uninstall key exists, run its `uninstall.exe /S` and wait. Only one channel stays installed.
- [ ] In `.onInit`, if the legacy `HKLM` key `Software\Microsoft\Windows\CurrentVersion\Uninstall\vn.taekwondouit.faceid` exists, run that `uninstall.exe /S` through `ExecShellWait` with the `runas` verb. This is the one admin prompt.
- [ ] Pass `/DCHANNEL=stable` from the existing workflow step until P4 adds canary.

**You see.**

- [ ] The installer opens with no admin prompt on a clean machine and installs to `%LOCALAPPDATA%\vn.taekwondouit.faceid\stable\app\bin\launcher.exe`.
- [ ] On a machine with 0.1.0 in Program Files, one admin prompt appears and the Program Files folder and its Start menu shortcut disappear.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Run `makensis /V2` locally with both channel values. Pass when both compile with no warnings.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Install trunk's 0.1.0 installer, then head's stable installer. Save `legacy-upgrade.png`. Pass when one admin prompt appears, Program Files is empty, and the app launches from `%LOCALAPPDATA%`.
- [ ] Lane 2. Clean install of the stable build. Save `clean-install.png`. Pass when no UAC prompt appears.
- [ ] Lane 3. Clean install of the canary build. Save `canary-install.png`. Pass when it lands in `...\canary\app` and the shortcut ends in "Nightly".
- [ ] Lane 4. Install stable, then canary. Save `switch-to-canary.png`. Pass when the stable folder, shortcuts, and `HKCU` key are gone.
- [ ] Lane 5. Install canary, then stable. Save `switch-to-stable.png`. Pass when the canary install is gone.
- [ ] Lane 6. Reinstall the same channel over itself while the app runs. Save `running.png`. Pass when the close-the-app prompt appears and Retry succeeds.
- [ ] Lane 7. Uninstall from Windows Settings. Save `uninstall.png`. Pass when the app folder, shortcuts, and `HKCU` keys are removed.
- [ ] Lane 8. Launch after install and sign in. Save `sign-in.png`. Pass when sign-in works and the camera opens.
- [ ] Lane 9. Run the installer in Vietnamese. Save `vi-installer.png`. Pass when every page reads in Vietnamese and nothing mentions choosing a folder.
- [ ] Lane 10. Standard user account with no admin rights. Save `standard-user.png`. Pass when the install completes.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from installer launch to the finish page.
- [ ] Probe. Three silent installs (`/S`) at trunk and three at head, interleaved, timed with `Measure-Command`.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median exceeds the trunk median by more than 20 percent. The legacy uninstall in lane 1 has its own budget of 30 seconds.

**Review gate.** None. P3 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P3 to the stack and the operator lands it bottom-up.

## Publish nightly and stable channels from CI (P4)

**Depends on.** P3.

**Files.**

- [ ] Edit `.github/workflows/release.yml`.
- [ ] Create `.github/scripts/release-version.mjs`.
- [ ] Create `.github/scripts/release-version.test.mjs`.
- [ ] Edit `apps/desktop/electrobun.config.ts`.

**Build.**

- [ ] Keep `changesets/action` on push to `canary` for the version PR and the changelog only. Remove its `publish-script`, so merging the version PR no longer tags or builds.
- [ ] Add `schedule` with `cron: "0 20,2,8,14 * * *"`, which is 03:00, 09:00, 15:00, and 21:00 in Vietnam. Skip the run when `canary` has no commits since the commit of the latest `faceid@*-nightly.*` tag.
- [ ] Add `workflow_dispatch` with `channel: nightly|stable`.
- [ ] `release-version.mjs` computes versions as a pure function of the `package.json` version and the existing tags. The nightly base is the `package.json` version when no stable tag for it exists, else its next patch. The counter is one more than the highest `faceid@<base>-nightly.N`. Stable takes the base of the latest nightly.
- [ ] A nightly writes the version into `apps/desktop/package.json` in the runner, builds with `build:canary`, and creates a prerelease tagged `faceid@0.1.1-nightly.3` titled `Nightly 0.1.1-nightly.3 (<short sha>)` with generated notes. The prerelease and every GitHub release stay private records for the team. Users only ever download from R2.
- [ ] A stable dispatch checks out the commit of the latest nightly tag, builds with `build:stable`, and creates `faceid@<base>` marked Latest. The notes are that version's `CHANGELOG.md` section, or generated notes when the section is missing.
- [ ] Attach the installers to the GitHub release as today, for all six platforms.
- [ ] Upload the installers, the `.tar.zst`, any `.patch` files, and the `<channel>-<platform>-update.json` files to `s3://${R2_BUCKET}/<channel>/` with `aws s3 cp --endpoint-url https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`. The AWS CLI is preinstalled on GitHub runners. Each run replaces the files in its channel's folder.
  - [ ] Upload every `update.json` last, after its tarball and patches. A client that checks mid-upload then never reads a manifest that points at a missing file, and a rerun converges to the same folder.
- [ ] Set `release.baseUrl` in `electrobun.config.ts` to `${process.env.UPDATES_URL}/${channel}`, with the channel taken from the build environment, and turn on `generatePatch`. A build with no `UPDATES_URL` leaves updates off, which covers dev and forks.
- [ ] Pass `/DCHANNEL` to `makensis` from the build channel.

**You see.**

- [ ] A manual nightly dispatch produces a private prerelease `faceid@0.1.1-nightly.1`, and `https://faceid.tku.io.vn/canary/canary-win-x64-update.json` serves the new hash.
- [ ] A second dispatch with no new commit logs `No changes since faceid@0.1.1-nightly.1` and builds nothing.
- [ ] A stable dispatch produces `faceid@0.1.1` marked Latest, built from the nightly's commit.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `release-version.test.mjs` covers no tags, a first nightly, a counter bump, a counter reset after stable, a version PR that bumped `package.json`, and stable taking the nightly base. Run `bun test .github/scripts`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe. Lanes dispatch the workflow on the PR branch with `gh workflow run release.yml --ref <head-branch>`.

- [ ] Lane 1. Regression lane against trunk. Merge a version PR at trunk and record that it tags and builds `faceid@<x>`. At head, record that the same merge only bumps the version. Save `version-pr.png`. Pass when head creates no tag from the version PR.
- [ ] Lane 2. Dispatch nightly. Save `nightly-release.png`. Pass when the prerelease and the six platform installers exist.
- [ ] Lane 3. Dispatch nightly again with no new commit. Save `nightly-skip.png`. Pass when the run skips the build jobs.
- [ ] Lane 4. Push a commit and dispatch nightly. Save `nightly-2.png`. Pass when the tag is `faceid@<base>-nightly.2`.
- [ ] Lane 5. Fetch `https://faceid.tku.io.vn/canary/canary-win-x64-update.json` with no auth, then the tarball it names. Save `nightly-json.png`. Pass when both return 200, the hash matches the tarball, and the GitHub release asset URL still returns 404 without auth.
- [ ] Lane 6. Dispatch stable. Save `stable-release.png`. Pass when the stable release is Latest and its commit equals the latest nightly's commit.
- [ ] Lane 7. Fetch `https://faceid.tku.io.vn/stable/stable-win-x64-update.json` with no auth. Save `stable-json.png`. Pass when it returns the new stable version and the canary folder is unchanged.
- [ ] Lane 8. Dispatch nightly after stable. Save `counter-reset.png`. Pass when the counter restarts at 1 on the next patch.
- [ ] Lane 9. Patch files. Save `patch.png`. Pass when the second nightly uploads a `.patch` file. If none appears, record the build log and set `generatePatch` back to off, per the agreed fallback.
- [ ] Lane 10. Install the nightly from lane 2 on Windows. Save `nightly-installed.png`. Pass when it lands in `...\canary\app` and launches.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall-clock minutes for the release workflow from start to the last upload.
- [ ] Probe. One trunk release run and one head stable dispatch at the same commit, read from `gh run view --json`.
- [ ] Baseline. Record the trunk run first.
- [ ] Rule. Fail when the head run takes more than 10 minutes longer than trunk. The skip path in lane 3 has an absolute budget of 2 minutes.

**Review gate.** None. P4 is not review-gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P4 to the stack and the operator lands it bottom-up.

## Show and run updates inside the app (P5)

**Depends on.** P2 and P4.

**Files.**

- [ ] Create `apps/desktop/src/bun/updates.ts`.
- [ ] Edit `apps/desktop/src/bun/index.ts`.
- [ ] Create `apps/web/src/lib/updates.ts`.
- [ ] Edit `apps/web/src/components/app-shell/title-bar.tsx`.
- [ ] Edit `apps/web/src/components/app-shell/app-sidebar.tsx`.
- [ ] Edit the `general` i18n message files.

**Build.**

- [ ] Name the data shape first. The host owns one `UpdateState`, a discriminated union of `idle`, `checking`, `available { version }`, `downloading { progress }`, `ready { version }`, and `error { message }`. It sits next to `AppInfo { version, channel, commit }`. The web side never infers state, it only renders what the host sends.
- [ ] In `updates.ts` on the host, wrap Electrobun's `Updater`. Check 15 seconds after launch and every 10 minutes after that. Never download or apply on its own. Skip checks on the `dev` channel.
- [ ] Push `AppInfo` and every `UpdateState` change to the page with `mainWindow.webview.executeJavascript`, as a `window` event. Accept `check`, `download`, and `restart` through the existing `host-message` channel.
- [ ] `apps/web/src/lib/updates.ts` exposes `useUpdates()` with `useSyncExternalStore`. It returns `null` in a browser.
- [ ] The title bar shows a "Nightly" pill on the canary channel. When the state is `available`, it shows an "Update to <version>" button. While downloading, the button shows the progress. When the state is `ready`, it shows "Restart to update".
- [ ] The sidebar footer shows `Version` with a tag icon and the short label, which is the version with `-nightly.` replaced by `.`, as in `0.1.1.3`. The tooltip shows the full version and the commit. The browser falls back to `__BUILD__`.

**You see.**

- [ ] An older nightly shows "Update to 0.1.1-nightly.4" in the title bar within 15 seconds of launch.
- [ ] Clicking it shows progress, then "Restart to update". Clicking that relaunches the app, and the sidebar then reads `0.1.1.4`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Create `apps/web/src/lib/__tests__/updates.test.ts` for the short label and for the rendered button text per `UpdateState`. Run `bun run --filter web test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe. Lanes install an older nightly from P4, then publish a newer one.

- [ ] Lane 1. Regression lane against trunk. Trunk has no updater, so record that fact. At head, launch the older nightly. Save `update-available.png`. Pass when the button appears within 15 seconds and the full flow ends on the new version.
- [ ] Lane 2. Click update and watch the download. Save `downloading.png`. Pass when progress increases to 100 and the label switches to restart.
- [ ] Lane 3. Click "Restart to update". Save `restarted.png`. Pass when the app relaunches, the sidebar shows the new short version, and the user is still signed in.
- [ ] Lane 4. Publish a newer nightly while the app runs. Save `poll.png`. Pass when the button appears within 10 minutes without a relaunch.
- [ ] Lane 5. Launch the latest version. Save `up-to-date.png`. Pass when no update button shows.
- [ ] Lane 6. Disconnect the network during a download. Save `offline.png`. Pass when the button shows an error state and a retry works after reconnecting.
- [ ] Lane 7. Stable channel. Save `stable.png`. Pass when no Nightly pill shows and the sidebar reads a three-part version.
- [ ] Lane 8. Take attendance while an update is ready. Save `no-auto-restart.png`. Pass when the app never restarts without a click.
- [ ] Lane 9. Browser build. Save `browser.png`. Pass when the browser shows no update button and the sidebar shows the commit.
- [ ] Lane 10. Patch path. Save `patch-download.png`. Pass when the Electrobun log shows a patch download when P4 lane 9 produced patches. Otherwise it shows a full download and the lane records why.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Idle CPU of the app over 15 minutes, which covers one launch check and one poll. Also the bytes each check downloads.
- [ ] Probe. Windows Performance Monitor on the main process at trunk and at head, interleaved.
- [ ] Baseline. Record the trunk average CPU first.
- [ ] Rule. Fail when the head average CPU exceeds trunk by more than 1 percentage point, or when one check downloads more than 4 KB.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 1, 2, and 3 screenshots into `docs/plans/media/p5-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of the change on a lane worktree. Save it as `docs/plans/media/p5-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P5 to the stack and the operator lands it bottom-up.

## Add About and updates with a channel switch (P6)

**Depends on.** P5.

**Files.**

- [ ] Create `apps/web/src/features/updates/components/about-dialog.tsx`.
- [ ] Edit `apps/web/src/features/staff/components/staff-menu.tsx`.
- [ ] Edit `apps/desktop/src/bun/updates.ts`.
- [ ] Edit the `general` i18n message files.

**Build.**

- [ ] Add an "About & updates" item to `UserMenu`, shown only in the desktop shell. It opens a `Dialog` with the full version, the channel, the commit, a "Check for updates" button, and a Stable or Nightly `Segmented` control.
- [ ] Picking the other channel opens an `AlertDialog`. It says the app downloads the other channel's installer, closes, replaces this install, and that the user will sign in again.
- [ ] On confirm, the host handles a `switch-channel` message. On Windows it downloads `https://faceid.tku.io.vn/<other channel>/win-<arch>-Taekwondo-UIT-Face-ID-Setup.exe` to the temp folder, starts it, and quits. On macOS and Linux it opens that installer's download URL in the browser.

**You see.**

- [ ] Switching from stable to nightly on Windows closes the app, runs the nightly installer, and opens the nightly app with the Nightly pill.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a case to `updates.test.ts` that maps each channel and platform to the installer URL. Run `bun run --filter web test`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Trunk has no channel switch, so record that fact. At head, switch stable to nightly. Save `to-nightly.png`. Pass when the nightly app opens and the stable install is gone.
- [ ] Lane 2. Switch nightly to stable. Save `to-stable.png`. Pass when the stable app opens and the nightly install is gone.
- [ ] Lane 3. Cancel the warning. Save `cancel.png`. Pass when nothing downloads and the control returns to the current channel.
- [ ] Lane 4. Check for updates when up to date. Save `check-none.png`. Pass when the dialog says the app is up to date.
- [ ] Lane 5. Check for updates when one exists. Save `check-found.png`. Pass when the title bar update button appears.
- [ ] Lane 6. Network off during the switch download. Save `switch-offline.png`. Pass when an error shows and the app stays open on its current channel.
- [ ] Lane 7. Keyboard only through the dialog and the warning. Save `keyboard.png`. Pass when every control is reachable and Escape closes each layer.
- [ ] Lane 8. Vietnamese. Save `vi.png`. Pass when the dialog and warning read fully in Vietnamese.
- [ ] Lane 9. Browser build. Save `browser.png`. Pass when the user menu has no About & updates item.
- [ ] Lane 10. Sign in after switching. Save `sign-in-after.png`. Pass when sign-in works on the new channel.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from the About & updates click to the dialog being painted. Trunk lacks the feature, so also time the switch from confirm to the new channel's window, which is the end state the user waits for.
- [ ] Probe. Five dialog opens at head, and the user menu open at trunk and head interleaved. Three timed switches at head.
- [ ] Baseline. Record the trunk user menu open time first.
- [ ] Rule. Fail when the dialog takes more than 100 ms to paint, or when a switch takes more than 90 seconds on a 50 Mbps link.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 1, 3, and 7 screenshots into `docs/plans/media/p6-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of the change on a lane worktree. Save it as `docs/plans/media/p6-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends P6 to the stack and the operator lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Reply to the operator with the report the execution playbook names.

## Appendix A. Prototype evidence

No prototype ran. The grilling session settled every product question, and the facts came from reading code.

- Electrobun's updater requires the app under `%LOCALAPPDATA%\<identifier>\<channel>`. The evidence is `resolveInstalledChannelRootForPlatform` in the bundled Electrobun 2.0.5 main process, which throws "The running application is outside its managed update directory".
- Electrobun fetches `<baseUrl>/<channel>-<platform>-update.json` with no auth header, so a private repo cannot host updates. The evidence is `checkForUpdateOperation` in the same bundle.
- Electrobun accepts only the `dev`, `canary`, and `stable` channels. The evidence is `isBuildEnvironment`.
- T3 Code checks 15 seconds after start, never auto-downloads, and promotes the latest nightly's commit to stable. The evidence is `apps/desktop/src/updates/DesktopUpdates.ts` and `.github/workflows/release.yml` in `pingdotgg/t3code`.

Unproven. Whether `generatePatch` fetches the previous release by itself. P4 lane 9 settles it.

## Appendix B. Alternatives rejected

- Keeping merge-the-version-PR as the stable trigger lost, because it ships a commit no nightly user ran.
- Making the repo public lost, because it exposes the source. A public R2 bucket serves the files instead, the way Claude Code serves its binaries from `downloads.claude.ai` while its source stays private.
- A public releases-only repo lost to R2. It needs a cross-repo token and still serves from GitHub.
- Shipping a GitHub token inside the app to read the private repo lost, because anyone could extract the token and read the source.
- GitHub `latest/download` links plus a rolling `nightly` tag lost to one R2 folder per channel, which is simpler. Private GitHub prereleases still keep the nightly history.
- curl and irm install scripts are out of scope for this program. They can be served from the same bucket in a later PR.
- Downloading the installer from the update button lost to in-place updates, which Electrobun already implements.
- Showing `0.1.1-nightly.3` in the sidebar lost because it is too wide. The sidebar shows `0.1.1.3` and the Nightly pill carries the channel.
- Back and forward arrows in the title bar lost, because the app has few pages.

## Appendix C. Risks

- The R2 bucket, its token, and the four repo settings must exist before P4's live lanes and any P5 lane. Only the operator can create them.
- The R2 token can overwrite every published update. Scope it to the one bucket, and keep it in repo secrets only.
- A custom domain in front of R2 may cache `update.json`. Electrobun adds a random query string to each check, which defeats the cache. The P4 owner confirms this in lane 5.
- Users on 0.1.0 in Program Files must install the first new build by hand once. P3 removes the old install.
- PR #20 moved `rcedit` into the `postBuild` hook `apps/desktop/scripts/name-exes.ts`, so the update tarball carries version info and the "cottontail" risk is gone. That hook passes the app version as the Windows file version, which must be numeric. A nightly version such as `0.1.3-nightly.2` will likely fail there. The P4 owner maps it to a numeric file version, for example `0.1.3.2`.
- Both channels serve the page on port 47821. That is safe while only one channel is installed, which P3 enforces.
- macOS and Linux updates are published but untested by hand, as agreed. P2 lane 10 records whether a Mac was available.
- `control-ui` from `cursor-team-kit` is not installed here. Live lanes drive the app through the repo's `verify-tku-face-id` skill instead.
- Lanes need Windows, so they run in local worktrees rather than cloud VMs, which limits how many run at once.

## Appendix D. Links and reading list

- Read `apps/desktop/src/bun/index.ts`, `apps/desktop/installer/windows.nsi`, and `.github/workflows/release.yml` before editing.
- Read T3 Code's `apps/desktop/src/updates/DesktopUpdates.ts`, `apps/desktop/src/window/DesktopWindow.ts`, and `.github/workflows/release.yml` for the reference behavior.
- Read `D:/dev/kyorbit/src/components/user/user-nav.tsx` and `D:/dev/kyorbit/src/components/ui/dropdown-menu.tsx` for the menu style.
- P4 and P5 get `pstack/skills/how/SKILL.md` before building and `pstack/skills/interrogate/SKILL.md` before review, because they decide the release contract and the update state machine.
- Keep the decision trail per `pstack/skills/show-me-your-work/SKILL.md` locally.
