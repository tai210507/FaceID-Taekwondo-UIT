import { Button } from "@workspace/ui/components/button";
import { ScanFace } from "lucide-react";
import { useMemo, useState } from "react";

import { T } from "@/lib/i18n";
import { useMembers } from "@/services/members/hooks";
import { useStaff } from "@/services/staff/hooks";

import { RegisterDialog } from "./register-dialog";

/** The Register Face ID button and its dialog, shown to managers only. `onOpenChange` lets a page pause its camera. */
export function RegisterButton({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const isManager = useStaff().role === "manager";
  const members = useMembers();
  const [open, setOpen] = useState(false);
  const ids = useMemo(() => new Set(members?.map((m) => m.studentId)), [members]);

  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  if (!isManager) return null;

  return (
    <>
      <Button size="lg" onClick={() => change(true)}>
        <ScanFace data-icon="inline-start" />
        <T k="register_face_id" />
      </Button>
      <RegisterDialog open={open} onOpenChange={change} existingIds={ids} />
    </>
  );
}
