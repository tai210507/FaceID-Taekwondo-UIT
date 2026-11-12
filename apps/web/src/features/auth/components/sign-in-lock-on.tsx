import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Brackets } from "@/components/brackets";

type Box = { x: number; y: number; width: number; height: number };

const PAD = 6;

/**
 * The attendance camera's brackets, here locking onto the field or button that has focus. With nothing focused they
 * frame the whole form. Targets are the `[data-lock-on]` elements inside.
 */
export function SignInLockOn({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    const measure = () => {
      if (!target) return setBox(null);
      const outer = root.getBoundingClientRect();
      const inner = target.getBoundingClientRect();
      setBox({
        x: inner.left - outer.left,
        y: inner.top - outer.top,
        width: inner.width,
        height: inner.height,
      });
    };
    measure();
    // Error lines and window resizes move the fields, so follow the form's size.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [target]);

  return (
    <div
      ref={frame}
      className="relative"
      onFocus={(e) => setTarget((e.target as Element).closest<HTMLElement>("[data-lock-on]"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTarget(null);
      }}
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 transition-[translate,width,height] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        style={
          box
            ? {
                translate: `${box.x - PAD}px ${box.y - PAD}px`,
                width: box.width + PAD * 2,
                height: box.height + PAD * 2,
              }
            : { translate: "0 0", width: "100%", height: "100%" }
        }
      >
        <span className="absolute inset-0 animate-[lock-on_700ms_cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none">
          <Brackets
            className={cn(
              "-m-px size-2.5 transition-colors duration-300",
              box ? "border-brand" : "border-foreground/60"
            )}
          />
        </span>
      </span>
    </div>
  );
}
