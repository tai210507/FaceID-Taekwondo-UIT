import { clock } from "@/lib/club-date";
import { T } from "@/lib/i18n";

/** "Present at HH:MM" behind the brand dot, or nothing for a member not checked in today. */
export function PresentAt({ time }: { time: number | undefined }) {
  if (time === undefined) return null;

  return (
    <>
      <span className="size-1.5 bg-brand" aria-hidden />
      <T k="present_at" values={{ time: clock(time) }} />
    </>
  );
}
