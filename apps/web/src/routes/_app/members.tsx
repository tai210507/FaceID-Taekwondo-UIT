import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tku-face-id/ui/components/alert-dialog";
import { Button } from "@tku-face-id/ui/components/button";
import { Checkbox } from "@tku-face-id/ui/components/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@tku-face-id/ui/components/empty";
import { Input } from "@tku-face-id/ui/components/input";
import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tku-face-id/ui/components/table";
import { useMutation, useQuery } from "convex/react";
import { ScanFace, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { clock } from "@/components/arrival-chart";
import { fold } from "@/components/command-menu";
import { Panel } from "@/components/panel";
import { RegisterDialog } from "@/components/register-dialog";
import { Segmented } from "@/components/segmented";
import { SkeletonRows } from "@/components/skeleton-rows";
import { useClubDate } from "@/lib/club-date";
import { useTranslations } from "use-intl";

import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/members")({
  // The search box lives in the URL so the command menu can open this page filtered to one person.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === "string" && search.q ? { q: search.q } : {},
  component: MembersPage,
});

function MembersPage() {
  const { role } = useStaff();
  const { locale } = useLocale();
  const t = useTranslations("general");
  const isManager = role === "manager";
  const members = useQuery(api.members.list);
  const today = useQuery(api.attendance.byDate, { date: useClubDate() });
  const presentAt = useMemo(
    () => new Map(today?.map((row) => [row.studentId, row.markedAt])),
    [today]
  );
  const [show, setShow] = useState<"all" | "present" | "absent">("all");
  const remove = useMutation(api.members.remove);
  const search = Route.useSearch().q ?? "";
  const navigate = Route.useNavigate();
  const setSearch = (q: string) => navigate({ search: q ? { q } : {}, replace: true });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [registering, setRegistering] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const ids = useMemo(() => new Set(members?.map((m) => m.studentId)), [members]);
  const visible = useMemo(() => {
    const q = fold(search.trim());
    return (
      members?.filter(
        (m) =>
          (show === "all" || presentAt.has(m.studentId) === (show === "present")) &&
          (!q || fold(m.name).includes(q) || m.studentId.toLowerCase().includes(q))
      ) ?? []
    );
  }, [members, search, show, presentAt]);
  const presentCount = members?.filter((m) => presentAt.has(m.studentId)).length;
  const allVisibleSelected = visible.length > 0 && visible.every((m) => selected.has(m.studentId));

  const toggle = (studentId: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(studentId);
      else next.delete(studentId);
      return next;
    });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            <T k="members" />
          </h1>
          {members ? (
            <p className="text-sm text-muted-foreground">
              <T k="members_page.registered_count" values={{ n: members.length }} />
            </p>
          ) : (
            <Skeleton className="h-5 w-48" />
          )}
        </div>
        {isManager && (
          <Button size="lg" onClick={() => setRegistering(true)}>
            <ScanFace className="size-4" />
            <T k="register_face_id" />
          </Button>
        )}
      </header>

      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label={t("members_page.search_placeholder")}
              placeholder={t("members_page.search_placeholder")}
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Segmented
            label={t("members_page.filter_today")}
            options={[
              { id: "all", label: <T k="members_page.all" />, count: members?.length },
              { id: "present", label: <T k="present" />, count: presentCount },
              {
                id: "absent",
                label: <T k="absent" />,
                count:
                  members && presentCount !== undefined ? members.length - presentCount : undefined,
              },
            ]}
            value={show}
            onChange={setShow}
          />
          {isManager && selected.size > 0 && (
            <div className="flex items-center gap-2 sm:ml-auto">
              <span className="text-xs text-muted-foreground tabular-nums">
                <T k="members_page.selected_count" values={{ n: selected.size }} />
              </span>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                <T k="members_page.clear_selection" />
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
                <Trash2 />
                <T k="members_page.delete_selected" values={{ n: selected.size }} />
              </Button>
            </div>
          )}
        </div>

        {members === undefined ? (
          <SkeletonRows className="p-3" />
        ) : members.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                <T k="no_face_ids" />
              </EmptyTitle>
              <EmptyDescription>
                <T k={isManager ? "members_page.empty_manager" : "members_page.empty_staff"} />
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : visible.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                <T k="members_page.none_found" />
              </EmptyTitle>
              <EmptyDescription>
                {search.trim() ? (
                  <T k="members_page.no_match" values={{ q: search.trim() }} />
                ) : (
                  <T
                    k={
                      show === "present" ? "members_page.none_today" : "members_page.everyone_today"
                    }
                  />
                )}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="px-3 pb-2">
            <Table aria-label={t("members_page.list")}>
              <TableHeader>
                <TableRow>
                  {isManager && (
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label={t("members_page.select_all")}
                        checked={allVisibleSelected}
                        onCheckedChange={(on) => visible.forEach((m) => toggle(m.studentId, on))}
                      />
                    </TableHead>
                  )}
                  <TableHead>
                    <T k="name" />
                  </TableHead>
                  <TableHead>
                    <T k="student_id" />
                  </TableHead>
                  <TableHead>
                    <T k="today" />
                  </TableHead>
                  <TableHead className="hidden text-right sm:table-cell">
                    <T k="members_page.registered_on" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((m) => (
                  <TableRow key={m.studentId} data-state={selected.has(m.studentId) && "selected"}>
                    {isManager && (
                      <TableCell>
                        <Checkbox
                          aria-label={t("members_page.select_member", { name: m.name })}
                          checked={selected.has(m.studentId)}
                          onCheckedChange={(on) => toggle(m.studentId, on)}
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {m.studentId}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {presentAt.has(m.studentId) ? (
                        <span className="flex items-center gap-1.5">
                          <span className="size-1.5 bg-brand" aria-hidden />
                          <T k="present_at" values={{ time: clock(presentAt.get(m.studentId)!) }} />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                      {new Date(m.createdAt).toLocaleDateString(DATE_LOCALE[locale])}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      {isManager && (
        <RegisterDialog open={registering} onOpenChange={setRegistering} existingIds={ids} />
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              <T k="members_page.delete_title" values={{ n: selected.size }} />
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
                try {
                  await remove({ studentIds: [...selected] });
                  toast.success(<T k="members_page.deleted" values={{ n: selected.size }} />);
                  setSelected(new Set());
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              <T k="delete" />
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
