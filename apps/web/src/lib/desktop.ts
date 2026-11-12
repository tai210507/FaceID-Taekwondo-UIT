/** Inside the Electrobun shell, where the window's TitleBar carries the toggle and breadcrumb instead of the top bar. */
export const IS_DESKTOP = !!window.__electrobunSendToHost;

// macOS draws its own traffic lights inside the title bar, so it gets no window buttons of ours.
export const IS_MAC = /Mac/.test(navigator.platform);
