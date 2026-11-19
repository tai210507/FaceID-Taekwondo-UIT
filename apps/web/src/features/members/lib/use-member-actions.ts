import { useTranslations } from "use-intl";

import { withProgressToast } from "@/lib/errors";
import { useMarkAttendance, useUnmarkAttendance } from "@/services/attendance/hooks";
import { useEditMember } from "@/services/members/hooks";

type Details = { studentId: string; name: string };

/** The manager's member edits, each shown as one progress toast. Each resolves to whether it worked. */
export function useMemberActions() {
  const t = useTranslations("general");
  const edit = useEditMember();
  const mark = useMarkAttendance();
  const unmark = useUnmarkAttendance();

  const changeDetails = (from: Details, to: Details) =>
    edit({ studentId: from.studentId, name: to.name, newStudentId: to.studentId });

  const changeToday = (studentIds: string[], present: boolean) =>
    present
      ? Promise.all(studentIds.map((studentId) => mark({ studentId })))
      : unmark({ studentIds });

  const todayMessages = (n: number, present: boolean) => ({
    loading: t("members_page.updating_today"),
    success: t(present ? "members_page.marked_present" : "members_page.marked_absent", { n }),
  });

  return {
    saveDetails: (from: Details, to: Details) =>
      withProgressToast(changeDetails(from, to), {
        loading: t("members_page.saving", { name: to.name }),
        success: t("members_page.saved", { name: to.name }),
      }),

    setToday: (studentIds: string[], present: boolean) =>
      withProgressToast(
        changeToday(studentIds, present),
        todayMessages(studentIds.length, present)
      ),

    /** The edit dialog's save: details first, so a today change applies to the new student ID. */
    saveMember: (from: Details & { present: boolean }, to: Details & { present: boolean }) => {
      const detailsChanged = from.name !== to.name || from.studentId !== to.studentId;
      const work = (async () => {
        if (detailsChanged) await changeDetails(from, to);
        if (from.present !== to.present) await changeToday([to.studentId], to.present);
      })();

      return withProgressToast(work, {
        loading: t("members_page.saving", { name: to.name }),
        success: t("members_page.saved", { name: to.name }),
      });
    },
  };
}
