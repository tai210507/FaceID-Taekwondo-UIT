# Attendance session

Staff start an attendance session. The camera preview shows a box per face, labeled with the MSSV and score for a match or `UNKNOWN`. A member recognized for the required number of consecutive frames is marked present for today once, and appears in today's list. Status: planned (migration phase 3). Not built. Report it as `not built`.

## Sub-features

- `att-start` refuses to start with no registered members.
- `att-recognize` labels a registered face and leaves an unregistered face as `UNKNOWN`.
- `att-mark-once` writes one attendance record per member per local day (Asia/Ho_Chi_Minh), however long they stay in frame.
- `att-stop` releases the camera.

## How to get to it (user POV)

- Overview page, `Start attendance` button. Phase 3 sets the final label.

## Driving it with Playwright

Preconditions:

- Baseline launch, and a member registered from fixture A through `face-registration.md`.
- Chrome fake-media flags as in `face-registration.md`, with the video fixture set to a clip of the same person, A.

- **Start.** Start the session. The preview renders and the status shows the camera running.
- **Recognize.** Within a few seconds the member's MSSV appears in today's list.
- **Side effect.** Read the attendance table. One row for the MSSV and today's date.
- **Idempotence.** Keep the session running 10 more seconds. Still exactly one row.
- **Negative.** Relaunch the browser with a fixture of a different consenting person. No attendance row appears.

## Gotchas

- Chrome loops a y4m file forever. That suits `att-mark-once`, but a single still frame may never build the frame streak if the detector misses it once. Use a short real clip.
- The app refuses to run attendance and registration at the same time, by design. Do not run journeys in parallel against one instance.
