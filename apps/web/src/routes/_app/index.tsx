import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { sheetHeaderDate } from "@workspace/backend/convex/shared/clubDate";

import { PageHeader } from "@/components/page-header";
import { ArrivalsPanel } from "@/features/attendance/components/arrivals-panel";
import { CameraPanel } from "@/features/attendance/components/camera-panel";
import { Roster } from "@/features/attendance/components/roster";
import { Summary } from "@/features/attendance/components/summary";
import { RegisterButton } from "@/features/members/components/register-button";
import { useClubDate, weekday } from "@/lib/club-date";
import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";

export const Route = createFileRoute("/_app/")({ component: AttendancePage });

function AttendancePage() {
  const date = useClubDate();
  const { locale } = useLocale();
  // Registering opens its own camera, so attendance lets go of it until the dialog closes.
  const [registering, setRegistering] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title={<T k="attendance" />}
        description={
          <T
            k="attendance_page.session"
            values={{ weekday: weekday(date, DATE_LOCALE[locale]), date: sheetHeaderDate(date) }}
          />
        }
      >
        <RegisterButton onOpenChange={setRegistering} />
      </PageHeader>
      <Summary />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(27rem,0.75fr)]">
        <CameraPanel paused={registering} />
        <Roster />
      </div>
      <ArrivalsPanel />
    </div>
  );
}
