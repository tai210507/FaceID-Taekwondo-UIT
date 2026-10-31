import { cn } from "@tku-face-id/ui/lib/utils";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";

/** apps/desktop/src/bun/index.ts carries these out on the window. */
type WindowAction = "minimize" | "toggle-maximize" | "close";

const send = (action: WindowAction) => window.__electrobunSendToHost?.({ type: "window", action });

// macOS keeps its native title bar (traffic lights); the shell hides it on Windows and Linux only.
const SHOWN = !!window.__electrobunSendToHost && !/Mac/.test(navigator.platform);

// The host does not report maximize state. Without a native title bar a maximized page fills the work area.
const isMaximized = () =>
  window.innerWidth >= screen.availWidth && window.innerHeight >= screen.availHeight;

const CONTROL =
  "electrobun-webkit-app-region-no-drag grid h-full w-11 place-items-center text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground";

/** The desktop window's own title bar, in place of the native one. Renders nothing in a browser. */
export function TitleBar() {
  const t = useTranslations("general");
  const [maximized, setMaximized] = useState(isMaximized);
  useEffect(() => {
    const update = () => setMaximized(isMaximized());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  if (!SHOWN) return null;

  return (
    <header
      className="electrobun-webkit-app-region-drag flex h-8 shrink-0 items-center border-b bg-background text-xs select-none"
      onDoubleClick={(e) => e.target === e.currentTarget && send("toggle-maximize")}
    >
      <span className="pointer-events-none flex min-w-0 items-center gap-2 pl-3">
        <img src="/logo.png" alt="" className="size-4 shrink-0 rounded-full bg-white" />
        <span className="truncate font-medium">Taekwondo UIT</span>
        <span className="truncate text-muted-foreground">
          <T k="subtitle" />
        </span>
      </span>
      <span className="ml-auto flex h-full">
        <button
          type="button"
          className={CONTROL}
          aria-label={t("window.minimize")}
          onClick={() => send("minimize")}
        >
          <Minus className="size-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className={CONTROL}
          aria-label={t(maximized ? "window.restore" : "window.maximize")}
          onClick={() => send("toggle-maximize")}
        >
          {maximized ? (
            <Copy className="size-3.5 -scale-x-100" strokeWidth={1.5} />
          ) : (
            <Square className="size-3.5" strokeWidth={1.5} />
          )}
        </button>
        <button
          type="button"
          className={cn(
            CONTROL,
            "hover:bg-red-600 hover:text-white focus-visible:bg-red-600 focus-visible:text-white",
          )}
          aria-label={t("window.close")}
          onClick={() => send("close")}
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </span>
    </header>
  );
}
