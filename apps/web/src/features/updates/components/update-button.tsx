import { Button } from "@workspace/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { Download, LoaderCircle, RefreshCw, RotateCw } from "lucide-react";
import { useTranslations } from "use-intl";

import { IS_MAC } from "@/lib/desktop";
import { updateButton, type UpdateState } from "@/lib/updates";
import { sendUpdateAction, useUpdates } from "@/services/updates/hooks";

const UPDATE_ICONS: Partial<Record<UpdateState["status"], typeof Download>> = {
  available: Download,
  downloading: LoaderCircle,
  ready: RotateCw,
  error: RefreshCw,
};

/** Offers the update the host found. Nothing downloads or restarts until staff click. Renders nothing in a browser. */
export function UpdateButton() {
  const t = useTranslations("general");
  const update = useUpdates()?.update;
  const button = update && updateButton(update);
  if (!update || !button) return null;
  const { key, values, action } = button;
  const Icon = UPDATE_ICONS[update.status] ?? Download;

  const control = (
    <Button
      size="xs"
      variant={update.status === "error" ? "destructive" : "default"}
      disabled={!action}
      onClick={action && (() => sendUpdateAction(action))}
      className={cn("electrobun-webkit-app-region-no-drag tabular-nums", IS_MAC && "mr-3")}
    >
      <Icon
        data-icon="inline-start"
        className={cn(update.status === "downloading" && "animate-spin")}
      />
      {t(key, values)}
    </Button>
  );

  if (update.status !== "error") return control;

  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipContent side="bottom">{update.message}</TooltipContent>
    </Tooltip>
  );
}
