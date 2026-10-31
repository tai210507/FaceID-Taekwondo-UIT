# Staff authentication

Club staff sign in with an email and password that a manager provisioned, land in the attendance app, and sign out. A role decides what they can do. A manager registers and deletes Face IDs and changes the Google Sheet. An attendance-role account runs attendance and reads lists. Nobody can create an account from the web. Status: built.

## Sub-features

- `auth-gate` sends a signed-out visitor on any app route to `/login`.
- `auth-sign-in` signs in and shows the shell with the user's email and role (`Quản lý` or `Điểm danh`).
- `auth-wrong-password` shows `Sai email hoặc mật khẩu.` and stays on `/login`.
- `auth-sign-out` returns to `/login` from `Đăng xuất` in the account menu.
- `auth-closed-sign-up` refuses `POST /api/auth/sign-up/email` with 403 and creates no user.
- `auth-no-role` shows `Tài khoản chưa được cấp quyền` for a signed-in account with no staff row.
- `auth-role` hides `Đăng ký Face ID`, `Xóa đã chọn`, and `Đổi Google Sheet` from the attendance role.

## How to get to it (user POV)

- Open any route, for example `http://localhost:3101/members`, while signed out.
- Open `http://localhost:3101/login` directly.
- Open the account menu (the button named `Tài khoản: <name>, <role>` at the right of the top bar) and choose `Đăng xuất`.
- A manager provisions accounts with `staff:createAccount` and changes roles with `staff:grant` (see `../SKILL.md`, Drive).

## Driving it with Playwright

Preconditions:

- Baseline launch, `doctor` passes.

- **Run the journey.** Run `node .claude/skills/verify-tku-face-id/scripts/verify.ts drive auth`. It prints `PASS auth evidence=<dir>`.
- **Seed.** It creates `verify-manager-<ms>@example.test` and `verify-attendance-<ms>@example.test` through `staff:createAccount`.
- **Closed sign-up.** It POSTs a sign-up with `Origin: http://localhost:3101` and requires HTTP 403.
- **Gate.** Opens `/members`. Heading `Đăng nhập` appears. Screenshot `01`.
- **Wrong password.** Fills `Email` and `Mật khẩu` = `wrong-password`, chooses button `Đăng nhập` (exact). The toast `Sai email hoặc mật khẩu.` appears. Screenshot `02`.
- **Manager.** Signs in. Navigation `Chính` and the account button `Tài khoản: <name>, Quản lý` appear; its menu shows `<email>`, with heading `Điểm danh`. Screenshot `03`.
- **Sign out.** Opens the account menu and chooses `Đăng xuất`. Heading `Đăng nhập` returns. Screenshot `04`.
- **Attendance role.** Signs in as the attendance account and opens `Người tập`. Heading `Người tập` shows, and there is no `Đăng ký Face ID` button. Screenshot `05`.
- **Side effect.** Reads the `betterAuth` `user` table and requires that no `stranger-*` row exists.

`auth-no-role` is not in the journey. To check it, create a user with `staff:createAccount`, then run `staff:grant` with `"active": false`, and sign in.

## Gotchas

- Sign-in from any origin other than `SITE_URL` (`http://localhost:3101` under the harness) or the desktop's `http://localhost:47821` gets 403 from Better Auth's origin check. The doctor's env line still passes in that case.
- The toast and the error text are Vietnamese. Selectors use the exact strings above. Change them together with the UI.
- If a launch skipped the warm-up (an older harness), the first visit can trigger a Vite dependency reload that wipes the half-filled form. The symptom is a timeout waiting for the toast.
