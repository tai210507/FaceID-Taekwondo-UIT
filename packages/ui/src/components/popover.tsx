"use client";

import { Popover as Primitive } from "@base-ui/react/popover";
import { cn } from "@workspace/ui/lib/utils";

const Popover = Primitive.Root;
const PopoverTrigger = Primitive.Trigger;
const PopoverTitle = Primitive.Title;

function PopoverContent({
  className,
  align = "center",
  side = "bottom",
  sideOffset = 6,
  ...props
}: Primitive.Popup.Props & Pick<Primitive.Positioner.Props, "align" | "side" | "sideOffset">) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner
        className="isolate z-50"
        align={align}
        side={side}
        sideOffset={sideOffset}
      >
        <Primitive.Popup
          data-slot="popover-content"
          className={cn(
            "w-72 origin-(--transform-origin) rounded-lg bg-popover p-3 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none motion-safe:transition-[opacity,scale] data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverTitle, PopoverTrigger };
