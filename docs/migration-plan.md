# Migration plan: FaceID-Taekwondo-UIT to tku-face-id

This plan moves the club's Face ID attendance app out of `D:/dev/FaceID-Taekwondo-UIT` and into this monorepo. Today that app is Python + OpenCV + pywebview on Windows, with Supabase (Auth, Postgres, one Edge Function) and Google Sheets. The target stack is React + TanStack Router in `apps/web`, Electrobun in `apps/desktop`, Convex + Better Auth in `packages/backend`, and the Vite+ toolchain.

For the club, nothing about the job changes. Staff sign in, a manager registers members' faces, and a camera session marks attendance in the same Google Sheet. What does change is the setup. No Python install, no `.bat` setup scripts, no model download step, and the same app also runs in a browser. For the next maintainer, there is one TypeScript codebase with typed backend calls, and no hand-rolled encryption or polling bridge.

## Implementation status

Phases 1 to 5 and 7 are implemented. Phase 6 has its tooling in place but has not been run against club data. Every built phase is driven end to end by `.agents/skills/verify-tku-face-id`.

| Phase                           | State                                  | Evidence                                                                                                                                                                                     |
| ------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Parity gate                  | Passed                                 | Detection scores match OpenCV to 4 decimals, boxes to 0.1 px, embedding cosine ≥ 0.99999 (`apps/web/src/lib/face/parity`). Camera works in Chrome and in Electrobun's CEF window on Windows. |
| 2. Roles, members, registration | Done                                   | `auth` and `face` journeys. Public sign-up returns 403.                                                                                                                                      |
| 3. Attendance session           | Done                                   | `face` journey: one row per member per day, an unknown face never marks. Also passes on the production build.                                                                                |
| 4. Google Sheets                | Done, live write unverified            | Pure rules unit-tested. The real Sheets API path needs a service account and a test spreadsheet, which this environment lacks.                                                               |
| 5. Settings                     | Done                                   | Device settings and the manager Sheet switch. No journey yet.                                                                                                                                |
| 6. Import and cutover           | Tooling only                           | `tools/legacy-export/export_members.py` plus `convex import`. The import path was tested with synthetic rows. Template leftovers are deleted.                                                |
| 7. Desktop                      | Done, not installed on a clean machine | `electrobun dev` signs in and recognizes from the real webcam. No `build:stable` install was tested.                                                                                         |

Changes from the plan below:

- **Desktop origin.** The desktop shell serves the bundle over `http://localhost:47821` instead of `views://`. CEF gives `views://` an opaque `null` origin, which Better Auth's CSRF check rejects. It also serves `.wasm` with a JavaScript MIME type.
- **Legacy import.** The import uses `convex import --table members` instead of an `importLegacy` mutation. A CLI argument cannot carry hundreds of embeddings on Windows.
- **Frames are mirrored.** As in the legacy app, frames are mirrored before detection. Stored embeddings came from mirrored frames, so un-mirroring would break imported Face IDs.
- **Staff provisioning.** `staff:createAccount` creates accounts in-process. Better Auth's HTTP sign-up route refuses every request.

## What the legacy app does

These are the facts the plan rests on. All come from reading the legacy source.

