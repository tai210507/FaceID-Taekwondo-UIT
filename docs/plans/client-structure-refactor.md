# Client structure refactor plan

This program moves `apps/web/src` onto the folder structure that `D:/dev/conduit` uses for its client. The app does not change for club staff. Every page, label and flow stays the same, and the parity journey in C1 proves that pixel for pixel. The next maintainer gets a fixed place for each kind of code. Routes compose features, features own one domain each, Convex is reached only through `services/`, and shared code sits in `components/` and `lib/`. Lint and one structure test enforce the rule, so a misplaced import fails with the fix in its message. The work lands as six commits, C1 through C6, on `refactor/clean-ai-slops`. One PR merges that branch into `canary` at the end.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program follows the build and verify steps of `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/poteto-mode/playbooks/autopilot-stack.md`, with commits in place of PRs. Each unit is one commit on `refactor/clean-ai-slops`, built on the commit before it. No unit opens a PR. Once C6 is verified, the operator opens one PR from the branch into `canary`. No commit is review-gated, because none changes an interaction. The Regression lane's pixel diff stands in for the review.

Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

### The target tree

Every commit moves the tree one step closer to this shape. Conduit's `app/` maps to `routes/`, because TanStack Router generates `routeTree.gen.ts` from that folder.

```text
apps/web/src/
  main.tsx  env.ts  build.d.ts  index.css  routeTree.gen.ts
  routes/                                   composes features and the shell, holds no feature logic
    __root.tsx  login.tsx
    _app/route.tsx  _app/index.tsx  _app/members.tsx  _app/settings.tsx
  features/
    auth/components/                        sign-in-form.tsx, sign-in-lock-on.tsx, sign-in-clock.tsx
    attendance/components/                  camera-panel.tsx, roster.tsx, summary.tsx, arrival-chart.tsx,
                                            arrivals-panel.tsx, today-panel.tsx (TodayPanel, TodayRail)
    attendance/lib/                         use-auto-mark.ts, arrivals.ts, __tests__/arrivals.test.ts
    members/components/                     members-view.tsx, member-table.tsx, delete-members-dialog.tsx,
                                            register-dialog.tsx, members-count.tsx
    sheets/components/                      sheet-card.tsx, switch-sheet-dialog.tsx, sheet-status.tsx
    device/components/                      device-card.tsx (DeviceCard, DeviceSlider)
    staff/components/                       staff-menu.tsx, staff-gate.tsx, staff-no-access.tsx
    updates/components/                     about-dialog.tsx, update-button.tsx, version-row.tsx
    updates/lib/                            update-button.ts, __tests__/updates.test.ts
  services/                                 the only code that imports convex/react, the generated api,
    attendance/hooks.ts                     or the auth client
    members/hooks.ts
    sheets/hooks.ts                         also spreadsheetUrl
    staff/hooks.ts                          useMe, StaffContext, useStaff
    auth/client.ts  auth/hooks.ts
    updates/hooks.ts                        the desktop host bridge: useUpdates, sendUpdateAction, switchChannel
  components/                               used by two or more features, or by the shell
    app-shell/app-sidebar.tsx               AppSidebar, AppSidebarProvider, AppSidebarHeader, AppSidebarNav, ...
    app-shell/top-bar.tsx  title-bar.tsx  bottom-nav.tsx
    command-menu.tsx  camera-view.tsx  present-at.tsx  panel.tsx  brackets.tsx  brand.tsx
    loader.tsx  page-header.tsx  segmented.tsx  skeleton-rows.tsx  theme-toggle.tsx  language-switcher.tsx
  lib/                                      pure helpers and cross-feature hooks
    face/                                   moved from src/face, tests and parity/ unchanged
    i18n.tsx  errors.tsx  club-date.ts  fold.ts  external-links.ts  nav.ts  device-settings.ts  desktop.ts
    __tests__/i18n.test.ts
  messages/en/general.json  messages/vi/general.json
```

The feature dependency table starts empty except for one edge. `staff` may import `updates`, because the staff menu opens the About dialog. Every other cross-feature need is composed by a route.

| Feature      | May import |
| ------------ | ---------- |
| `auth`       | none       |
| `attendance` | none       |
| `members`    | none       |
| `sheets`     | none       |
| `device`     | none       |
| `staff`      | `updates`  |
| `updates`    | none       |

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to the operator, then stop. Start execution only on the operator's explicit go.
- [ ] Confirm C0. The shadcn sidebar migration is commit `e28bd28` on `refactor/clean-ai-slops`, and C1 builds on it.
- [ ] Read these at program start. Re-read them at every tick.
  - [ ] `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/poteto-mode/playbooks/autopilot-stack.md`
  - [ ] `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/swarm/SKILL.md`
  - [ ] `.claude/skills/verify-tku-face-id/SKILL.md`, the control skill for this app
  - [ ] `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/principle-build-the-lever/SKILL.md`
  - [ ] `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/principle-sequence-verifiable-units/SKILL.md`
  - [ ] `C:/Users/Admin/.claude/plugins/cache/cursor-plugins/pstack/0.15.34/skills/principle-outcome-oriented-execution/SKILL.md`
  - [ ] `D:/dev/conduit/.agents/skills/conduit-structure/SKILL.md` and `D:/dev/conduit/.agents/skills/conduit-components/SKILL.md`
