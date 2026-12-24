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
import { useRef } from "react";
import { useTranslations } from "use-intl";

import { CHANNEL_LABELS, type UpdateState } from "@/lib/updates";
import { sendUpdateAction } from "@/services/updates/hooks";

/** Restarts into the ready build only after staff confirm. */
export function UpdateRestartDialog({
  open,
  onOpenChange,
  update,
  currentChannel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  update: Extract<UpdateState, { status: "ready" }>;
  currentChannel: string;
}) {
  const t = useTranslations("general");
  const confirm = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent initialFocus={confirm}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {update.channel === currentChannel
              ? t("updates.restart_title", { version: update.version })
              : t("updates.restart_switch_title", {
                  channel: t(CHANNEL_LABELS[update.channel] ?? "updates.dev"),
                })}
          </AlertDialogTitle>
          <AlertDialogDescription>{t("updates.restart_warning")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            ref={confirm}
            onClick={() => {
              onOpenChange(false);
              sendUpdateAction("restart");
            }}
          >
            {t("updates.restart_confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
