# App shell and preferences

Every signed-in page shares one shell: a sidebar with the main navigation and today's turnout, a staff menu with language, theme and sign-out, and a Ctrl+K command menu that jumps to pages and members. Language, theme, and sidebar state are kept per browser. Status: built.

## Sub-features

- `shell-nav` is navigation `Chính` with links `Điểm danh`, `Thành viên` (with the member count), and `Cài đặt` (with an amber dot while no Google Sheet is connected). Phone widths use a bottom nav instead.
- `shell-command` opens with Ctrl+K or the sidebar `Tìm kiếm` button. Typing a member's name or MSSV and pressing Enter opens `/members?q=<MSSV>`. It also offers pages and the theme choices `Giao diện sáng`, `Giao diện tối`, and `Giao diện theo hệ thống`.
- `shell-language` is the `Ngôn ngữ` submenu of the staff menu (button `Tài khoản: <name>, <role>`), with radio items `English` and `Tiếng Việt`. The login page has the toggle group `Ngôn ngữ` with buttons `EN` and `VI`. Both store `tku-face-id:locale` (default `vi`) and set `<html lang>`.
- `shell-theme` is the `Giao diện` submenu of the staff menu, and the button `Chuyển sang giao diện tối` (or `Chuyển sang giao diện sáng` while dark) on the login page. It stores `vite-ui-theme` (default `light`) and toggles the `dark` class on `<html>`.
- `shell-sidebar` collapses the sidebar to a rail with `Thu gọn thanh bên` and expands it with `Mở rộng thanh bên` (desktop widths only). It stores `tku-face-id:sidebar-collapsed` as `"1"` or `"0"`.

## How to get to it (user POV)

- Any signed-in page. The staff menu is at the bottom of the sidebar, or at the right of the top bar on a phone. The sidebar toggle is at the left of the top bar.

## Driving it with Playwright

Preconditions:

- Baseline launch and a signed-in staff account. For the command-menu member jump, a registered member such as `VERIFY-A` from the `face` journey.

- **Language.** The `settings` journey opens the staff menu, focuses `Ngôn ngữ` and presses ArrowRight, chooses `English`, waits for button `Restore defaults`, and requires `<html lang="en">`. It then switches back through `Language` and `Tiếng Việt`. Screenshot `04`.
- **Command menu** (not in a journey). Press `Control+k`, fill the dialog's combobox with `VERIFY-A`, press `Enter`. The URL becomes `/members?q=VERIFY-A`.
- **Theme** (not in a journey). Choose `Chuyển sang giao diện tối`. `<html>` gains class `dark`, and the button becomes `Chuyển sang giao diện sáng`.
- **Sidebar.** The `motion` journey toggles it and checks how every part moves. By hand, choose `Thu gọn thanh bên`. The storage key becomes `"1"` and the button becomes `Mở rộng thanh bên`.

## Gotchas

- Switching to `EN` changes every accessible name. Switch back to `VI` before the next step, or use a fresh browser context, since the journeys select by Vietnamese text.
- A submenu trigger re-renders under the pointer, so a click or hover on it never settles. Focus it and press ArrowRight. Choosing a radio item keeps the menu open, so press Escape twice to close it.
- The command menu is a `dialog` with a `combobox` input. Scope Enter to it, or the keypress lands on the page behind.
