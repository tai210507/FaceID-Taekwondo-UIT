import { cn } from "@tku-face-id/ui/lib/utils";

import { arrivalBuckets, type Arrival } from "@/lib/arrivals";

const CHART_HEIGHT = 168;
const SEGMENT_GAP = 2;
// At least this many slots per column, so a quiet day still reads as a scale rather than two giant blocks.
const MIN_SLOTS = 12;

export const clock = (time: number) =>
  new Date(time).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });

/** One segment per member, stacked in the time bucket they arrived in, over faint empty slots. */
export function ArrivalChart({ arrivals }: { arrivals: readonly Arrival[] }) {
  const result = arrivalBuckets(arrivals);
  if (!result)
    return (
      <div
        className="grid place-items-center border border-dashed text-xs text-muted-foreground"
        style={{ height: CHART_HEIGHT }}
      >
        Chưa có lượt điểm danh nào hôm nay.
      </div>
    );

  const { minutes, buckets } = result;
  const peak = Math.max(...buckets.map((b) => b.names.length));
  const slots = Math.max(MIN_SLOTS, peak);
  const segment = Math.max(2, (CHART_HEIGHT - SEGMENT_GAP * (slots - 1)) / slots);
  const labelEvery = Math.ceil(buckets.length / 6);
  const latest = buckets.findLastIndex((b) => b.names.length > 0);

  return (
    <figure className="space-y-2">
      <div
        role="img"
        aria-label={`${arrivals.length} lượt điểm danh, mỗi cột ${minutes} phút, đông nhất ${peak} người.`}
        className="flex items-end gap-1"
        style={{ height: CHART_HEIGHT }}
      >
        {buckets.map((bucket, i) => (
          <div
            key={bucket.start}
            title={`${clock(bucket.start)}: ${bucket.names.length ? bucket.names.join(", ") : "không ai"}`}
            className="flex min-w-0 flex-1 flex-col-reverse"
            style={{ gap: SEGMENT_GAP }}
          >
            {Array.from({ length: slots }, (_, slot) => (
              <span
                key={slot}
                className={cn(
                  "block",
                  slot >= bucket.names.length
                    ? "bg-foreground/[0.06]"
                    : i === latest
                      ? "bg-foreground"
                      : "bg-foreground/55",
                )}
                style={{ height: segment }}
              />
            ))}
          </div>
        ))}
      </div>
      <figcaption className="flex text-[11px] text-muted-foreground tabular-nums" aria-hidden>
        {buckets.map((bucket, i) => (
          <span key={bucket.start} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {i % labelEvery === 0 ? clock(bucket.start) : ""}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
