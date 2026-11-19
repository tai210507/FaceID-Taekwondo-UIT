# Staff authentication

Club staff sign in with a username and password that a manager provisioned, land in the attendance app, and sign out. A role decides what they can do. A manager registers and deletes Face IDs and changes the Google Sheet. An attendance-role account runs attendance and reads lists. Nobody can create an account from the web, and email sign-in is closed too. Status: built.

## Sub-features

- `auth-gate` sends a signed-out visitor on any app route to `/login`.
- `auth-sign-in` signs in with `Tên đăng nhập` and `Mật khẩu` and shows the shell. The account button reads `Tài khoản: <name>, <role>` (`Quản lý` or `Điểm danh`); its menu shows the name and role, not an email.
- `auth-wrong-password` shows `Sai tên đăng nhập hoặc mật khẩu.` and stays on `/login`.
- `auth-sign-out` returns to `/login` from `Đăng xuất` in the account menu.
- `auth-closed-sign-up` refuses `POST /api/auth/sign-up/email` with 403 and creates no user. `POST /api/auth/sign-in/email` is refused with 403 as well.
- `auth-no-role` shows `Tài khoản chưa được cấp quyền` for a signed-in account with no active staff row.
- `auth-role` hides `Đăng ký Face ID`, `Xóa đã chọn (N)`, and `Chọn Google Sheet` / `Đổi Google Sheet` from the attendance role.

## How to get to it (user POV)

- Open any route, for example `http://localhost:3101/members`, while signed out.
- Open `http://localhost:3101/login` directly.
- Open the account menu and choose `Đăng xuất`. At desktop widths (Playwright's default 1280 px) the account button is the last row of the sidebar. On phone widths it moves to the top bar.
- A manager provisions accounts with `staff/admin:createAccount` and changes roles with `staff/admin:grant` (see `../SKILL.md`, Drive).

## Driving it with Playwright

Preconditions:

- Baseline launch, `doctor` passes.

- **Run the journey.** Run `node .agents/skills/verify-tku-face-id/scripts/verify.ts drive auth`. It prints `PASS auth evidence=<dir>`.
- **Seed.** It creates usernames `verify_m<ms>` (`Verify Manager`) and `verify_a<ms>` (`Verify Staff`) with password `Verify-password-123!`, which passes the login `PasswordSchema`, through `staff/admin:createAccount`. Their stored email is the placeholder `<username>@staff.invalid`.
- **Closed sign-up.** It POSTs a sign-up for `stranger-<ms>@example.test` with `Origin: http://localhost:3101` and requires HTTP 403.
- **Gate.** Opens `/members`. Heading `Đăng nhập` appears. Screenshot `01`.
- **Wrong password.** Fills `Tên đăng nhập` and `Mật khẩu` (exact) = `Wrong-password-1!` (valid shape, so the server answers), chooses button `Đăng nhập` (exact). The alert `Không đăng nhập được` with `Sai tên đăng nhập hoặc mật khẩu.` appears above the button. Screenshot `02`.
- **Manager.** Signs in. Navigation `Chính`, heading `Điểm danh` (exact), and the button `Tài khoản: Verify Manager, Quản lý` appear; its menu shows `Verify Manager`. Screenshot `03`.
- **Sign out.** Chooses menuitem `Đăng xuất`. Heading `Đăng nhập` returns. Screenshot `04`.
- **Attendance role.** Signs in as the attendance account and opens `Thành viên`. Heading `Thành viên` shows, and there is no `Đăng ký Face ID` button. Screenshot `05`.
- **Side effect.** Reads the `betterAuth` `user` table and requires that no `stranger-*` row exists.

`auth-no-role` is not in the journey. To check it, create an account with `staff/admin:createAccount`, run `staff/admin:grant '{"username":"<name>","role":"attendance","active":false}'`, and sign in. The page shows `Tài khoản chưa được cấp quyền`.

## Gotchas

- Sign-in from any origin other than `SITE_URL` (`http://localhost:3101` under the harness) or the desktop's `http://localhost:47821` gets 403 from Better Auth's origin check. The doctor's env line still passes in that case.
- The UI defaults to Vietnamese, and every selector here is the Vietnamese text. The language lives in `localStorage["tku-face-id:locale"]`. A fresh Playwright profile has none, so it gets Vietnamese. A profile left on `en` breaks every selector.
- Auth and server errors arrive as message keys (for example `errors.signup_closed`) and are translated in the browser, so the text you assert is the one in `apps/web/src/messages/vi/general.json`.
- If a launch skipped the warm-up (an older harness), the first visit can trigger a Vite dependency reload that wipes the half-filled form. The symptom is a timeout waiting for the toast.
