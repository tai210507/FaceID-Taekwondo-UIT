# Face ID registration and members

A manager registers a club member by entering the member ID (MSSV) and full name, confirming consent, and capturing five face samples from the camera. The member then appears in the members list, where a manager can search and delete. Attendance-role staff can see the list but not change it. Status: planned (migration phase 2). Nothing here is built yet. Report it as `not built`.

## Sub-features

- `reg-form` requires MSSV, name, and the consent checkbox.
- `reg-capture` captures one sample per press only when exactly one face is in frame, up to 5 of 5.
- `reg-save` stores the member with 5 embeddings and shows them in the list.
- `reg-duplicate` refuses an existing MSSV unless overwrite is confirmed.
- `reg-delete` removes a member after confirmation.
- `reg-role` hides register and delete from attendance-role staff.

## How to get to it (user POV)

- Members page, `Register Face ID` button. Phase 2 sets the final route and label. Update this line when they exist.

## Driving it with Playwright

Preconditions:

- Baseline launch, plus a manager account. Phase 2 adds a manager bootstrap command. Record it here.
- Chrome launched through `launchBrowser(chromium, args)` with `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, and `--use-file-for-fake-video-capture=<fixture>.y4m`, where the fixture shows one consenting person's face.

- **Register.** Fill MSSV and name, check consent, start capture, press capture 5 times. The counter reaches `5/5` and the member appears in the list.
- **Side effect.** Read the members table. One row with that MSSV and 5 embeddings of 128 floats each.
- **Delete.** Delete the member. The row is gone from the list and the table.

## Gotchas

- Chrome's default fake camera shows a test pattern with no face. Capture must refuse it. That makes a useful negative check, but registration needs a face fixture.
- Face fixtures are biometric data. Use a consenting volunteer or a synthetic face, keep the fixture out of git unless the owner agrees, and never use real members' photos.
