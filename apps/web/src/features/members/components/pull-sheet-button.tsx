import { Button } from "@workspace/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

import { withProgressToast } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { usePullMembers } from "@/services/members/hooks";
import { useCurrentSheet } from "@/services/sheets/hooks";
import { useStaff } from "@/services/staff/hooks";

/** The manager's button that copies names edited in the Sheet back into the app. Hidden until a Sheet is connected. */
export function PullSheetButton() {
  const isManager = useStaff().role === "manager";
  const sheet = useCurrentSheet();
  const pull = usePullMembers();
  const [pulling, setPulling] = useState(false);

  if (!isManager || !sheet) return null;

  const run = async () => {
    setPulling(true);
    await withProgressToast(pull({}), {
      loading: <T k="members_page.pulling" />,
      success: (counts) => <T k="members_page.pulled" values={counts} />,
    });
    setPulling(false);
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button size="lg" variant="outline" disabled={pulling} onClick={run} />}
      >
        <RefreshCw data-icon="inline-start" />
        <T k="members_page.pull_sheet" />
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        <T k="members_page.pull_sheet_hint" />
      </TooltipContent>
    </Tooltip>
  );
}
