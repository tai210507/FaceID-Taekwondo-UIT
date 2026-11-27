/** Inside the desktop shell, where the window's TitleBar carries the toggle and breadcrumb instead of the top bar. */
export const IS_DESKTOP = !!window.desktop;

// macOS draws its traffic lights at the title bar's left. Windows and Linux draw their buttons at its right.
export const IS_MAC = /Mac/.test(navigator.platform);