| Concern                      | Legacy implementation                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Face detection and embedding | OpenCV `FaceDetectorYN` (YuNet `face_detection_yunet_2023mar.onnx`) and `FaceRecognizerSF` (SFace `face_recognition_sface_2021dec.onnx`). Each face becomes a 128-float embedding after `alignCrop`. `face_core.py`.                                                                                                                                                                                        |
| Matching                     | Cosine similarity against every stored sample. Best score per person, accepted when `score >= 0.5` and the lead over the second-best person is `>= 0.05`. `FastFaceIndex.match`.                                                                                                                                                                                                                            |
| Registration                 | Exactly one face in frame per capture, at least 0.55 s between captures, 5 samples, consent checkbox, manager only. Then the member is added to the Sheet if missing (plan, confirm, apply). `gui_app.py` `_camera_worker`.                                                                                                                                                                                 |
| Attendance                   | AI at 8 fps. A person must match for `frames_required = 4` consecutive inference frames, then gets queued once per local day. A failed Sheet write retries after 20 s while the person is still seen. Day rollover resets state.                                                                                                                                                                            |
| Storage of faces             | A single AES-GCM-encrypted JSON blob (`tk_face_state`, versioned compare-and-swap, 30-version history). The key comes from the Edge Function after login. Locally cached as `faces.json.enc`.                                                                                                                                                                                                               |
| Roles                        | `tk_app_users(user_id, role in manager/attendance, active)`. The Edge Function checks the role on every call.                                                                                                                                                                                                                                                                                               |
| Google Sheets                | The Edge Function holds a service account. Layout is name in column A, MSSV in column B, people from row 6, date headers in row 5 from column C. It writes `1` and never overwrites a non-empty cell. It inserts today's column after the last date column. A 70 s DB lease lock serializes writers. Actions are `sheet_check`, `attendance`, `person_plan`, `person_add`, `sheet_preview`, `sheet_switch`. |
| Settings                     | Per-device `config.json` holds camera index, threshold, margin, frames, fps, and preview width. The Sheet id and tab live in the DB (`tk_sheet_settings`, versioned).                                                                                                                                                                                                                                       |
| UI                           | React 18 + Tailwind 3 with screens Login, Overview, People, and Settings. It talks to Python through `pywebview.api.*` with event polling and base64 JPEG frames.                                                                                                                                                                                                                                           |

## Decisions

1. **Run face inference in the renderer with `onnxruntime-web`, on the same two ONNX models.** The camera comes from `getUserMedia`, so one code path serves the browser and Electrobun's CEF window. The alternative was native OpenCV in the Bun main process. It would need native bindings on Windows plus a frame IPC bridge, which is exactly the pywebview polling design we are leaving. This choice also makes the app drivable in automation with Chrome's fake camera (see `.agents/skills/verify-tku-face-id`). The cost is porting YuNet post-processing and SFace `alignCrop` (a 5-point similarity transform to a 112x112 crop) to TypeScript. Phase 1 gates on embedding parity with Python.
2. **Convex replaces Supabase entirely.** Tables replace Postgres. Queries and mutations replace the Edge Function's DB actions. A Convex action replaces the Sheets calls. Convex's transactional mutations replace the compare-and-swap RPCs.
3. **Store embeddings as plain Convex documents and drop the client-side encryption vault.** The vault existed because faces were cached on shared laptops and synced as one blob. In Convex, embeddings are read only through role-checked queries and never written to disk by the client. Access control moves to the boundary, where it belongs. This is a judgment call on biometric data. If the club wants encryption at rest beyond Convex's own, the follow-up is an app key in Convex env that encrypts the `embeddings` field server-side. It is not in scope here.
4. **One document per member, not one blob.** Concurrent edits then stop conflicting, so the version history and conflict retry go away. Matching still happens on the client. An attendance session subscribes to all members' embeddings once (about 400 KB for 100 members) and matches locally at frame rate.
5. **Attendance gets its own table, and the Sheet write becomes an idempotent background job.** Today "attended" lives only in memory and in the Sheet. A row per `(date, studentId)` gives the UI a reactive "present today" list, survives restarts, and makes retries explicit (`pending`, then `written`, `already`, or `failed`). A short lease-lock document in Convex serializes Sheet writers, the same 70 s semantics as `tk_take_sheet_lock`, so two devices cannot both insert today's column.
6. **Better Auth email/password stays. Public sign-up goes away.** A `staff` table maps the auth user id to a `manager` or `attendance` role. A manager bootstrap runs as `convex run` on an internal mutation, mirroring how accounts were provisioned in the Supabase dashboard. A staff-management UI is out of scope.
7. **Per-device settings go to `localStorage`, global settings to Convex.** Camera, threshold, margin, frames, and fps are per device, as `config.json` was. The Sheet id and tab are a singleton document, and the Sheet layout (rows and columns) lives in Convex env vars as it did in Supabase secrets.
8. **The models ship as static assets in `apps/web/public/models/`.** YuNet is about 230 KB and SFace about 37 MB. Electrobun copies `apps/web/dist`, so the desktop build carries them. The "download AI model" button goes away.

## Target data model

