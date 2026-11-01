# App shell and preferences

Every signed-in page shares one shell: a sidebar with the main navigation and today's turnout, a top bar with the language switch and theme toggle, and a Ctrl+K command menu that jumps to pages and members. Language, theme, and sidebar state are kept per browser. Status: built.

## Sub-features

- `shell-nav` is navigation `Chính` with links `Điểm danh`, `Người tập` (with the member count), and `Cài đặt` (with an amber dot while no Google Sheet is connected). Phone widths use a bottom nav instead.
- `shell-command` opens with Ctrl+K or the sidebar `Tìm kiếm` button. Typing a member's name or MSSV and pressing Enter opens `/members?q=<MSSV>`. It also offers pages and the theme choices `Giao diện sáng`, `Giao diện tối`, and `Giao diện theo hệ thống`.
- `shell-language` is the toggle group `Ngôn ngữ` with buttons `EN` and `VI`, in the top bar and on the login page. It stores `tku-face-id:locale` (default `vi`) and sets `<html lang>`.
- `shell-theme` is the button `Chuyển sang giao diện tối` (or `Chuyển sang giao diện sáng` while dark). It stores `vite-ui-theme` (default `light`) and toggles the `dark` class on `<html>`.
- `shell-sidebar` collapses the sidebar to a rail with `Thu gọn thanh bên` and expands it with `Mở rộng thanh bên` (desktop widths only). It stores `tku-face-id:sidebar-collapsed` as `"1"` or `"0"`.

## How to get to it (user POV)

- Any signed-in page. The language and theme controls are at the right of the top bar; the sidebar toggle is at its left.

## Driving it with Playwright

Preconditions:

- Baseline launch and a signed-in staff account. For the command-menu member jump, a registered member such as `VERIFY-A` from the `face` journey.

- **Language.** The `settings` journey chooses `EN` in group `Ngôn ngữ`, waits for button `Restore defaults`, requires `<html lang="en">`, then chooses `VI` in group `Language`. Screenshot `04`.
- **Command menu** (not in a journey). Press `Control+k`, fill the dialog's combobox with `VERIFY-A`, press `Enter`. The URL becomes `/members?q=VERIFY-A`.
- **Theme** (not in a journey). Choose `Chuyển sang giao diện tối`. `<html>` gains class `dark`, and the button becomes `Chuyển sang giao diện sáng`.
- **Sidebar** (not in a journey). Choose `Thu gọn thanh bên`. The storage key becomes `"1"` and the button becomes `Mở rộng thanh bên`.

## Gotchas

- Switching to `EN` changes every accessible name. Switch back to `VI` before the next step, or use a fresh browser context, since the journeys select by Vietnamese text.
- The command menu is a `dialog` with a `combobox` input. Scope Enter to it, or the keypress lands on the page behind.