- [ ] On the operator's go, arm the audit tick as `/loop 1h` with the tick prompt below. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook. Audit the operation against it and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On the operator's hold or stand-down, send every owner a zero-writes order at once.

### Spawn owners

- [ ] Spawn one owner per commit, in series. Owners run on the `feature, refactoring` role model from `~/.claude/rules/pstack-models.md`. An owner starts only after the commit before it has a clean verdict.
- [ ] Follow this order. Every commit lands on `refactor/clean-ai-slops`. Nothing branches.
  - [ ] C1 after C0.
  - [ ] C2 after C1.
  - [ ] C3 after C2.
  - [ ] C4 after C3.
  - [ ] C5 after C4.
  - [ ] C6 after C5.
- [ ] Hold the file boundaries. Every commit touches only `apps/web/**`, `vite.config.ts`, `docs/**` and `.claude/skills/**`. No commit touches `packages/backend/**`, `packages/ui/**` or `apps/desktop/**`.
- [ ] Hold the formatting boundary. Run `vp fmt` only on the files a commit touches, never repo-wide. A repo-wide run rewrote 38 files from CRLF to LF in this session's sidebar work.
- [ ] Hold the review gate. No commit changes an interaction, so none waits for an operator review. A nonzero pixel diff in Lane 1 is a defect, not a review item.

### Commit mechanics, for every commit

- [ ] Work in the main checkout on `refactor/clean-ai-slops`. Never force-push. Push the branch only on the operator's word.
- [ ] Run the repo's lint and typecheck before each commit. That is `bun run lint` and `bun run check-types` at the repo root. Commit with hooks on.
- [ ] Run `/deslop` before each commit.
- [ ] Fix a defect found during a commit's verdict with `git commit --amend`, before the next owner starts. The branch is unpushed, so this rewrites nothing shared. Once the next commit exists, a fix is a new commit on top.
- [ ] Leave `canary` out until the end. Merge it into the branch once, before the final PR, and rerun the ten lanes on the merge commit.

### Verdict, for every commit

- [ ] A full swarm runs once, at the commit's SHA, per `swarm/SKILL.md`. One gates lane. The ten live lanes from the commit's **Verify, live** block. The perf lane from its **Verify, perf** block. Two or more audit lanes, each with its own focus, that read the diff and the receipts and distrust the commit message. The root audits the receipts before the verdict.
- [ ] An amend gets a single verifier at the new SHA, unless it adds new behavior or a large new diff.
- [ ] Clean only when every lane is `PASS`. Findings go back to the owner, including a defect that a lane filed as a note.

### Boot recipe, for every live lane

Convex's local backend binds the fixed ports 3210 and 3211, so only one harness runs per machine. Lanes run one after another against a single harness at the commit. They do not run in parallel. Drive with the Playwright helpers in `.claude/skills/verify-tku-face-id/scripts/verify.ts`.

- [ ] Check out the commit's SHA. The Regression lane also runs the parent commit, from `git worktree add ../tku-baseline <parent SHA>`, one harness at a time.
- [ ] Run `bun install`. Then run `node .claude/skills/verify-tku-face-id/scripts/verify.ts launch --fresh > .verify/launch.out 2>&1 < /dev/null`. Wait for `READY` in `.verify/launch.out` and a full `PASS` from `doctor`.
- [ ] Deliver input only through Playwright role and label selectors, as `verify.ts` journeys do. Read-only diagnostics are `verify.ts doctor`, `.verify/logs/convex.log`, `.verify/logs/web.log` and `convex data <table>`.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.
- [ ] Run `verify.ts cleanup --wipe-db` after the last lane.

### The ten lanes

Each commit's **Verify, live** block runs these ten lanes at its SHA. They are defined once here so every commit gates on the same scenarios.

- L1. Regression lane against trunk. Here trunk is the parent commit. Run `verify.ts drive parity` at the parent and at the commit, then `node apps/web/scripts/compare-shots.ts <parent dir> <commit dir>`. Pass when every screen pair differs by 0 pixels outside the masked clock regions.
- L2. Run `verify.ts drive auth`. Pass when `result.json` has `ok: true`.
- L3. Run `verify.ts drive settings`. Pass when `result.json` has `ok: true`.
- L4. Run `verify.ts drive face` with `.verify/fixtures/person-a.y4m` and `person-b.y4m`. Pass when `result.json` has `ok: true` and exactly one attendance row exists for `VERIFY-A`.
- L5. Sidebar. Sign in as a manager. Collapse with the top-bar toggle, reload, then press Ctrl+B. Pass when the container is 48 px after the reload and 240 px after Ctrl+B.
- L6. Command menu. Press Ctrl+K, type the seeded member's name and press Enter. Pass when the members page shows that member.
- L7. Phone width. Resize to 390 x 800. Tap each of the three bottom-nav items. Pass when each page heading shows and the sidebar container is hidden.
- L8. English. Switch the language to English in the staff menu. Visit all three pages. Pass when no visible text matches a message key pattern such as `shell.` or `general.`.
- L9. Attendance role. Sign in as an `attendance` account. Pass when the members page has no delete control and the settings page has no Sheet switch button.
- L10. Desktop shell. Build the bundle against the harness and start Electrobun per the skill's Desktop section. Connect over CDP and click the title-bar toggle. Pass when the sidebar collapses and its top edge sits at y 40. Never save a screenshot of the live camera.

