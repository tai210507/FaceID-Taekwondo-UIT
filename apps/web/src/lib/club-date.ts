import { clubDate } from "@workspace/backend/convex/shared/clubDate";
import { useEffect, useState } from "react";

export const CLUB_TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Today's club date, re-read every 30 s so a session left open past midnight rolls over. */
export function useClubDate() {
  const [date, setDate] = useState(clubDate);
  useEffect(() => {
    const timer = setInterval(() => setDate(clubDate()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return date;
}

/** A timestamp as HH:MM on the club's clock. */
export const clock = (time: number) =>
  new Date(time).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: CLUB_TIME_ZONE,
  });

/** The weekday name of a YYYY-MM-DD club date, in the given BCP 47 locale. */
export const weekday = (date: string, dateLocale: string) =>
  new Date(`${date}T12:00:00+07:00`).toLocaleDateString(dateLocale, {
    weekday: "long",
    timeZone: CLUB_TIME_ZONE,
  });
