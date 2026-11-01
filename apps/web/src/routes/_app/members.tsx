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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tku-face-id/ui/components/table";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ScanFace, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { PresentAt } from "@/components/present-at";
import { RegisterDialog } from "@/components/register-dialog";
import { Segmented } from "@/components/segmented";
import { SkeletonRows } from "@/components/skeleton-rows";
import { useArrivalTimes } from "@/lib/attendance";
import { withErrorToast } from "@/lib/errors";
import { fold } from "@/lib/fold";
import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";
import { useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/members")({
  // The search box lives in the URL so the command menu can open this page filtered to one person.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === "string" && search.q ? { q: search.q } : {},
  component: MembersPage,
});

type Member = FunctionReturnType<typeof api.members.list>[number];
type Show = "all" | "present" | "absent";

function MembersPage() {
  const isManager = useStaff().role === "manager";
  const t = useTranslations("general");
  const members = useQuery(api.members.list);
  const presentAt = useArrivalTimes();
  const [show, setShow] = useState<Show>("all");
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

  const select = (studentIds: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of studentIds) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  let body: ReactNode;
  if (members === undefined) body = <SkeletonRows className="p-3" />;
  else if (members.length === 0)
    body = (
      <EmptyState
        title={<T k="no_face_ids" />}
        description={
          <T k={isManager ? "members_page.empty_manager" : "members_page.empty_staff"} />
        }
      />
    );
  else if (visible.length === 0)
    body = (
      <EmptyState
        title={<T k="members_page.none_found" />}
        description={
          search.trim() ? (
            <T k="members_page.no_match" values={{ q: search.trim() }} />
          ) : (
            <T k={show === "present" ? "members_page.none_today" : "members_page.everyone_today"} />
          )
        }
      />
    );
  else
    body = (
      <MemberTable
        members={visible}
        presentAt={presentAt}
        selected={isManager ? selected : undefined}
        onSelect={select}
      />
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title={<T k="members" />}
        description={
          members && <T k="members_page.registered_count" values={{ n: members.length }} />
        }
      >
        {isManager && (
          <Button size="lg" onClick={() => setRegistering(true)}>
            <ScanFace className="size-4" />
            <T k="register_face_id" />
          </Button>
        )}
      </PageHeader>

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
        {body}
      </Panel>

      {isManager && (
        <>
          <RegisterDialog open={registering} onOpenChange={setRegistering} existingIds={ids} />
          <DeleteMembersDialog
            open={confirming}
            onOpenChange={setConfirming}
            studentIds={selected}
            onDeleted={() => setSelected(new Set())}
          />
        </>
      )}
    </div>
  );
}

function EmptyState({ title, description }: { title: ReactNode; description: ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The member list. With `selected`, each row gets a checkbox for bulk deletion. */
function MemberTable({
  members,
  presentAt,
  selected,
  onSelect,
}: {
  members: Member[];
  presentAt: ReadonlyMap<string, number>;
  selected: ReadonlySet<string> | undefined;
  onSelect: (studentIds: string[], on: boolean) => void;
}) {
  const t = useTranslations("general");
  const { locale } = useLocale();
  return (
    <div className="px-3 pb-2">
      <Table aria-label={t("members_page.list")}>
        <TableHeader>
          <TableRow>
            {selected && (
              <TableHead className="w-10">
                <Checkbox
                  aria-label={t("members_page.select_all")}
                  checked={members.every((m) => selected.has(m.studentId))}
                  onCheckedChange={(on) =>
                    onSelect(
                      members.map((m) => m.studentId),
                      on
                    )
                  }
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
          {members.map((m) => (
            <TableRow key={m.studentId} data-state={selected?.has(m.studentId) && "selected"}>
              {selected && (
                <TableCell>
                  <Checkbox
                    aria-label={t("members_page.select_member", { name: m.name })}
                    checked={selected.has(m.studentId)}
                    onCheckedChange={(on) => onSelect([m.studentId], on)}
                  />
                </TableCell>
              )}
              <TableCell className="font-medium">{m.name}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">{m.studentId}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">
                {presentAt.has(m.studentId) ? (
                  <span className="flex items-center gap-1.5">
                    <PresentAt time={presentAt.get(m.studentId)} />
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
  );
}

function DeleteMembersDialog({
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
  const remove = useMutation(api.members.remove);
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