## Build the move codemod and the parity journey (C1)

**Depends on.** C0.

**Files.**

- [ ] Create `apps/web/scripts/move.ts`.
- [ ] Create `apps/web/scripts/moves.ts`.
- [ ] Create `apps/web/scripts/__tests__/move.test.ts`.
- [ ] Create `apps/web/scripts/compare-shots.ts`.
- [ ] Edit `.claude/skills/verify-tku-face-id/scripts/verify.ts`.
- [ ] Create `.claude/skills/verify-tku-face-id/features/parity.md`.
- [ ] Create `apps/web/.oxlintrc.json`, or edit `vite.config.ts` `lint`, whichever `vp lint` reads with `overrides`.
- [ ] Move `apps/web/src/lib/face/**` to `apps/web/src/lib/face/**` with the codemod.

**Build.**

- [ ] `moves.ts` exports one ordered table of `[from, to]` paths. Each later commit appends its rows.
- [ ] `move.ts` applies the table. For each row whose `from` exists, it runs `git mv`. Then it rewrites every `@/` specifier and every relative specifier that resolves to a moved file, in `apps/web/src/**`, `apps/web/scripts/**`, `docs/**/*.md` and `.claude/skills/**`. A row whose `to` already exists is skipped, so a second run changes nothing.
- [ ] `move.ts` runs `vp fmt` on the files it wrote, and only those.
- [ ] Add a `parity` journey to `JOURNEYS` in `verify.ts`. It seeds one manager and one member, then saves one full-page screenshot per screen. The screens are login, attendance, members, settings, the command menu, and the sidebar collapsed. Each runs at 1280 x 800 and 390 x 800. It masks the login clock and the date line.
- [ ] `compare-shots.ts` diffs two screenshot folders pixel by pixel and prints one line per screen with the count of differing pixels.
- [ ] Prove that `vp lint` honors `overrides` with `no-restricted-imports`. Add a probe rule that bans `convex/react` in `src/routes/**`, see the seven errors, then remove the rule. If `vite.config.ts` drops `overrides`, put the config in `apps/web/.oxlintrc.json` and point `vp lint` at it.
- [ ] Move `face/` to `lib/face/` with the codemod as the first real unit.

**You see.**

