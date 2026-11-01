import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Badge } from "@tku-face-id/ui/components/badge";
import { Button } from "@tku-face-id/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@tku-face-id/ui/components/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tku-face-id/ui/components/table";
import { cn } from "@tku-face-id/ui/lib/utils";
import { useMutation, useQuery } from "convex/react";
import { RotateCw } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";

import { Panel, PanelHeader } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { SkeletonRows } from "@/components/skeleton-rows";
import { useTodayAttendance, type AttendanceRow } from "@/lib/attendance";
import { clock } from "@/lib/club-date";
import { ServerText, useServerText } from "@/lib/errors";
import { T, type MessageKey } from "@/lib/i18n";
import { useStaff } from "@/lib/staff";

type Absent = { studentId: string; name: string };

/** Today's list, switchable between who checked in (newest first) and who has not (by name). */
export function Roster() {
  const [view, setView] = useState<"present" | "absent">("present");
  const t = useTranslations("general");
  const today = useTodayAttendance();
  const enrolled = useQuery(api.members.enrolled);
  const absent = useMemo(() => {
    if (!today || !enrolled) return undefined;
    const present = new Set(today.map((row) => row.studentId));
    return enrolled
      .filter((m) => !present.has(m.studentId))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [enrolled, today]);

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title={<T k="today" />}
        description={
          <T
            k={
              view === "present" ? "attendance_page.newest_first" : "attendance_page.sorted_by_name"
            }
          />
        }
        action={
          <Segmented
            label={t("attendance_page.today_list")}
            options={[
              { id: "present", label: <T k="present" />, count: today?.length },
              { id: "absent", label: <T k="absent" />, count: absent?.length },
            ]}
            value={view}
            onChange={setView}
          />
        }
      />
      <div className="relative min-h-72 flex-1">
        <div className="inset-0 overflow-auto p-4 pt-2 xl:absolute">
          {view === "present" ? <PresentList rows={today} /> : <AbsentList rows={absent} />}
        </div>
      </div>
    </Panel>
  );
}

function PresentList({ rows }: { rows: AttendanceRow[] | undefined }) {
  if (!rows) return <SkeletonRows className="pt-2" />;
  if (!rows.length)
    return (
      <EmptyState
        title="attendance_page.empty_present_title"
        description="attendance_page.empty_present_description"
      />
    );
  return <PresentTable rows={rows} />;
}

function AbsentList({ rows }: { rows: Absent[] | undefined }) {
  if (!rows) return <SkeletonRows className="pt-2" />;
  if (!rows.length)
    return (
      <EmptyState
        title="attendance_page.all_here_title"
        description="attendance_page.all_here_description"
      />
    );
  return <AbsentTable rows={rows} />;
}

function EmptyState({ title, description }: { title: MessageKey; description: MessageKey }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <T k={title} />
        </EmptyTitle>
        <EmptyDescription>
          <T k={description} />
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function AbsentTable({ rows }: { rows: Absent[] }) {
  return (
    <Table aria-label={useTranslations("general")("not_checked_in")}>
      <TableHeader>
        <TableRow>
          <TableHead>
            <T k="name" />
          </TableHead>
          <TableHead className="text-right">
            <T k="student_id" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.studentId}>
            <TableCell className="font-medium">{row.name}</TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">
              {row.studentId}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PresentTable({ rows }: { rows: AttendanceRow[] }) {
  const { role } = useStaff();
  const retry = useMutation(api.attendance.retrySheet);
  const t = useTranslations("general");
  return (
    <Table aria-label={t("attendance_page.present_today")}>
      <TableHeader>
        <TableRow>
          <TableHead>
            <T k="name" />
          </TableHead>
          <TableHead className="hidden sm:table-cell">
            <T k="student_id" />
          </TableHead>
          <TableHead className="text-right">
            <T k="time" />
          </TableHead>
          <TableHead>Google Sheet</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.id}
            className={cn(
              // Rows mount once; only a mark from the last half minute slides in, not the whole list on load.
              Date.now() - row.markedAt < 30_000 &&
                "duration-500 animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none"
            )}
          >
            <TableCell className="min-w-36 font-medium whitespace-normal">
              {row.name}
              {row.sheet.status === "failed" && (
                <span className="mt-0.5 block text-xs font-normal text-destructive">
                  <ServerText message={row.sheet.error} />
                </span>
              )}
            </TableCell>
            <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
              {row.studentId}
            </TableCell>
            <TableCell className="text-right tabular-nums">{clock(row.markedAt)}</TableCell>
            <TableCell>
              <div className="flex items-center gap-1">
                <SheetBadge sheet={row.sheet} />
                {row.sheet.status === "failed" && role === "manager" && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("attendance_page.retry_row", { id: row.studentId })}
                    title={t("attendance_page.retry_title")}
                    onClick={() => retry({ id: row.id })}
                  >
                    <RotateCw />
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SheetBadge({ sheet }: { sheet: AttendanceRow["sheet"] }) {
  const serverText = useServerText();
  switch (sheet.status) {
    case "pending":
      return (
        <Badge variant="secondary" title={sheet.lastError && serverText(sheet.lastError)}>
          {sheet.attempts ? (
            <T k="attendance_page.retrying" values={{ n: sheet.attempts }} />
          ) : (
            <T k="attendance_page.writing" />
          )}
        </Badge>
      );
    case "written":
      return (
        <Badge variant="outline">
          <T k="attendance_page.wrote_cell" values={{ cell: sheet.cell }} />
        </Badge>
      );
    case "already":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          <T k="attendance_page.already_cell" values={{ cell: sheet.cell }} />
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="destructive">
          <T k="attendance_page.not_written" />
        </Badge>
      );
  }
}
