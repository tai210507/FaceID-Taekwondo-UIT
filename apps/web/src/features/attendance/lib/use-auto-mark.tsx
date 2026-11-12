import { clubDate } from "@workspace/backend/convex/shared/clubDate";
import { useRef } from "react";
import { toast } from "sonner";

import { useMarkAttendance } from "@/services/attendance/hooks";
import type { EnrolledMember } from "@/lib/face/match";
import { initialTracker, releaseRequest, trackFrame } from "@/lib/face/tracker";
import { serverMessage, useServerText } from "@/lib/errors";
import { T } from "@/lib/i18n";

const RETRY_AFTER_MS = 20_000;

/**
 * Feeds the members recognized in each frame to the tracker and marks whoever it says is present. A failed mark
 * is released after a pause, so a member still in view is tried again.
 */
export function useAutoMark(
  enrolled: readonly EnrolledMember[] | undefined,
  framesRequired: number
) {
  const mark = useMarkAttendance();
  const serverText = useServerText();
  const tracker = useRef(initialTracker(clubDate()));

  return (seen: ReadonlySet<string>) => {
    const step = trackFrame(tracker.current, clubDate(), seen, framesRequired);
    tracker.current = step.state;
    for (const studentId of step.toMark) {
      const name = enrolled?.find((m) => m.studentId === studentId)?.name ?? studentId;
      mark({ studentId }).then(
        ({ created }) =>
          created && toast.success(<T k="attendance_page.marked" values={{ name }} />),
        (error) => {
          toast.error(
            <T
              k="attendance_page.mark_failed"
              values={{ id: studentId, error: serverText(serverMessage(error)) }}
            />
          );
          setTimeout(
            () => (tracker.current = releaseRequest(tracker.current, studentId)),
            RETRY_AFTER_MS
          );
        }
      );
    }
  };
}