- [ ] `bun apps/web/scripts/move.ts` prints `moved src/face -> src/lib/face` once, and `nothing to move` on a second run.
- [ ] `git grep -n '@/face/'` prints nothing.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `move.test.ts` covers a moved file with an `@/` importer, a relative importer, a Markdown path reference, and a second run that writes nothing. Run `bun run --filter web test`.
- [ ] The face tests pass from their new home, `lib/face/match.test.ts`, `lib/face/tracker.test.ts` and `lib/face/parity/parity.test.ts`. Run `bun run --filter web test`.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. C0 has no `parity` journey, so copy the journey from C1 into the baseline worktree and run it against C0's app. Run L1. Save `c1-parity-diff.png`. Pass when every screen differs by 0 pixels.
- [ ] Lane 2. Run L2. Save `c1-auth.png`. Pass when `ok: true`.
- [ ] Lane 3. Run L3. Save `c1-settings.png`. Pass when `ok: true`.
- [ ] Lane 4. Run L4. Save `c1-face.png`. Pass when `ok: true` and one row exists. This lane carries the `face/` move.
- [ ] Lane 5. Run L5. Save `c1-sidebar.png`. Pass when widths are 48 and 240.
- [ ] Lane 6. Run L6. Save `c1-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c1-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c1-english.png`. Pass when no message key shows.
- [ ] Lane 9. Run L9. Save `c1-attendance-role.png`. Pass when both controls are absent.
- [ ] Lane 10. Run L10. Save `c1-desktop.png`. Pass when the sidebar top is at y 40.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js` after `vp build`, and the bytes of the entry chunk.
- [ ] Probe. Build the parent, the commit, the parent, the commit, the parent, the commit, from the main checkout and the baseline worktree. Gzip each JS file with `gzip -9 -c | wc -c` and sum.
- [ ] Baseline. Record the trunk total and entry bytes first.
- [ ] Rule. Fail when the commit total or entry exceeds the parent by more than 1 percent. A move changes no code, so any growth is a defect to explain.

**Review gate.** None. C1 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C1 sits on `refactor/clean-ai-slops` directly on top of C0.

## Route every Convex call through services (C2)

**Depends on.** C1.

**Files.**

- [ ] Create `apps/web/src/services/attendance/hooks.ts`.
- [ ] Create `apps/web/src/services/members/hooks.ts`.
- [ ] Create `apps/web/src/services/sheets/hooks.ts`.
- [ ] Create `apps/web/src/services/staff/hooks.ts`.
- [ ] Create `apps/web/src/services/auth/hooks.ts`.
- [ ] Create `apps/web/src/services/updates/hooks.ts`.
- [ ] Edit `apps/web/scripts/moves.ts`.
- [ ] Edit every file that imports `convex/react` or `@workspace/backend/convex/_generated/api` today. There are 14 such files besides `main.tsx`. Appendix E lists the functions they call. `login.tsx` imports only `useConvexAuth`, which moves to `services/auth/hooks.ts`.
- [ ] Delete `apps/web/src/lib/attendance.ts`, `lib/auth-client.ts` and `lib/staff.tsx`. Their exports move to `services/`.
- [ ] Edit the lint config from C1.

**Build.**

- [ ] Codemod rows move `lib/auth-client.ts` to `services/auth/client.ts`, `lib/attendance.ts` to `services/attendance/hooks.ts`, and `lib/staff.tsx` to `services/staff/hooks.ts`.
- [ ] Add one named hook per Convex function the client calls. There are 14, listed in Appendix E. Each hook is one line over `useQuery`, `useMutation` or `useAction`, named for what the caller gets, as `useEnrolledMembers` and `useRetrySheet`.
- [ ] Move the host bridge half of `lib/updates.ts` (`useUpdates`, `sendUpdateAction`, `switchChannel`) to `services/updates/hooks.ts`. The pure half (`updateButton`, `checkStatus`, `switchStatus`, `shortVersion`) stays in `lib/updates.ts` until C5.
- [ ] Move `spreadsheetUrl` from `lib/external-links.ts` to `services/sheets/hooks.ts`.
- [ ] Replace every direct Convex call site with its hook.
- [ ] Add the lint rule. Outside `src/services/**`, importing `convex/react`, `@workspace/backend/convex/_generated/api` or `@/services/auth/client` fails with "Reach Convex through a hook in services/<domain>/hooks.ts." `main.tsx` is exempt for `ConvexBetterAuthProvider`.

**You see.**

- [ ] `git grep -nE 'from "convex/react"|_generated/api"' apps/web/src -- ':!apps/web/src/services' ':!apps/web/src/main.tsx'` prints nothing.
- [ ] `bun run lint` prints no `no-restricted-imports` error.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `lib/__tests__/updates.test.ts` imports the pure half from `lib/updates.ts` and still passes. Run `bun run --filter web test`.
- [ ] `bun run check-types` passes. It catches a hook whose return type drifted from the call site.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run L1 with trunk at C1. Save `c2-parity-diff.png`. Pass when every screen differs by 0 pixels.
- [ ] Lane 2. Run L2. Save `c2-auth.png`. Pass when `ok: true`. This lane carries the auth client move.
- [ ] Lane 3. Run L3. Save `c2-settings.png`. Pass when `ok: true` and `sheetSettings` stays empty.
- [ ] Lane 4. Run L4. Save `c2-face.png`. Pass when `ok: true` and one row exists. This lane carries `useMarkAttendance` and `useRegisterMember`.
- [ ] Lane 5. Run L5. Save `c2-sidebar.png`. Pass when widths are 48 and 240 and the members badge shows 1.
- [ ] Lane 6. Run L6. Save `c2-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c2-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c2-english.png`. Pass when no message key shows.
- [ ] Lane 9. Run L9. Save `c2-attendance-role.png`. Pass when both controls are absent. This lane carries `useStaff`.
- [ ] Lane 10. Run L10. Save `c2-desktop.png`. Pass when the About dialog opens from the staff menu and shows a version. This lane carries `useUpdates`.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js`, and the entry chunk.
- [ ] Probe. The interleaved build probe from C1, with trunk at C1.
- [ ] Baseline. Record C1's total and entry bytes first.
- [ ] Rule. Fail when the commit exceeds the baseline by more than 1 percent.

**Review gate.** None. C2 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C2 sits on `refactor/clean-ai-slops` directly on top of C1.

## Move feature components into features (C3)

**Depends on.** C2.

**Files.**

- [ ] Edit `apps/web/scripts/moves.ts`.
- [ ] Move `components/attendance/{camera-panel,roster,summary}.tsx` to `features/attendance/components/`.
- [ ] Move `components/attendance/use-auto-mark.tsx` to `features/attendance/lib/use-auto-mark.ts`.
- [ ] Move `components/arrival-chart.tsx` to `features/attendance/components/arrival-chart.tsx`.
- [ ] Move `lib/arrivals.ts` and `lib/__tests__/arrivals.test.ts` to `features/attendance/lib/`.
- [ ] Move `components/register-dialog.tsx` to `features/members/components/register-dialog.tsx`.
- [ ] Move `components/about-dialog.tsx` to `features/updates/components/about-dialog.tsx`.
- [ ] Move `components/shell/user-menu.tsx` to `features/staff/components/staff-menu.tsx`.
- [ ] Edit the lint config.

**Build.**

- [ ] Append the rows above to `moves.ts` and run the codemod. The commit holds no hand edits besides the table, the lint config and the rename of `UserMenu` to `StaffMenu`.
- [ ] Add the feature boundary rules, one override per feature. A feature may import only itself and its row in the dependency table. The message names the fix, as in "features/<name> imports only <list>. Move code a second feature needs up to components/ or lib/, or add the edge in apps/web/.oxlintrc.json."
- [ ] Add the layer rule. `src/components/**` and `src/lib/**` may not import `@/features/**`. `src/services/**` may not import `@/features/**` or `@/components/**`.

**You see.**

- [ ] `ls apps/web/src/components/attendance` fails with no such directory.
- [ ] `bun run lint` passes with the new boundary rules on.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `features/attendance/lib/__tests__/arrivals.test.ts` passes from its new home. Run `bun run --filter web test`.
- [ ] `move.test.ts` still passes, and a second codemod run prints `nothing to move`.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run L1 with trunk at C2. Save `c3-parity-diff.png`. Pass when every screen differs by 0 pixels.
- [ ] Lane 2. Run L2. Save `c3-auth.png`. Pass when `ok: true`. This lane carries the staff menu sign-out.
- [ ] Lane 3. Run L3. Save `c3-settings.png`. Pass when `ok: true`.
- [ ] Lane 4. Run L4. Save `c3-face.png`. Pass when `ok: true` and one row exists. This lane carries the camera panel and register dialog moves.
- [ ] Lane 5. Run L5. Save `c3-sidebar.png`. Pass when widths are 48 and 240.
- [ ] Lane 6. Run L6. Save `c3-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c3-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c3-english.png`. Pass when no message key shows.
- [ ] Lane 9. Run L9. Save `c3-attendance-role.png`. Pass when both controls are absent.
- [ ] Lane 10. Run L10. Save `c3-desktop.png`. Pass when the About dialog opens from the staff menu.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js`, and the entry chunk.
- [ ] Probe. The interleaved build probe from C1, with trunk at C2.
- [ ] Baseline. Record C2's total and entry bytes first.
- [ ] Rule. Fail when the commit exceeds the baseline by more than 1 percent.

**Review gate.** None. C3 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C3 sits on `refactor/clean-ai-slops` directly on top of C2.

## Thin the routes to compositions (C4)

**Depends on.** C3.

**Files.**

- [ ] Edit `apps/web/src/routes/_app/members.tsx`.
- [ ] Create `apps/web/src/features/members/components/members-view.tsx`, `member-table.tsx` and `delete-members-dialog.tsx`.
- [ ] Edit `apps/web/src/routes/_app/settings.tsx`.
- [ ] Create `apps/web/src/features/sheets/components/sheet-card.tsx` and `switch-sheet-dialog.tsx`.
- [ ] Create `apps/web/src/features/device/components/device-card.tsx`.
- [ ] Edit `apps/web/src/routes/login.tsx`.
- [ ] Create `apps/web/src/features/auth/components/sign-in-form.tsx`, `sign-in-lock-on.tsx` and `sign-in-clock.tsx`.
- [ ] Edit `apps/web/src/routes/_app/index.tsx`.
- [ ] Create `apps/web/src/features/attendance/components/arrivals-panel.tsx`.
- [ ] Edit `apps/web/src/routes/_app/route.tsx`.
- [ ] Create `apps/web/src/features/staff/components/staff-gate.tsx` and `staff-no-access.tsx`.
- [ ] Edit the lint config.

**Build.**

- [ ] Cut each component out of its route file into the feature file above, unchanged except for its export. `MembersPage` becomes `MembersView`, `EmptyState` becomes `MemberTableEmpty`, `SheetCard`, `SwitchSheetDialog`, `DeviceCard`, `SliderField` as `DeviceSlider`, `LoginPage` body as `SignInForm`, `Field` and `Row` as `SignInField` and `SignInRow`, `LockOn` as `SignInLockOn`, `ClubClock` as `SignInClock`, `ArrivalsPanel`, `NoAccess` as `StaffNoAccess`.
- [ ] Move the sign-in gate in `AppLayout` (`useConvexAuth`, `api.staff.me`, the `Navigate` and the role check) into `StaffGate`, which renders its children inside `StaffContext`.
- [ ] Each route file keeps its `createFileRoute` call and returns a composition of features and components.
- [ ] Add the route rule. `src/routes/**` may not import `@/services/**`, `convex/react` or the generated api.

**You see.**

- [ ] `wc -l apps/web/src/routes/**/*.tsx` shows each route under 60 lines.
- [ ] `bun run lint` passes with the route rule on.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `bun run check-types` passes, and `routeTree.gen.ts` regenerates with no diff after `vp build`.
- [ ] `bun run --filter web test` passes.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run L1 with trunk at C3. Save `c4-parity-diff.png`. Pass when every screen differs by 0 pixels.
- [ ] Lane 2. Run L2. Save `c4-auth.png`. Pass when `ok: true`. This lane carries `SignInForm` and `StaffGate`, including the signed-out redirect and the wrong-password error.
- [ ] Lane 3. Run L3. Save `c4-settings.png`. Pass when `ok: true`. This lane carries `SheetCard` and `DeviceCard`.
- [ ] Lane 4. Run L4. Save `c4-face.png`. Pass when `ok: true` and one row exists.
- [ ] Lane 5. Run L5. Save `c4-sidebar.png`. Pass when widths are 48 and 240.
- [ ] Lane 6. Run L6. Save `c4-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c4-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c4-english.png`. Pass when no message key shows.
- [ ] Lane 9. Run L9. Save `c4-attendance-role.png`. Pass when both controls are absent. This lane carries the member delete dialog and the Sheet switch dialog.
- [ ] Lane 10. Run L10. Save `c4-desktop.png`. Pass when the sidebar top is at y 40 and a no-access account sees `StaffNoAccess`.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js`, and the entry chunk.
- [ ] Probe. The interleaved build probe from C1, with trunk at C3.
- [ ] Baseline. Record C3's total and entry bytes first.
- [ ] Rule. Fail when the commit exceeds the baseline by more than 1 percent.

