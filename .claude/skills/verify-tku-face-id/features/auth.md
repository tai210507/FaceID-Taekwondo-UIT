# Staff authentication

Staff create an account or sign in with email and password, reach the protected dashboard, and sign out. Signed-out visitors to `/dashboard` see the sign-up form instead of the dashboard. Status: built. The migration plan replaces open sign-up with manager-provisioned accounts and roles. Update this file when that lands.

## Sub-features

- `auth-gate` shows `Create Account` on `/dashboard` when signed out.
- `auth-sign-up` creates an account and lands on the dashboard with `Sign up successful`.
- `auth-private` shows `privateData: This is private` only to a signed-in user.
- `auth-menu` opens the user menu, which shows the user's email.
- `auth-sign-out` returns to the signed-out gate.
- `auth-sign-in` signs back in with the same credentials.

## How to get to it (user POV)

- Choose `Dashboard` in the header, or open `http://localhost:3101/dashboard`.
- On the sign-up form, choose `Already have an account? Sign In`. On the sign-in form, choose `Need an account? Sign Up`.
- Sign out from the user menu, the button labeled with the user's name.

## Driving it with Playwright

Preconditions:

- Baseline launch, `doctor` passes.

- **Run the journey.** Run `node .claude/skills/verify-tku-face-id/scripts/verify.ts drive auth`. It prints `PASS auth evidence=<dir>`.
- **Gate.** Opens `/dashboard`. Heading `Create Account` is visible. Screenshot `01-signed-out-dashboard-shows-sign-up.png`.
- **Sign up.** Fills `Name` = `Verify Bot`, `Email` = `verify-<ms>@example.test`, `Password` = `verify-password-123`, then chooses button `Sign Up` (exact). Heading `Dashboard` and text `privateData: This is private` appear. Screenshot `02`.
- **Menu.** Chooses button `Verify Bot`. Menuitem with the email is visible. Screenshot `03`.
- **Sign out.** Chooses menuitem `Sign Out`. Heading `Create Account` returns. Screenshot `04`.
- **Sign in.** Chooses `Already have an account? Sign In`, fills `Email` and `Password`, chooses button `Sign In` (exact). `privateData: This is private` appears. Screenshot `05`.
- **Side effect.** Reads `betterAuth` table `user` and finds the row with that email. `result.json` holds `dbRow`.

## Gotchas

- Passwords under 8 characters fail client validation with only an inline red error, and the journey times out waiting for the dashboard heading.
- The forms set `id` and `name` on their inputs, so `getByLabel("Email")` works. If a redesign drops `htmlFor`, switch to `getByRole("textbox", { name })` rather than CSS.
- Auth requests go cross-origin to `VITE_CONVEX_SITE_URL` (`:3211`). If `SITE_URL` on the deployment does not match `http://localhost:3101`, sign-up fails with a trusted-origin error in the browser console while `doctor`'s env line still passes. Check the value with `convex env get SITE_URL`.
- The sign-up form is the default view on the gate. The sign-in form needs the switch link first.
