import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import type { MemberRow } from "@/features/members/components/member-table";
import { type MemberField, useMemberTable } from "@/features/members/context/member-table-context";
import { useMemberActions } from "@/features/members/lib/use-member-actions";
import { MemberEditSchema } from "@/features/members/lib/validations";
import { ServerText } from "@/lib/errors";

const LABEL = { name: "name", studentId: "student_id" } as const;

/** A name or MSSV cell that turns into a text field when its row menu picks Rename or Change student ID. */
export function MemberTableCell({ row, field }: { row: MemberRow; field: MemberField }) {
  const { editing } = useMemberTable();
  const value = row[field];

  if (editing?.studentId === row.studentId && editing.field === field) {
    return <MemberTableCellInput row={row} field={field} />;
  }

  return (
    <span className={cn("block truncate", field === "name" && "font-medium")} title={value}>
      {value}
    </span>
  );
}

function MemberTableCellInput({ row, field }: { row: MemberRow; field: MemberField }) {
  const t = useTranslations("general");
  const { setEditing } = useMemberTable();
  const { saveDetails } = useMemberActions();
  const [draft, setDraft] = useState(row[field]);
  // Enter saves and unmounts the field, which can also fire blur; save only once.
  const done = useRef(false);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    setEditing(null);

    const next = { studentId: row.studentId, name: row.name, [field]: draft.trim() };
    if (!save || next[field] === row[field]) return;

    const parsed = MemberEditSchema.shape[field].safeParse(next[field]);
    if (!parsed.success) {
      toast.error(<ServerText message={parsed.error.issues[0]!.message} />);
      return;
    }

    void saveDetails(row, next);
  };

  return (
    <Input
      autoFocus
      aria-label={t(LABEL[field])}
      className="h-7"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
    />
  );
}
