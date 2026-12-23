import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useTranslations } from "use-intl";

import { useMembers } from "@/services/members/hooks";
import { Brackets } from "@/components/brackets";
import { Panel } from "@/components/panel";
import { useTodayAttendance, type AttendanceRow } from "@/services/attendance/hooks";
import { clock } from "@/lib/club-date";
import { T } from "@/lib/i18n";

const RECENT = 5;

/** Today's check-ins against everyone registered. Counts are undefined until their queries answer. */
function useTurnout() {
  const today = useTodayAttendance();
  const present = today?.length;
  const total = useMembers()?.length;
  const share = present !== undefined && total ? Math.min(1, present / total) : 0;
  return { today, present, total, share };
}

/** Today's turnout and the latest arrivals, framed like the dashboard's panels, on every screen. */
export function TodayPanel() {
  const { today, present, total, share } = useTurnout();
  return (
    <Panel aria-labelledby="sidebar-today" className="mx-2 mt-2 mb-3 before:bg-transparent">
      <Link
        to="/"
        className="block space-y-2 overflow-hidden p-3 whitespace-nowrap transition-colors outline-none hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
      >
        <h2 id="sidebar-today" className="text-xs text-muted-foreground">
          <T k="today" />
        </h2>
        {present === undefined || total === undefined ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <span className="block text-sm">
            <span className="text-lg font-semibold tabular-nums">{present}</span>
            <span className="text-muted-foreground tabular-nums">
              {" / "}
              <T k="shell.total_present" values={{ total }} />
            </span>
          </span>
        )}
        <span className="block h-1 bg-muted" aria-hidden>
          <span
            className="block h-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${share * 100}%` }}
          />
        </span>
      </Link>
      <div className="border-t truncate px-3 pt-2.5 pb-3">
        <h3 className="mb-1.5 text-xs text-muted-foreground">
          <T k="shell.just_arrived" />
        </h3>
        <RecentArrivals today={today} />
      </div>
    </Panel>
  );
}

/** The collapsed rail keeps the turnout: the count, with a vertical track for its share. */
function RecentArrivals({ today }: { today: AttendanceRow[] | undefined }) {
  const t = useTranslations("general");
  if (today === undefined) {
    return (
      <div className="space-y-1.5" role="status" aria-label={t("loading")}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-3.5 w-full" />
        ))}
      </div>
    );
  }
  if (today.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        <T k="shell.no_checkins" />
      </p>
    );
  }
  return (
    <ol className="space-y-1" aria-label={t("shell.latest_checkins")}>
      {today.slice(0, RECENT).map((row, i) => (
        <li
          key={row.id}
          className="flex animate-in items-center gap-2 text-xs fade-in slide-in-from-top-1 motion-reduce:animate-none"
        >
          <span aria-hidden className={cn("size-1.5 shrink-0", arrivalDot(row, i === 0))} />
          <span className="min-w-0 flex-1 truncate">
            {row.name}
            {row.sheet.status === "failed" && (
              <span className="sr-only">
                <T k="shell.not_written_suffix" />
              </span>
            )}
          </span>
          <time className="text-muted-foreground tabular-nums">{clock(row.markedAt)}</time>
        </li>
      ))}
    </ol>
  );
}

/** Amber for a mark the Sheet did not take, brand for the newest arrival, faint for the rest. */
function arrivalDot(row: AttendanceRow, newest: boolean) {
  if (row.sheet.status === "failed") return "bg-amber-500";
  if (newest) return "bg-brand";
  return "bg-foreground/25";
}

export function TodayRail() {
  const { present, total, share } = useTurnout();
  const t = useTranslations("general");
  const label =
    present === undefined || total === undefined
      ? t("shell.today_loading")
      : t("shell.today_turnout", { present, total });

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to="/"
            aria-label={label}
            className="relative mx-2 mt-2 flex w-8 flex-col items-center gap-2 py-2.5 outline-none hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
          />
        }
      >
        <Brackets className="border-foreground/30" />
        {present === undefined ? (
          <Skeleton className="size-5" />
        ) : (
          <span className="text-sm font-semibold tabular-nums">{present}</span>
        )}
        <span className="flex h-10 w-1 flex-col justify-end bg-muted" aria-hidden>
          <span className="block w-full bg-brand" style={{ height: `${share * 100}%` }} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
