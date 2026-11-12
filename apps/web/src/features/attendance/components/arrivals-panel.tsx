import { Skeleton } from "@workspace/ui/components/skeleton";

import { Panel, PanelHeader } from "@/components/panel";
import { ArrivalChart, CHART_HEIGHT } from "@/features/attendance/components/arrival-chart";
import { clock } from "@/lib/club-date";
import { T } from "@/lib/i18n";
import { useTodayAttendance } from "@/services/attendance/hooks";

export function ArrivalsPanel() {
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
