const STEPS_MINUTES = [5, 10, 15, 30, 60];
const MAX_BARS = 36;
const MIN_BARS = 12;

export type Arrival = { markedAt: number; name: string };
export type ArrivalBucket = { start: number; names: string[] };

/**
 * Today's arrivals grouped into equal time buckets, from the first arrival's bucket to the last one's, using the
 * smallest step that fits in MAX_BARS. Steps divide an hour and the club's UTC+7 offset is whole hours, so buckets
 * start on round local times.
 */
export function arrivalBuckets(arrivals: readonly Arrival[]) {
  if (arrivals.length === 0) return null;
  const times = arrivals.map((a) => a.markedAt);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const minutes =
    STEPS_MINUTES.find((step) => (last - first) / (step * 60_000) < MAX_BARS - 1) ?? 60;
  const stepMs = minutes * 60_000;
  const start = Math.floor(first / stepMs) * stepMs;
  const count = Math.max(MIN_BARS, Math.floor((last - start) / stepMs) + 1);
  const buckets: ArrivalBucket[] = Array.from({ length: count }, (_, i) => ({
    start: start + i * stepMs,
    names: [],
  }));
  for (const { markedAt, name } of [...arrivals].sort((a, b) => a.markedAt - b.markedAt)) {
    buckets[Math.floor((markedAt - start) / stepMs)]!.names.push(name);
  }
  return { minutes, buckets };
}
