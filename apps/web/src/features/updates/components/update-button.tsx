import { Button } from "@workspace/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { cn } from "@workspace/ui/lib/utils";
import { Check, Download, RefreshCw, RotateCw } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { IS_MAC } from "@/lib/desktop";
import type { MessageKey } from "@/lib/i18n";
import { CHANNEL_LABELS, updateButton, type Channel, type UpdateState } from "@/lib/updates";
import { sendUpdateAction, useUpdates } from "@/services/updates/hooks";

import { ReleaseLabel, UpdateNotes } from "./update-notes";
import { UpdateRestartDialog } from "./update-restart-dialog";

type Shown = Extract<UpdateState, { status: "available" | "downloading" | "ready" | "error" }>;

const RING_RADIUS = 14;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const TITLES: Record<Shown["status"], MessageKey> = {
  available: "updates.card_available",
  downloading: "updates.card_downloading",
  ready: "updates.card_ready",
  error: "updates.card_error",
};

const isShown = (update: UpdateState): update is Shown => update.status in TITLES;

function ProgressRing({ progress }: { progress: number }) {
  const done = Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full -rotate-90"
      viewBox="0 0 32 32"
    >
      <circle
        cx="16"
        cy="16"
        r={RING_RADIUS}
        fill="none"
        className="stroke-current/20"
        strokeWidth="1.5"
      />
      <circle
        cx="16"
        cy="16"
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - done / 100)}
        strokeLinecap="round"
        strokeWidth="1.5"
        className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
      />
    </svg>
  );
}

function StatusIcon({ update }: { update: Shown }) {
  if (update.status === "downloading") {
    return (
      <>
        <ProgressRing progress={update.progress} />
        <Download />
      </>
    );
  }
  if (update.status === "ready") {
    return (
      <span className="relative grid size-4 place-items-center">
        <RotateCw />
        <span className="absolute -right-1 -bottom-1 grid size-2.5 place-items-center rounded-full bg-foreground text-background">
          <Check className="size-2" strokeWidth={3} />
        </span>
      </span>
    );
  }
  if (update.status === "error") return <RefreshCw />;

  return (
    <span className="relative grid size-4 place-items-center">
      <Download />
      <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-current" />
    </span>
  );
}

/** Shows release notes on hover or focus and acts only on an explicit press. */
export function UpdateButton() {
  const updates = useUpdates();

  if (!updates || !isShown(updates.update)) return null;

  return <UpdateControl update={updates.update} currentChannel={updates.app.channel} />;
}

function UpdateControl({ update, currentChannel }: { update: Shown; currentChannel: string }) {
  const triggerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const t = useTranslations("general");
  const labelOf = (channel: Channel) => t(CHANNEL_LABELS[channel] ?? "updates.dev");
  const button = updateButton(update, currentChannel, labelOf);
  if (!button) return null;

  const { key, values, action } = button;
  const detail =
    update.status === "error" ? (
      update.message
    ) : (
      <ReleaseLabel
        version={update.version ?? ""}
        date={update.releaseNotes?.find(({ version }) => version === update.version)?.date}
      />
    );

  const press = () => {
    // A question left open by a failed update must not return once the retry is ready.
    setAsking(action === "restart");

    if (action === "restart") setOpen(false);
    else sendUpdateAction("download");
  };

  return (
    <>
      <Popover
        open={open}
        triggerId={triggerId}
        onOpenChange={(next, details) => {
          if (details.reason === "trigger-press") return details.cancel();
          if (details.reason === "escape-key") trigger.current?.focus();

          setOpen(next);
        }}
      >
        <PopoverTrigger
          id={triggerId}
          openOnHover
          delay={100}
          closeDelay={150}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setOpen(true);
          }}
          render={
            <Button
              ref={trigger}
              variant="ghost"
              size="icon"
              aria-label={t(key, values)}
              aria-disabled={!action || undefined}
              onClick={action && press}
              className={cn(
                "relative rounded-full [-webkit-app-region:no-drag] aria-disabled:cursor-default",
                update.status === "error" && "text-destructive hover:text-destructive",
                IS_MAC && "mr-3"
              )}
            >
              <StatusIcon update={update} />
            </Button>
          }
        />
        <PopoverContent
          initialFocus={false}
          finalFocus={false}
          side="bottom"
          align="end"
          className="flex max-h-[min(28rem,calc(var(--available-height)-0.5rem))] w-88 max-w-[calc(100vw-2rem)] flex-col p-0 text-left text-xs"
        >
          <div className="shrink-0 px-4 pt-3 pb-2">
            <PopoverTitle className="text-sm leading-5 font-medium">
              {t(TITLES[update.status])}
            </PopoverTitle>
            {detail && <div className="mt-0.5 wrap-anywhere text-muted-foreground">{detail}</div>}
            {update.status === "downloading" && (
              <div className="mt-0.5 text-muted-foreground">{t(key, values)}</div>
            )}
          </div>
          {update.status !== "error" && (
            <UpdateNotes
              key={update.version}
              offered={update.version}
              notes={update.releaseNotes}
            />
          )}
        </PopoverContent>
      </Popover>
      {update.status === "ready" && (
        <UpdateRestartDialog
          open={asking}
          onOpenChange={setAsking}
          update={update}
          currentChannel={currentChannel}
        />
      )}
    </>
  );
}
