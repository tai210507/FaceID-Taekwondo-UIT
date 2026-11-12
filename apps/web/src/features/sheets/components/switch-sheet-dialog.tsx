import type { SheetTarget } from "@workspace/backend/convex/sheets";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { withErrorToast } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { usePreviewSheet, useSwitchSheet } from "@/services/sheets/hooks";

export function SwitchSheetDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const preview = usePreviewSheet();
  const switchSheet = useSwitchSheet();
  const [link, setLink] = useState("");
  const [tab, setTab] = useState("HKI");
  const [target, setTarget] = useState<(SheetTarget & { expectedVersion: number }) | null>(null);
  const [busy, startTransition] = useTransition();
  const run = (work: () => Promise<void>) => startTransition(() => withErrorToast(work));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <T k="change_sheet" />
          </DialogTitle>
          <DialogDescription>
            <T k="settings_page.switch_description" />
          </DialogDescription>
        </DialogHeader>
        {/* Editing the link or tab drops the last check, so switching always uses a fresh one. */}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sheetLink">
              <T k="settings_page.sheet_link" />
            </Label>
            <Input
              id="sheetLink"
              value={link}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              onChange={(e) => {
                setLink(e.target.value);
                setTarget(null);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sheetTab">
              <T k="settings_page.tab_name" />
            </Label>
            <Input
              id="sheetTab"
              value={tab}
              onChange={(e) => {
                setTab(e.target.value);
                setTarget(null);
              }}
            />
          </div>
          {target && (
            <p className="rounded-md bg-muted p-3 text-sm" role="status">
              <T
                k="settings_page.tab_valid"
                values={{ tab: target.tab, people: target.peopleCount, dates: target.dateHeaders }}
              />
              {target.peopleCount === 0 && <T k="settings_page.no_members_warning" />}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy || !link.trim() || !tab.trim()}
            onClick={() => run(async () => setTarget(await preview({ link, tab })))}
          >
            <T k="check" />
          </Button>
          <Button
            disabled={busy || !target}
            onClick={() =>
              run(async () => {
                const saved = await switchSheet({
                  link,
                  tab,
                  fingerprint: target!.fingerprint,
                  expectedVersion: target!.expectedVersion,
                });
                toast.success(<T k="settings_page.switched_tab" values={{ tab: saved.tab }} />);
                onOpenChange(false);
                setTarget(null);
              })
            }
          >
            <T k="settings_page.confirm_change" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
