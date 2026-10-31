import { clubDate } from "@tku-face-id/backend/convex/lib/clubDate";
import { useEffect, useState } from "react";

/** Today's club date (Asia/Ho_Chi_Minh), re-read every 30 s so a session left open past midnight rolls over. */
export function useClubDate() {
  const [date, setDate] = useState(clubDate);
  useEffect(() => {
    const timer = setInterval(() => setDate(clubDate()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return date;
}
