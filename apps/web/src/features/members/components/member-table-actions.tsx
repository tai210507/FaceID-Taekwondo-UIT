import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  CalendarCheck,
  IdCard,
  MoreHorizontal,
  Pencil,
  TextCursorInput,
  Trash2,
} from "lucide-react";
import { useTranslations } from "use-intl";

import type { MemberRow } from "@/features/members/components/member-table";
import { useMemberTable } from "@/features/members/context/member-table-context";
import { useMemberActions } from "@/features/members/lib/use-member-actions";
import { T } from "@/lib/i18n";

/** A row's menu: edit the name or MSSV in place, set today's check-in, open the edit dialog, or delete the Face ID. */
export function MemberTableActions({ row }: { row: MemberRow }) {
  const t = useTranslations("general");
  const { setEditing, openEdit, openDelete } = useMemberTable();
  const { setToday } = useMemberActions();
  const present = row.arrivedAt !== undefined;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-none"
            aria-label={t("members_page.actions_for", { name: row.name })}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => setEditing({ studentId: row.studentId, field: "name" })}>
            <TextCursorInput />
            <T k="members_page.rename" />
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setEditing({ studentId: row.studentId, field: "studentId" })}
          >
            <IdCard />
            <T k="members_page.change_id" />
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <CalendarCheck />
              <T k="today" />
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={present ? "present" : "absent"}
                onValueChange={(value) => {
                  const next = value === "present";
                  if (next !== present) void setToday([row.studentId], next);
                }}
              >
                <DropdownMenuRadioItem value="present" closeOnClick>
                  <T k="present" />
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="absent" closeOnClick>
                  <T k="absent" />
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onClick={() => openEdit(row)}>
            <Pencil />
            <T k="members_page.edit" />
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => openDelete([row.studentId])}>
          <Trash2 />
          <T k="members_page.delete_face_id" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