```ts
// packages/backend/convex/schema.ts
staff:        { userId: string, role: "manager" | "attendance", active: boolean }          // index by_user
members:      { studentId: string, name: string, embeddings: number[][], updatedBy: string } // index by_student; embeddings: 5 x 128
attendance:   { date: string /* YYYY-MM-DD in Asia/Ho_Chi_Minh */, studentId: string, name: string,
                markedBy: string, sheet: { status: "pending" | "written" | "already" | "failed",
                cell?: string, error?: string, attempts: number } }                             // index by_date_student (unique by mutation logic)
sheetSettings:{ spreadsheetId: string, tab: string, version: number }                         // singleton
sheetLock:    { owner: string, lockedUntil: number }                                            // singleton lease
```

Every public function starts with one helper, `requireStaff(ctx, role?)`. It is the only place that checks roles.

## Phases

Each phase ends in something a person can observe. Add or update its feature file in `.agents/skills/verify-tku-face-id/features/` and its `drive` journey in the same change, then run the journey. A phase is done when its journey passes and its evidence is captured.

### Phase 0. Baseline (done)

- The local Convex backend runs in agent mode with no account. Better Auth works end to end.
- `verify-tku-face-id` launches, checks, drives, and cleans up. The `auth` journey passes.
- **Exit check.** `verify.ts drive auth` passes on a `--fresh` database.

### Phase 1. Inference spike and parity gate

- Add `onnxruntime-web` to `apps/web`, and put the two ONNX models in `public/models/`.
- `apps/web/src/lib/face/`. `detector.ts` holds YuNet pre and post-processing, including the anchor-free decode and NMS that OpenCV does internally. `align.ts` holds the 5-landmark similarity transform to 112x112 against SFace's reference points. `embed.ts` runs SFace. `match.ts` ports `FastFaceIndex.match`, threshold and margin semantics unchanged.
- **Parity test.** Add a small Python script to the legacy repo that writes YuNet boxes, landmarks, and SFace embeddings for 5 to 10 consented fixture images to JSON. A `vp test` case in `apps/web` runs the TS pipeline on the same images and asserts box IoU above 0.9 and embedding cosine above 0.99 per face.
- **Desktop camera check.** Open a `getUserMedia` test page in the Electrobun CEF window on Windows and confirm the camera stream and the permission behavior.
- **Exit check.** The parity test passes, and the camera works in Chrome and in Electrobun. If parity fails, existing embeddings cannot carry over, and phase 6 becomes re-register everyone. Decide that here, before building UI on top.

### Phase 2. Roles, members, and registration

- Schema for `staff` and `members`. `requireStaff`. Internal mutation `staff:grant({ email, role })` for bootstrap. Set `emailAndPassword.disableSignUp` once the bootstrap path works, and delete `sign-up-form.tsx`.
- Convex functions: `members:list` (ids and names for all staff), `members:embeddings` (staff only, for sessions), `members:register` (manager only, validates 5 x 128 finite floats and a unique MSSV unless `overwrite`), and `members:remove`.
- Routes. Replace the template `/` and `/dashboard` with an authenticated layout and sidebar holding Overview, Members, and Settings. Port the legacy `PeoplePage` and the register modal onto `@workspace/ui` primitives (`Card`, `Input`, `Checkbox`, `Button`, `Empty`). Add `dialog` and `table` with `bunx --bun shadcn@latest add dialog table -c packages/ui`.
- Registration flow. A camera preview with face boxes. A capture button that accepts only when exactly one face is in frame, at least 550 ms apart, with a `n/5` counter, then `members:register`.
- **Exit check.** The `face-registration` journey passes with a fake-camera fixture: register, list, delete, and the attendance role is denied.

### Phase 3. Attendance session

