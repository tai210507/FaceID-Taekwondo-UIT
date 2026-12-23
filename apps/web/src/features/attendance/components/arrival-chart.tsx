import { cn } from "@workspace/ui/lib/utils";

import { useTranslations } from "use-intl";

import { arrivalBuckets, type Arrival } from "@/features/attendance/lib/arrivals";
import { clock } from "@/lib/club-date";
import { T } from "@/lib/i18n";

export const CHART_HEIGHT = 168;
const SEGMENT_GAP = 2;
// At least this many slots per column, so a quiet day still reads as a scale rather than two giant blocks.
const MIN_SLOTS = 12;

/** One segment per member, stacked in the time bucket they arrived in, over faint empty slots. */
export function ArrivalChart({ arrivals }: { arrivals: readonly Arrival[] }) {
  const result = arrivalBuckets(arrivals);
  const t = useTranslations("general");
  if (!result) {
    return (
      <div
        data-frame
        className="grid place-items-center text-xs text-muted-foreground before:border before:border-dashed"
        style={{ height: CHART_HEIGHT }}
      >
        <T k="chart.empty" />
      </div>
    );
  }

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
        aria-label={t("chart.summary", {
          n: arrivals.length,
          minutes,
          peak,
        })}
        className="flex items-end gap-1"
        style={{ height: CHART_HEIGHT }}
      >
        {buckets.map((bucket, i) => (
          <div
            key={bucket.start}
            title={`${clock(bucket.start)}: ${bucket.names.length ? bucket.names.join(", ") : t("chart.nobody")}`}
            className="flex min-w-0 flex-1 flex-col-reverse"
            style={{ gap: SEGMENT_GAP }}
          >
            {Array.from({ length: slots }, (_, slot) => (
              <span
                key={slot}
                className={cn("block", segmentColor(slot < bucket.names.length, i === latest))}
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

/** Empty slots are faint; the latest bucket with arrivals is full brand, earlier ones are softer. */
function segmentColor(filled: boolean, latest: boolean) {
  if (!filled) return "bg-foreground/[0.06]";
  if (latest) return "bg-brand";
  return "bg-brand/45";
}
