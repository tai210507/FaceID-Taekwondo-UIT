import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { ExternalLink, PlugZap } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Panel, PanelHeader } from "@/components/panel";
import { SwitchSheetDialog } from "@/features/sheets/components/switch-sheet-dialog";
import { withErrorToast } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { spreadsheetUrl, useCheckSheet, useCurrentSheet } from "@/services/sheets/hooks";
import { useStaff } from "@/services/staff/hooks";

export function SheetCard() {
  const isManager = useStaff().role === "manager";
  const sheet = useCurrentSheet();
  const check = useCheckSheet();
  const [checking, startChecking] = useTransition();
  const [switching, setSwitching] = useState(false);

  return (
    <Panel>
      <PanelHeader title="Google Sheet" description={<T k="settings_page.sheet_description" />} />
      <div className="space-y-4 p-4">
        <dl
          data-frame
          className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 py-3.25 text-sm before:border-y"
        >
          <dt className="text-muted-foreground">Tab</dt>
          <dd className="font-medium">
            {sheet === undefined ? (
              <Skeleton className="h-5 w-16" />
            ) : (
              (sheet?.tab ?? <T k="settings_page.not_set_up" />)
            )}
          </dd>
          <dt className="text-muted-foreground">Spreadsheet ID</dt>
          <dd className="truncate font-mono text-xs leading-5" title={sheet?.spreadsheetId}>
            {sheet === undefined ? (
              <Skeleton className="h-5 w-56" />
            ) : (
              (sheet?.spreadsheetId ?? "—")
            )}
          </dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!sheet || checking}
            onClick={() =>
              startChecking(() =>
                withErrorToast(async () => {
                  const result = await check({});
                  toast.success(<T k="settings_page.connected_tab" values={{ tab: result.tab }} />);
                })
              )
            }
          >
            <PlugZap data-icon="inline-start" />
            <T k={checking ? "checking_ellipsis" : "settings_page.test_connection"} />
          </Button>
          {sheet && (
            <Button
              variant="outline"
              nativeButton={false}
              render={
                <a href={spreadsheetUrl(sheet.spreadsheetId)} target="_blank" rel="noreferrer" />
              }
            >
              <ExternalLink data-icon="inline-start" />
              <T k="open_sheet" />
            </Button>
          )}
          {isManager && (
            <Button onClick={() => setSwitching(true)}>
              <T k={sheet ? "change_sheet" : "settings_page.choose_sheet"} />
            </Button>
          )}
        </div>
      </div>
      {isManager && <SwitchSheetDialog open={switching} onOpenChange={setSwitching} />}
    </Panel>
  );
}
