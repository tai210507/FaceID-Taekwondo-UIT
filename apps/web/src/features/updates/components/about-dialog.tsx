import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { cn } from "@workspace/ui/lib/utils";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "use-intl";

import { Segmented } from "@/components/segmented";
import { CHANNEL_LABELS, checkStatus, switchStatus, type Channel } from "@/lib/updates";
import { sendUpdateAction, switchChannel, useUpdates } from "@/services/updates/hooks";

import { UpdateRestartDialog } from "./update-restart-dialog";

const isChannel = (channel: string): channel is Channel =>
  channel === "stable" || channel === "canary";

const IS_WINDOWS = /Win/.test(navigator.platform);

/** Version and channel of the installed app, a manual update check, and the switch to the other channel. */
export function AboutDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("general");
  const updates = useUpdates();
  const [asked, setAsked] = useState(false);
  const [opened, setOpened] = useState(false);
  // The target outlives the question, so the warning keeps its text while it fades out.
  const [target, setTarget] = useState<Channel>("stable");
  const [asking, setAsking] = useState(false);
  const [restarting, setRestarting] = useState(false);
  if (!updates) return null;

  const { app, update, kept } = updates;
  const channelLabel = (channel: string) => t(CHANNEL_LABELS[channel] ?? "updates.dev");
  const busy = update.status === "checking" || update.status === "downloading";
  const otherChannel =
    (update.status === "downloading" || update.status === "ready") && update.channel !== app.channel
      ? update.channel
      : null;
  const switchReady = update.status === "ready" && update.channel !== app.channel;
  const switchError = update.status === "error" && update.channel !== app.channel;
  // Choosing the running channel cancels an in-progress switch, so the toggle stays interactive then.
  const switchDisabled = IS_WINDOWS && !otherChannel && (busy || update.status === "ready");

  const check = checkStatus(update, app.channel, asked);
  const switched = switchStatus(update, app.channel, opened, channelLabel);
  const hasKept = IS_WINDOWS && kept !== null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-sm font-medium">{t("updates.about")}</DialogTitle>
            <DialogDescription>{t("updates.about_description")}</DialogDescription>
          </DialogHeader>

          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <dt className="text-muted-foreground">{t("updates.version")}</dt>
            <dd className="font-mono">{app.version}</dd>
            <dt className="text-muted-foreground">{t("updates.channel")}</dt>
            <dd>{channelLabel(app.channel)}</dd>
          </dl>

          {/* The status sits beside the button, so an empty one costs no blank row. */}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              disabled={busy || update.status === "ready"}
              onClick={() => {
                setAsked(true);
                sendUpdateAction("check");
              }}
            >
              {update.status === "checking" && (
                <LoaderCircle data-icon="inline-start" className="animate-spin" />
              )}
              {t("updates.check")}
            </Button>
            <p role="status" className="min-w-0 flex-1 text-muted-foreground">
              {check && t(check.key, check.values)}
            </p>
          </div>

          {isChannel(app.channel) && (
            <div className="grid gap-2 border-t pt-4">
              <p className="font-medium">{t("updates.switch_label")}</p>
              <Segmented
                label={t("updates.switch_label")}
                disabled={switchDisabled}
                options={(["stable", "canary"] as const).map((id) => ({
                  id,
                  label: channelLabel(id),
                }))}
                value={asking ? target : (otherChannel ?? app.channel)}
                onChange={(id) => {
                  if (id === app.channel) {
                    switchChannel(id);
                    return;
                  }
                  // A question left open by a failed switch must not return once the retry is ready.
                  setRestarting(false);
                  setTarget(id);
                  setAsking(true);
                }}
              />
              {/* One block, so the grid gap doesn't add a blank row under an empty status. */}
              <div>
                <p className="text-muted-foreground">{t("updates.switch_hint")}</p>
                {switchReady ? (
                  <div className="mt-2">
                    <Button size="sm" onClick={() => setRestarting(true)}>
                      {t("updates.switch_restart", { channel: channelLabel(update.channel) })}
                    </Button>
                  </div>
                ) : (
                  <p
                    role={switchError ? "alert" : "status"}
                    className={cn(
                      "not-empty:mt-2",
                      switchError ? "text-destructive" : "tabular-nums"
                    )}
                  >
                    {switched && t(switched.key, switched.values)}
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("updates.switch_title", { channel: channelLabel(target) })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {hasKept
                ? t("updates.switch_warning_kept", {
                    channel: channelLabel(target),
                    version: kept,
                  })
                : t(IS_WINDOWS ? "updates.switch_warning" : "updates.switch_warning_browser", {
                    channel: channelLabel(target),
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={switchDisabled}
              onClick={() => {
                if (!IS_WINDOWS) setOpened(true);
                switchChannel(target);
                setAsking(false);
              }}
            >
              {t(IS_WINDOWS && !kept ? "updates.switch_download" : "updates.switch_confirm", {
                channel: channelLabel(target),
              })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {update.status === "ready" && (
        <UpdateRestartDialog
          open={restarting}
          onOpenChange={setRestarting}
          update={update}
          currentChannel={app.channel}
        />
      )}
    </>
  );
}
