/**
 * Decides when a recognized face becomes an attendance mark, with the legacy app's rule: a member must be
 * matched on `framesRequired` consecutive inference frames, and is requested at most once per club day.
 * Pure state in, state out, so the camera loop stays a thin shell.
 */
export interface TrackerState {
  date: string;
  streaks: ReadonlyMap<string, number>;
  requested: ReadonlySet<string>;
}

export const initialTracker = (date: string): TrackerState => ({
  date,
  streaks: new Map(),
  requested: new Set(),
});

export function trackFrame(
  state: TrackerState,
  date: string,
  seen: ReadonlySet<string>,
  framesRequired: number,
): { state: TrackerState; toMark: string[] } {
  const base = state.date === date ? state : initialTracker(date);
  const streaks = new Map<string, number>();
  for (const id of seen) streaks.set(id, (base.streaks.get(id) ?? 0) + 1);
  const toMark = [...streaks]
    .filter(([id, n]) => n >= framesRequired && !base.requested.has(id))
    .map(([id]) => id);
  const requested = toMark.length ? new Set([...base.requested, ...toMark]) : base.requested;
  return { state: { date, streaks, requested }, toMark };
}

/** Lets a member be requested again, after a mark call failed before reaching the server. */
export function releaseRequest(state: TrackerState, studentId: string): TrackerState {
  const requested = new Set(state.requested);
  requested.delete(studentId);
  return { ...state, requested };
}
