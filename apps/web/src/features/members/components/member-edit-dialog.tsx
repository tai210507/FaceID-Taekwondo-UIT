import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { FieldGroup } from "@workspace/ui/components/field";

import { useAppForm } from "@/components/form/hooks";
import type { MemberRow } from "@/features/members/components/member-table";
import { useMemberActions } from "@/features/members/lib/use-member-actions";
import { MemberEditSchema } from "@/features/members/lib/validations";
import { T } from "@/lib/i18n";

/** Edits a member's name, MSSV and today's check-in in one form. `member` stays set while the dialog closes. */
export function MemberEditDialog({
  member,
  open,
  onOpenChange,
}: {
  member: MemberRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <T k="members_page.edit_title" />
          </DialogTitle>
          <DialogDescription>
            <T k="members_page.edit_description" />
          </DialogDescription>
        </DialogHeader>
        {member && (
          <MemberEditForm
            key={member.studentId}
            member={member}
            onSaved={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MemberEditForm({ member, onSaved }: { member: MemberRow; onSaved: () => void }) {
  const { saveMember } = useMemberActions();
  const from = {
    studentId: member.studentId,
    name: member.name,
    present: member.arrivedAt !== undefined,
  };

  const form = useAppForm({
    defaultValues: from,
    validators: { onChange: MemberEditSchema },
    onSubmit: async ({ value }) => {
      const to = MemberEditSchema.parse(value);
      if (await saveMember(from, to)) onSaved();
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-6"
    >
      <FieldGroup>
        <form.AppField name="name">
          {(field) => <field.Input label={<T k="name" />} autoFocus />}
        </form.AppField>
        <form.AppField name="studentId">
          {(field) => <field.Input label={<T k="student_id" />} />}
        </form.AppField>
        <form.AppField name="present">
          {(field) => <field.Checkbox label={<T k="members_page.present_today" />} />}
        </form.AppField>
      </FieldGroup>
      <DialogFooter>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              <T k="members_page.save" />
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
