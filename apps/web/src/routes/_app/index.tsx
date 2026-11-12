import { createFileRoute } from "@tanstack/react-router";
import { sheetHeaderDate } from "@workspace/backend/convex/lib/clubDate";
import { Skeleton } from "@workspace/ui/components/skeleton";

import { ArrivalChart, CHART_HEIGHT } from "@/features/attendance/components/arrival-chart";
import { CameraPanel } from "@/features/attendance/components/camera-panel";
import { Roster } from "@/features/attendance/components/roster";
import { Summary } from "@/features/attendance/components/summary";
import { PageHeader } from "@/components/page-header";
import { Panel, PanelHeader } from "@/components/panel";
import { useTodayAttendance } from "@/services/attendance/hooks";
import { clock, useClubDate, weekday } from "@/lib/club-date";
import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";

export const Route = createFileRoute("/_app/")({ component: AttendancePage });

function AttendancePage() {
  const date = useClubDate();
  const { locale } = useLocale();
  return (
    <div className="space-y-6">
      <PageHeader
        title={<T k="attendance" />}
        description={
          <T
            k="attendance_page.session"
            values={{ weekday: weekday(date, DATE_LOCALE[locale]), date: sheetHeaderDate(date) }}
          />
        }
      />
      <Summary />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(27rem,0.75fr)]">
        <CameraPanel />
        <Roster />
      </div>
      <ArrivalsPanel />
    </div>
  );
}

function ArrivalsPanel() {
  const today = useTodayAttendance();
  const times = today?.map((row) => row.markedAt) ?? [];
  return (
    <Panel>
      <PanelHeader
        title={<T k="attendance_page.arrivals_title" />}
        description={
          times.length ? (
            <T
              k="attendance_page.arrivals_range"
              values={{ from: clock(Math.min(...times)), to: clock(Math.max(...times)) }}
            />
          ) : (
            <T k="attendance_page.arrivals_hint" />
          )
        }
      />
      <div className="p-4">
        {today ? <ArrivalChart arrivals={today} /> : <Skeleton style={{ height: CHART_HEIGHT }} />}
      </div>
    </Panel>
  );
}
