import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { toast } from "sonner";

import { withErrorToast } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { useRemoveMembers } from "@/services/members/hooks";

export function DeleteMembersDialog({
  open,
  onOpenChange,
  studentIds,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentIds: ReadonlySet<string>;
  onDeleted: () => void;
}) {
  const remove = useRemoveMembers();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <T k="members_page.delete_title" values={{ n: studentIds.size }} />
          </AlertDialogTitle>
          <AlertDialogDescription>
            <T k="members_page.delete_description" />
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <T k="cancel" />
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              withErrorToast(async () => {
                await remove({ studentIds: [...studentIds] });
                toast.success(<T k="members_page.deleted" values={{ n: studentIds.size }} />);
                onDeleted();
              })
            }
          >
            <T k="delete" />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
