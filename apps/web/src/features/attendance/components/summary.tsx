import { Skeleton } from "@workspace/ui/components/skeleton";
import type { ReactNode } from "react";

import { useEnrolledMembers } from "@/services/members/hooks";
import { useCurrentSheet } from "@/services/sheets/hooks";
import { Panel } from "@/components/panel";
import { useTodayAttendance, type AttendanceRow } from "@/services/attendance/hooks";
import { clock } from "@/lib/club-date";
import { T, type MessageKey } from "@/lib/i18n";

const LABELS = [
  "present",
  "absent",
  "attendance_page.written_to_sheet",
  "attendance_page.latest_checkin",
] as const satisfies MessageKey[];

/** Today's four headline figures: turnout, absences, Sheet writes and the latest arrival. */
export function Summary() {
  const enrolled = useEnrolledMembers()?.length;
  const today = useTodayAttendance();
  const sheet = useCurrentSheet();
  const tab = sheet && sheet.tab;

  // The notes read all three queries, so the row waits for all of them rather than flashing a wrong note.
  if (enrolled === undefined || today === undefined || tab === undefined) {
    return (
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {LABELS.map((label) => (
          <Stat key={label} label={label} />
        ))}
      </div>
    );
  }

  const count = (status: AttendanceRow["sheet"]["status"]) =>
    today.filter((row) => row.sheet.status === status).length;
  const failed = count("failed");
  const pending = count("pending");
  const latest = today[0];

  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Stat
        label="present"
        value={today.length}
        unit={`/ ${enrolled}`}
        note={
          enrolled ? (
            <T
              k="attendance_page.present_share"
              values={{ pct: Math.round((today.length / enrolled) * 100) }}
            />
          ) : (
            <T k="attendance_page.no_registrations" />
          )
        }
      />
      <Stat
        label="absent"
        value={Math.max(0, enrolled - today.length)}
        note={<T k="attendance_page.people_with_face_id" />}
      />
      <Stat
        label="attendance_page.written_to_sheet"
        value={count("written") + count("already")}
        unit={`/ ${today.length}`}
        note={<SheetNote tab={tab} failed={failed} pending={pending} />}
      />
      <Stat
        label="attendance_page.latest_checkin"
        value={latest ? clock(latest.markedAt) : "—"}
        note={latest?.name ?? <T k="attendance_page.no_one_yet" />}
      />
    </div>
  );
}

/** A figure with its note; without a value it is still loading and shows skeletons of the same size. */
function Stat({
  label,
  value,
  unit,
  note,
}: {
  label: MessageKey;
  value?: string | number;
  unit?: string;
  note?: ReactNode;
}) {
  return (
    <Panel className="space-y-2 p-4" aria-busy={value === undefined}>
      <h2 className="text-xs text-muted-foreground">
        <T k={label} />
      </h2>
      {value === undefined ? (
        <>
          <Skeleton className="h-8 w-20 md:h-9" />
          <Skeleton className="h-4 w-3/4" />
        </>
      ) : (
        <>
          <p className="text-2xl font-semibold tracking-tight tabular-nums md:text-3xl">
            {value}
            {unit && (
              <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{note}</p>
        </>
      )}
    </Panel>
  );
}

/** How today's Sheet writes are going: not set up, failing, in flight, or all written to the tab. */
function SheetNote({
  tab,
  failed,
  pending,
}: {
  tab: string | null;
  failed: number;
  pending: number;
}) {
  if (tab === null) return <T k="attendance_page.sheet_not_set_up" />;

  if (failed) {
    return (
      <span className="text-destructive">
        <T k="attendance_page.errors" values={{ n: failed }} />
        {pending > 0 && <T k="attendance_page.writing_suffix" values={{ n: pending }} />}
      </span>
    );
  }

  if (pending) return <T k="attendance_page.writing_to_tab" values={{ n: pending, tab }} />;

  return `Tab ${tab}`;
}