**Review gate.** None. C4 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C4 sits on `refactor/clean-ai-slops` directly on top of C3.

## Compose the shell in the routes (C5)

**Depends on.** C4.

**Files.**

- [ ] Edit `apps/web/scripts/moves.ts`.
- [ ] Move `components/shell/sidebar.tsx` to `components/app-shell/app-sidebar.tsx`.
- [ ] Move `components/shell/{top-bar,bottom-nav}.tsx` and `components/title-bar.tsx` to `components/app-shell/`.
- [ ] Move `components/shell/today-panel.tsx` to `features/attendance/components/today-panel.tsx`.
- [ ] Create `apps/web/src/features/sheets/components/sheet-status.tsx`.
- [ ] Create `apps/web/src/features/members/components/members-count.tsx`.
- [ ] Create `apps/web/src/features/updates/components/version-row.tsx` and `update-button.tsx`.
- [ ] Move `lib/updates.ts` to `features/updates/lib/update-button.ts`, and `lib/__tests__/updates.test.ts` to `features/updates/lib/__tests__/updates.test.ts`.
- [ ] Create `apps/web/src/lib/desktop.ts`.
- [ ] Edit `apps/web/src/routes/__root.tsx` and `apps/web/src/routes/_app/route.tsx`.

**Build.**

