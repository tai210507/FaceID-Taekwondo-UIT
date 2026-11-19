import { api } from "@workspace/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import type { FunctionReturnType } from "convex/server";
import { useMemo } from "react";

import { useClubDate } from "@/lib/club-date";

export type AttendanceRow = FunctionReturnType<typeof api.attendance.queries.byDate>[number];

/** Today's check-ins, newest first. Undefined until the query answers. */
export function useTodayAttendance() {
  return useQuery(api.attendance.queries.byDate, { date: useClubDate() });
}

/** When each member checked in today, by student ID. Empty until the query answers. */
export function useArrivalTimes() {
  const today = useTodayAttendance();
  return useMemo(() => new Map(today?.map((row) => [row.studentId, row.markedAt])), [today]);
}

export const useMarkAttendance = () => useMutation(api.attendance.mutations.mark);

/** Removes today's mark for members, and its 1 from the Google Sheet. */
export const useUnmarkAttendance = () => useMutation(api.attendance.mutations.unmark);

export const useRetrySheet = () => useMutation(api.attendance.mutations.retrySheet);
