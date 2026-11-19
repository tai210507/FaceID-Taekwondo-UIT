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
import { useRef } from "react";

import { withProgressToast } from "@/lib/errors";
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
  onDeleted?: () => void;
}) {
  const remove = useRemoveMembers();
  const deleted = useRef(false);

  // The selection is cleared only once the exit animation ends, so the closing title keeps its count.
  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next || !deleted.current) return;

        deleted.current = false;
        onDeleted?.();
      }}
    >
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
            onClick={async () => {
              const deletedAll = await withProgressToast(remove({ studentIds: [...studentIds] }), {
                loading: <T k="members_page.deleting" values={{ n: studentIds.size }} />,
                success: <T k="members_page.deleted" values={{ n: studentIds.size }} />,
              });
              if (!deletedAll) return;

              deleted.current = true;
              onOpenChange(false);
            }}
          >
            <T k="delete" />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