- `useAttendanceSession` hook. It subscribes to `members:embeddings` and runs detect, embed, and match at the device's `aiFps`. It keeps the per-person consecutive-frame streak and calls `attendance:mark` once per person per day. A day-rollover reset uses Asia/Ho_Chi_Minh dates.
- `attendance:mark` mutation. It returns the existing row when `(date, studentId)` exists, otherwise inserts `pending` and schedules the Sheet write. `attendance:today` query.
- Overview screen. Port the legacy `Overview` (camera panel, stats, today's list, log feed) and draw boxes on a canvas overlay instead of server-rendered JPEGs.
- **Exit check.** The `attendance-session` journey passes. One row per member per day, and an unknown face never marks.

### Phase 4. Google Sheets

- `convex/sheets.ts`. Port the Edge Function's sheet code nearly line for line: `googleToken` (RS256 JWT with Web Crypto, which the Convex runtime provides), `sheetAccess`, `attendanceGridRead`, `ensureDate`, `targetRow`, the no-overwrite write, and `previewDestination`. Read the service account and layout from Convex env (`GOOGLE_SERVICE_ACCOUNT_JSON`, `SHEET_*`).
- `internal.sheets.writeAttendance(attendanceId)`. It takes the `sheetLock` lease, writes, and patches the row to `written`, `already`, or `failed` with the error. It runs on a one-at-a-time Workpool, which retries retryable failures with backoff, capped at 5 attempts. This replaces the 20 s in-memory retry.
- Member-add-to-Sheet. `sheets:planPerson` and `sheets:addPerson(expectedRow)` keep the legacy confirm step. They run after registration.
- **Exit check.** Against a test spreadsheet, an attendance mark writes `1` to the right cell, creates today's column on the first mark, and never overwrites. The row shows `written`.

### Phase 5. Settings

- Device settings stored in `localStorage`: camera device picker (`enumerateDevices`, replacing the 0 to 5 index), threshold, margin, frames, and fps.
- Manager Sheet switch: `sheets:preview(link, tab)`, then `sheets:switch(fingerprint, expectedVersion)`. Also add "Test connection" and "Open Google Sheet".
- **Exit check.** The `sheet-settings` journey passes against a second test tab.

### Phase 6. Data import and cutover

- A legacy-side export script, run once by a manager: log in through the existing gateway, decrypt the registry with the vault key, and write `members.json` (`[{ studentId, name, embeddings }]`) to a local, never-committed path.
- `convex run members:importLegacy` (internal) loads it, but only if phase 1 parity passed. Otherwise skip the import and have members re-register.
- Grant staff roles for existing club accounts. Point the Convex deployment env at the club's real Sheet and service account.
- Delete the template leftovers: `privateData.ts`, `healthCheck.ts` once Overview has its own status, the ASCII home, and `sign-up-form.tsx`.
- **Exit check.** All journeys pass on the production-like deployment. A manager confirms the member count matches the legacy app.

### Phase 7. Desktop packaging

- In `electrobun.config.ts`, set the app name, an identifier the club owns, version, and an icon from the legacy `taekwondo_uit_logo.ico`. Set the window title.
- Confirm the camera permission UX in the packaged Windows build (CEF). Run `bun run build:desktop`, install on a clean Windows machine, and walk through sign-in, attendance, and the Sheet write by hand.
- **Exit check.** A stable build installs and marks attendance on a laptop that never had Python.

## Tests worth porting

Port the legacy `tests/*.py` cases that check behavior, not the Python structure, as `vp test` cases next to the code:

- `match.ts` covers threshold, second-best margin, and rejection of non-finite or wrong-length vectors (from `test_v4.py` and `test_speed_v41.py`).
- Sheet date logic covers date-header matching, insertion after the last date, refusing ambiguous headers, and no-overwrite (from `test_sheet_switch.py` and `test_attendance_retry_v44.py`).
- Streak and day-rollover logic as a pure function over a sequence of frame results.

## Risks

- **Embedding parity** (phase 1). The `alignCrop` reference points and the YuNet decode must match OpenCV closely, or similarity scores shift and the 0.5 / 0.05 thresholds stop meaning the same thing. The parity test is the gate.
- **Camera in Electrobun CEF on Windows** (phase 1). Unverified. If CEF blocks `getUserMedia`, the fallback is the browser build, served locally or hosted, which this design already supports.
- **Inference speed.** onnxruntime-web on the WASM backend may not hold 8 fps on older laptops. WebGPU and the SIMD and threaded WASM builds are the levers, and `aiFps` can drop to 3 as the legacy minimum did.
- **Biometric data handling.** See decision 3. The club should confirm it accepts embeddings stored in Convex without app-level encryption.

## Out of scope

Staff management UI, attendance reports inside the app (the Sheet stays the report), multi-club tenancy, and mobile.