- [ ] Run the codemod for the moves.
- [ ] Split `AppSidebar` into parts that take `children`. They are `AppSidebar`, `AppSidebarHeader`, `AppSidebarContent`, `AppSidebarSearch`, `AppSidebarNav` and `AppSidebarFooter`. `AppSidebarNav` takes a `badges` map of nodes keyed by `NavPath`.
- [ ] Cut `SheetStatus` out of the sidebar into `features/sheets`, `BuildVersion` into `features/updates` as `VersionRow`, and `UpdateButton` out of `title-bar.tsx` into `features/updates`.
- [ ] Rename `RailTurnout` to `TodayRail`.
- [ ] Move `IS_DESKTOP` from `top-bar.tsx` to `lib/desktop.ts`.
- [ ] `_app/route.tsx` assembles the sidebar as below. `__root.tsx` passes `<UpdateButton />` into `TitleBar` as a child.

  ```tsx
  <AppSidebar>
    <AppSidebarHeader />
    <AppSidebarContent>
      <AppSidebarSearch />
      <AppSidebarNav badges={{ "/members": <MembersCount />, "/settings": <SheetMissingDot /> }} />
      <TodayPanel />
    </AppSidebarContent>
    <AppSidebarFooter>
      <SheetStatus />
      <VersionRow />
      <StaffMenu />
    </AppSidebarFooter>
  </AppSidebar>
  ```

**You see.**

