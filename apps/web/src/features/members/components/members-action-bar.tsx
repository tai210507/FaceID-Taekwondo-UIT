import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarItem,
  ActionBarSelection,
  ActionBarSeparator,
} from "@workspace/ui/components/action-bar";
import { CalendarCheck, CalendarX, Trash2, X } from "lucide-react";
import { useTranslations } from "use-intl";

import type { MemberRow } from "@/features/members/components/member-table";
import { useMemberActions } from "@/features/members/lib/use-member-actions";
import type { DataTableInstance } from "@/lib/data-table/features";
import { T } from "@/lib/i18n";

/** The floating bar for the selected members: today's check-in for all of them, or deleting their Face IDs. */
export function MembersActionBar({
  table,
  onDelete,
}: {
  table: DataTableInstance<MemberRow>;
  onDelete: (studentIds: string[]) => void;
}) {
  const t = useTranslations("general");
  const { setToday } = useMemberActions();
  const studentIds = Object.keys(table.store.state.rowSelection);

  return (
    <ActionBar
      open={studentIds.length > 0}
      onOpenChange={(open) => !open && table.resetRowSelection()}
    >
      <ActionBarSelection>
        <T k="members_page.selected_count" values={{ n: studentIds.length }} />
        <ActionBarSeparator />
        <ActionBarClose aria-label={t("members_page.clear_selection")}>
          <X />
        </ActionBarClose>
      </ActionBarSelection>
      <ActionBarSeparator />
      <ActionBarGroup>
        <ActionBarItem className="rounded-none" onClick={() => void setToday(studentIds, true)}>
          <CalendarCheck data-icon="inline-start" />
          <T k="members_page.mark_present" />
        </ActionBarItem>
        <ActionBarItem className="rounded-none" onClick={() => void setToday(studentIds, false)}>
          <CalendarX data-icon="inline-start" />
          <T k="members_page.mark_absent" />
        </ActionBarItem>
        {/* Keeps the selection open behind the confirm, so cancelling loses nothing. */}
        <ActionBarItem
          variant="destructive"
          className="rounded-none"
          onSelect={(e) => {
            e.preventDefault();
            onDelete(studentIds);
          }}
        >
          <Trash2 data-icon="inline-start" />
          <T k="members_page.delete_selected" values={{ n: studentIds.length }} />
        </ActionBarItem>
      </ActionBarGroup>
    </ActionBar>
  );
}
