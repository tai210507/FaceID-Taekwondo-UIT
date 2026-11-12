import { useEffect, useState } from "react";

import { CLUB_TIME_ZONE } from "@/lib/club-date";
import { T } from "@/lib/i18n";

/** The time on the club's clock, ticking each second. */
export function SignInClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span>
      <T k="login.club_time" />{" "}
      <time dateTime={now.toISOString()} className="text-foreground tabular-nums">
        {now.toLocaleTimeString("vi-VN", { timeZone: CLUB_TIME_ZONE, hour12: false })}
      </time>
    </span>
  );
}
