import { Link } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { ExternalLink, FileSpreadsheet } from "lucide-react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";
import { useTodayAttendance } from "@/services/attendance/hooks";
import { spreadsheetUrl, useCurrentSheet } from "@/services/sheets/hooks";

/** The sidebar's Google Sheet line: connected, unwritten marks, or not set up. */
export function SheetStatus() {
  const sheet = useCurrentSheet();
  const today = useTodayAttendance();
  const t = useTranslations("general");

  if (sheet === undefined) return null;

  const failed = today?.filter((row) => row.sheet.status === "failed").length ?? 0;

  return (
    <div className="flex items-center gap-2.5 border-t px-3 py-2.5 text-xs whitespace-nowrap">
      <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      {sheet === null ? (
        <Link
          to="/settings"
          className="min-w-0 flex-1 truncate text-amber-600 hover:underline dark:text-amber-400"
        >
          <T k="shell.sheet_not_connected" />
        </Link>
      ) : (
        <>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate">Google Sheet · {sheet.tab}</span>
            <span
              className={cn(
                "block truncate",
                failed ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"
              )}
            >
              {failed ? (
                <T k="shell.unwritten" values={{ n: failed }} />
              ) : (
                <T k="shell.connected" />
              )}
            </span>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("open_sheet")}
            className="text-muted-foreground"
            nativeButton={false}
            render={
              <a href={spreadsheetUrl(sheet.spreadsheetId)} target="_blank" rel="noreferrer" />
            }
          >
            <ExternalLink />
          </Button>
        </>
      )}
    </div>
  );
}

/** An amber dot while no Google Sheet is connected, for the Settings nav item. */
export function SheetMissingDot() {
  const sheet = useCurrentSheet();
  const t = useTranslations("general");
  if (sheet !== null) return null;
  return <span className="size-1.5 bg-amber-500" title={t("shell.sheet_not_connected")} />;
}
