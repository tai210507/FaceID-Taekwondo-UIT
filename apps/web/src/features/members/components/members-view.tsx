import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { ScanFace, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { SkeletonRows } from "@/components/skeleton-rows";
import { DeleteMembersDialog } from "@/features/members/components/delete-members-dialog";
import { MemberTable, MemberTableEmpty } from "@/features/members/components/member-table";
import { RegisterDialog } from "@/features/members/components/register-dialog";
import { fold } from "@/lib/fold";
import { T } from "@/lib/i18n";
import { useArrivalTimes } from "@/services/attendance/hooks";
import { useMembers } from "@/services/members/hooks";
import { useStaff } from "@/services/staff/hooks";

type Show = "all" | "present" | "absent";

/** The members page: search, today's filter, the table, and the manager's register and delete actions. */
export function MembersView({
  search,
  onSearchChange: setSearch,
}: {
  search: string;
  onSearchChange: (q: string) => void;
}) {
  const isManager = useStaff().role === "manager";
  const t = useTranslations("general");
  const members = useMembers();
  const presentAt = useArrivalTimes();
  const [show, setShow] = useState<Show>("all");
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
  else if (members.length === 0) {
    body = (
      <MemberTableEmpty
        title={<T k="no_face_ids" />}
        description={
          <T k={isManager ? "members_page.empty_manager" : "members_page.empty_staff"} />
        }
      />
    );
  } else if (visible.length === 0) {
    body = (
      <MemberTableEmpty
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
  } else {
    body = (
      <MemberTable
        members={visible}
        presentAt={presentAt}
        selected={isManager ? selected : undefined}
        onSelect={select}
      />
    );
  }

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