- [ ] `ls apps/web/src/components/shell` fails with no such directory.
- [ ] `git grep -n '@/features' apps/web/src/components apps/web/src/lib` prints nothing.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `features/updates/lib/__tests__/updates.test.ts` passes from its new home. Its relative import of `apps/desktop/src/bun/installer-url` is rewritten by the codemod. Run `bun run --filter web test`.
- [ ] `bun run lint` and `bun run check-types` pass.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run L1 with trunk at C4. Save `c5-parity-diff.png`. Pass when every screen differs by 0 pixels, including the collapsed sidebar.
- [ ] Lane 2. Run L2. Save `c5-auth.png`. Pass when `ok: true`.
- [ ] Lane 3. Run L3. Save `c5-settings.png`. Pass when `ok: true` and the sidebar Sheet status reads not connected.
- [ ] Lane 4. Run L4. Save `c5-face.png`. Pass when `ok: true` and the sidebar's today count reads 1 after the mark.
- [ ] Lane 5. Run L5. Save `c5-sidebar.png`. Pass when widths are 48 and 240, the members badge shows 1 and the collapsed rail shows `TodayRail`.
- [ ] Lane 6. Run L6. Save `c5-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c5-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c5-english.png`. Pass when no message key shows.
- [ ] Lane 9. Run L9. Save `c5-attendance-role.png`. Pass when both controls are absent.
- [ ] Lane 10. Run L10. Save `c5-desktop.png`. Pass when the title bar shows the toggle, the breadcrumb and the update button state the host reports.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js`, and the entry chunk.
- [ ] Probe. The interleaved build probe from C1, with trunk at C4.
- [ ] Baseline. Record C4's total and entry bytes first.
- [ ] Rule. Fail when the commit exceeds the baseline by more than 1 percent.

**Review gate.** None. C5 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C5 sits on `refactor/clean-ai-slops` directly on top of C4.

## Enforce component families and write the structure skills (C6)

**Depends on.** C5.

**Files.**

- [ ] Create `apps/web/src/__tests__/structure.test.ts`.
- [ ] Create `apps/web/src/components/brackets.tsx`.
- [ ] Edit `apps/web/src/components/panel.tsx`.
- [ ] Create `apps/web/src/components/theme-toggle.tsx` and `language-switcher.tsx`.
- [ ] Delete `apps/web/src/components/preferences.tsx`.
- [ ] Edit `apps/web/src/components/app-shell/top-bar.tsx`.
- [ ] Create `.claude/skills/tku-structure/SKILL.md`.
- [ ] Create `.claude/skills/tku-components/SKILL.md`.
- [ ] Edit `.claude/skills/verify-tku-face-id/features/*.md` and `docs/migration-plan.md`.
- [ ] Delete `apps/web/scripts/move.ts`, `moves.ts` and `__tests__/move.test.ts`.

**Build.**

- [ ] `structure.test.ts` walks `src/components/**/*.tsx` and `src/features/**/components/**/*.tsx`. It fails when an exported component's name does not start with its file's family, using the `familyOf` rule from conduit's `eslint-rules/family-prefix.mjs`. The failure names the file to move the component to.
- [ ] Fix every name it reports. `Brackets` moves to `brackets.tsx`. `LanguageSwitcher` and `ThemeToggle` get their own files. `SidebarToggle` and `Breadcrumb` become `TopBarToggle` and `TopBarBreadcrumb`.
- [ ] Write `tku-structure` from conduit's `conduit-structure`, cut to this app. It covers the target tree, the dependency table, the services rule, and where a new file goes.
- [ ] Write `tku-components` from conduit's `conduit-components`, cut to this app. It covers families, composition in routes, parts that wrap `@workspace/ui`, and `data-*` state.
- [ ] Update every path in the verify skill's feature files and in `docs/migration-plan.md`.
- [ ] Delete the codemod. The refactor is done, and the git history keeps it.

**You see.**

- [ ] `bun run --filter web test` prints the structure test as passing.
- [ ] `git grep -nE 'components/shell|src/face/|lib/auth-client|lib/staff' -- docs .claude apps/web` prints nothing.

**Verify, unit.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] `structure.test.ts` fails on a scratch component named `Wrong` in `panel.tsx`, then passes once it is removed. Run `bun run --filter web test`.
- [ ] `bun run lint` and `bun run check-types` pass.

**Verify, live.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus` at the commit, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run L1 with trunk at C0, commit `e28bd28`, which is the pre-program app. Save `c6-parity-diff.png`. Pass when every screen differs by 0 pixels against the app before C1.
- [ ] Lane 2. Run L2. Save `c6-auth.png`. Pass when `ok: true`.
- [ ] Lane 3. Run L3. Save `c6-settings.png`. Pass when `ok: true`.
- [ ] Lane 4. Run L4. Save `c6-face.png`. Pass when `ok: true` and one row exists.
- [ ] Lane 5. Run L5. Save `c6-sidebar.png`. Pass when widths are 48 and 240.
- [ ] Lane 6. Run L6. Save `c6-command.png`. Pass when the member shows.
- [ ] Lane 7. Run L7. Save `c6-phone.png`. Pass when all three headings show.
- [ ] Lane 8. Run L8. Save `c6-english.png`. Pass when no message key shows, including on the login page's language switcher.
- [ ] Lane 9. Run L9. Save `c6-attendance-role.png`. Pass when both controls are absent.
- [ ] Lane 10. Run L10. Save `c6-desktop.png`. Pass when the sidebar top is at y 40.

**Verify, perf.** Tests alone are not sufficient verification. A commit is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Total gzip bytes of `apps/web/dist/assets/*.js`, and the entry chunk.
- [ ] Probe. The interleaved build probe from C1, with trunk at C0, commit `e28bd28`.
- [ ] Baseline. Record the pre-program total and entry bytes first.
- [ ] Rule. Fail when the commit exceeds the pre-program baseline by more than 2 percent. The services hooks and the route compositions add a little code across six commits.

**Review gate.** None. C6 is not review-gated.

**Commit.**

- [ ] Root's clean verdict at the exact commit SHA.
- [ ] `/deslop` ran on the diff, and `git status` shows no stray files.
- [ ] The message reads `refactor(web): <what this unit does>`, in the style of `e28bd28`.
- [ ] C6 sits on `refactor/clean-ai-slops` directly on top of C5.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Merge `canary` into the branch and rerun the ten lanes on the merge commit.
- [ ] Open one PR from `refactor/clean-ai-slops` into `canary`, ready, per `poteto-mode/playbooks/opening-a-pr.md`. Its body lists C1 through C6 with each commit's verdict and parity diff.
- [ ] Triage every Bugbot and security-reviewer comment on that PR per `poteto-mode/references/bugbot-triage.md`. Fix with new commits on the branch.
- [ ] Reply to the operator with the report the execution playbook names, and the PR link.

## Appendix A. Prototype evidence

**oxlint enforces the import boundaries.** The repo's oxlint 1.90.0 applies `no-restricted-imports` with `patterns` inside `overrides`. A probe config at `apps/web/.oxl-probe.json` banned `convex/react` and the generated api in `src/routes/**`. It reported 7 errors across `_app/route.tsx`, `_app/settings.tsx`, `_app/members.tsx` and `login.tsx`, each with the custom message. The probe file was deleted afterward, so there is no branch or SHA. Override globs resolve against the config file's folder. A first probe from the scratchpad with repo-relative globs reported nothing.

**Unproven.** These stay open until C1 runs.

- Whether `vp lint` passes `overrides` through from `vite.config.ts`. C1's probe box settles it, with `apps/web/.oxlintrc.json` as the fallback.
- Whether the parity journey can reach 0 differing pixels between two runs of the same commit. Font rendering, the skeleton shimmer and toasts may vary. C1 runs it twice at one SHA first, and masks or waits out any region that differs.

## Appendix B. Alternatives rejected

**Let features call Convex directly, with no `services/` layer.** Convex hooks are already typed, and Convex has no cache keys to share, which is half of why conduit has `services/<domain>/queries.ts`. The layer costs 14 one-line hooks. It was kept because it gives one place per domain that names the backend calls, and it makes the boundary something lint can check. This is the decision most open to challenge. Dropping C2 leaves the rest of the program intact, with the route rule in C4 banning only `convex/react`.

**Rename `routes/` to `app/`.** TanStack Router's plugin reads `routes/` by default. A rename buys no clarity and adds plugin config.

**One squashed commit.** A single commit would move about 50 files and rewrite every route. A parity failure in it could come from any of them, and the reviewer of the final PR could not step through it. Six commits each end in a pixel diff against the commit below.

**Enforce family prefixes with an oxlint JS plugin.** Oxlint JS plugins are alpha and not subject to semver, per the `jsPlugins` entry in its configuration schema. A Vitest test that walks the tree uses only tools the repo already trusts.

**Move `Panel` into `packages/ui` as a `Card` variant.** `conduit-components` puts app styling in `cva` variants in the UI package. That move changes markup and risks visual drift, so it is outside a behavior-preserving program. It is a follow-up.

**Hand-move files in each commit.** Hand edits can only be checked by redoing them. The codemod's move table is the reviewable record, and it reruns for free.

## Appendix C. Risks

- **One harness per machine.** Convex's local ports are fixed, so the ten lanes run in series. Each commit's live block takes about ten harness runs. The owner budgets for that and never stops the operator's own `convex dev` to free the ports.
- **Repo-wide formatting.** `vp fmt` at the root converts CRLF files to LF across the repo. The codemod formats only the files it writes. Every owner checks `git status` for strays before each commit. This applies to every commit.
- **The relative import in `updates.test.ts`.** It reaches `../../../../desktop/src/bun/installer-url`, so its depth changes when it moves in C5. The codemod rewrites relative specifiers, and `move.test.ts` covers that case.
- **Stale docs.** The verify skill's feature files and `docs/migration-plan.md` name old paths, and some already name the deleted `sidebar-layout.tsx`. C6's grep box catches any left.
- **The sign-in gate moves in C4.** A mistake in `StaffGate` could show the app to a signed-out visitor. Lane 2 drives the signed-out redirect and the no-access role on every PR from C4 on.
- **Vite dependency re-optimization.** New import paths can make Vite re-optimize on first load and reload the page mid-journey. The harness launch step already requests every module until it settles.

## Appendix D. Links and reading list

Read these before editing:

- `D:/dev/conduit/.agents/skills/conduit-structure/SKILL.md`, which defines the layers and the dependency table.
- `D:/dev/conduit/.agents/skills/conduit-components/SKILL.md`, which defines families and composition.
- `D:/dev/conduit/apps/client/eslint.config.mjs`, the reference for the feature and services rules.
- `D:/dev/conduit/apps/client/eslint-rules/family-prefix.mjs`, the reference for `familyOf`.
- `.claude/skills/verify-tku-face-id/SKILL.md` and its `features/` map.

C4 and C5 get `pstack/skills/how/SKILL.md` before they build, because they decide part boundaries. C2 gets `pstack/skills/interrogate/SKILL.md` on the services decision in Appendix B before it opens. Keep the decision trail per `pstack/skills/show-me-your-work/SKILL.md` locally under `.verify/trail/`.

## Appendix E. Convex call sites and their hooks

These are the 14 Convex functions the client calls today, with the hook each becomes in C2.

| Function                 | Called from                                            | Hook                  |
| ------------------------ | ------------------------------------------------------ | --------------------- |
| `attendance.byDate`      | `lib/attendance.ts`                                    | `useTodayAttendance`  |
| `attendance.mark`        | `components/attendance/use-auto-mark.tsx`              | `useMarkAttendance`   |
| `attendance.retrySheet`  | `components/attendance/roster.tsx`                     | `useRetrySheet`       |
| `members.list`           | command menu, sidebar, today panel, members route      | `useMembers`          |
| `members.enrolled`       | camera panel, roster, summary                          | `useEnrolledMembers`  |
| `members.register`       | `components/register-dialog.tsx`                       | `useRegisterMember`   |
| `members.remove`         | `routes/_app/members.tsx`                              | `useRemoveMembers`    |
| `sheets.current`         | camera panel, summary, command menu, sidebar, settings | `useCurrentSheet`     |
| `sheets.check`           | `routes/_app/settings.tsx`                             | `useCheckSheet`       |
| `sheets.preview`         | `routes/_app/settings.tsx`                             | `usePreviewSheet`     |
| `sheets.switchSheet`     | `routes/_app/settings.tsx`                             | `useSwitchSheet`      |
| `sheets.planPerson`      | `components/register-dialog.tsx`                       | `usePlanSheetPerson`  |
| `sheets.addPerson`       | `components/register-dialog.tsx`                       | `useAddSheetPerson`   |
| `staff.me`               | `routes/_app/route.tsx`, `components/title-bar.tsx`    | `useMe`               |
