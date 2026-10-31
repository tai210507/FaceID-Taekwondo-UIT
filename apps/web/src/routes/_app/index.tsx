import { Link, createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { Id } from "@tku-face-id/backend/convex/_generated/dataModel";
import { clubDate, sheetHeaderDate } from "@tku-face-id/backend/convex/lib/clubDate";
import { Badge } from "@tku-face-id/ui/components/badge";
import { Button } from "@tku-face-id/ui/components/button";
import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import { cn } from "@tku-face-id/ui/lib/utils";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@tku-face-id/ui/components/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tku-face-id/ui/components/table";
import { useMutation, useQuery } from "convex/react";
import { CircleAlert, CircleCheck, Play, RotateCw, Square } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ArrivalChart, CHART_HEIGHT, clock } from "@/components/arrival-chart";
import { CameraView, type FaceOverlay } from "@/components/camera-view";
import { Panel, PanelHeader } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { SkeletonRows } from "@/components/skeleton-rows";
import { FaceIndex } from "@/face/match";
import { initialTracker, releaseRequest, trackFrame } from "@/face/tracker";
import { useFaceSession } from "@/face/use-face-session";
import { useClubDate } from "@/lib/club-date";
import { useDeviceSettings } from "@/lib/device-settings";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/")({ component: AttendancePage });

const RETRY_AFTER_MS = 20_000;

function AttendancePage() {
  const date = useClubDate();
  const [settings] = useDeviceSettings();
  const [active, setActive] = useState(false);
  const enrolled = useQuery(api.members.enrolled);
  const today = useQuery(api.attendance.byDate, { date });
  const sheet = useQuery(api.sheets.current);
  const mark = useMutation(api.attendance.mark);
  const index = useMemo(() => enrolled && new FaceIndex(enrolled), [enrolled]);
  const tracker = useRef(initialTracker(date));
  const present = useMemo(() => new Set(today?.map((r) => r.studentId)), [today]);
  const presentRef = useRef(present);
  presentRef.current = present;

  const session = useFaceSession({
    active,
    cameraId: settings.cameraId,
    fps: settings.aiFps,
    onFrame: async ({ frame, faces, engine }) => {
      const overlays: FaceOverlay[] = [];
      const seen = new Set<string>();
      for (const face of faces) {
        const match = index?.match(
          await engine.embed(frame, face),
          settings.threshold,
          settings.margin,
        );
        if (!match) {
          overlays.push({ face, label: "Không rõ", tone: "unknown" });
          continue;
        }
        seen.add(match.studentId);
        const done = presentRef.current.has(match.studentId);
        overlays.push({
          face,
          label: `${match.studentId} · ${done ? "OK" : match.score.toFixed(2)}`,
          tone: "match",
        });
      }
      const step = trackFrame(tracker.current, clubDate(), seen, settings.framesRequired);
      tracker.current = step.state;
      for (const studentId of step.toMark) {
        mark({ studentId }).then(
          ({ created }) => created && toast.success(`Đã điểm danh ${nameOf(enrolled, studentId)}`),
          (error) => {
            toast.error(`Chưa điểm danh ${studentId}: ${errorMessage(error)}`);
            setTimeout(
              () => (tracker.current = releaseRequest(tracker.current, studentId)),
              RETRY_AFTER_MS,
            );
          },
        );
      }
      return overlays;
    },
  });

  const noMembers = enrolled !== undefined && enrolled.length === 0;
  const absent = useMemo(
    () =>
      today &&
      enrolled
        ?.filter((m) => !present.has(m.studentId))
        .sort((a, b) => a.name.localeCompare(b.name, "vi")),
    [enrolled, present, today],
  );
  const times = today?.map((r) => r.markedAt) ?? [];
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Điểm danh</h1>
          <p className="text-sm text-muted-foreground">
            Buổi tập {weekday(date)}, {sheetHeaderDate(date)}
          </p>
        </div>
      </header>

      <Summary
        enrolled={enrolled?.length}
        today={today}
        tab={sheet === undefined ? undefined : (sheet?.tab ?? null)}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(27rem,0.75fr)]">
        <Panel>
          <PanelHeader
            title="Camera"
            description={
              session.status.state === "live"
                ? `Đang nhận diện, ${settings.aiFps} khung/giây`
                : "Camera đang tắt"
            }
            action={
              active && (
                <div className="flex items-center gap-3">
                  {session.status.state === "live" && (
                    <span className="flex items-center gap-1.5 text-xs text-brand">
                      <span
                        className="size-1.5 animate-pulse bg-current motion-reduce:animate-none"
                        aria-hidden
                      />
                      Trực tiếp
                    </span>
                  )}
                  <Button variant="outline" onClick={() => setActive(false)}>
                    <Square />
                    Dừng điểm danh
                  </Button>
                </div>
              )
            }
          />
          <div className="p-4">
            <CameraView
              videoRef={session.videoRef}
              status={session.status}
              overlays={session.overlays}
              frameSize={session.frameSize}
              idle={
                <Readiness
                  enrolled={enrolled?.length}
                  cameraChosen={settings.cameraId !== null}
                  tab={sheet === undefined ? undefined : (sheet?.tab ?? null)}
                  canStart={!noMembers && Boolean(index)}
                  onStart={() => setActive(true)}
                />
              }
            />
          </div>
        </Panel>
        <Roster today={today} absent={absent} />
      </div>

      <Panel>
        <PanelHeader
          title="Lượt đến theo giờ"
          description={
            times.length
              ? `Từ ${clock(Math.min(...times))} đến ${clock(Math.max(...times))}. Mỗi ô là một người.`
              : "Mỗi ô là một người."
          }
        />
        <div className="p-4">
          {today ? (
            <ArrivalChart arrivals={today} />
          ) : (
            <Skeleton style={{ height: CHART_HEIGHT }} />
          )}
        </div>
      </Panel>
    </div>
  );
}

/** What the camera panel shows before a session: the three things attendance depends on, then the start button. */
function Readiness({
  enrolled,
  cameraChosen,
  tab,
  canStart,
  onStart,
}: {
  enrolled: number | undefined;
  cameraChosen: boolean;
  tab: string | null | undefined;
  canStart: boolean;
  onStart: () => void;
}) {
  // A check whose query has not answered yet has no label and shows a skeleton line.
  const checks = [
    {
      id: "members",
      ok: Boolean(enrolled),
      label:
        enrolled === undefined
          ? undefined
          : enrolled
            ? `${enrolled} Face ID sẵn sàng nhận diện`
            : "Chưa có Face ID nào",
      fix: enrolled === 0 && { to: "/members" as const, text: "Đăng ký" },
    },
    {
      id: "camera",
      ok: true,
      label: cameraChosen ? "Camera đã chọn trong Cài đặt" : "Camera mặc định của máy",
      fix: { to: "/settings" as const, text: "Đổi" },
    },
    {
      id: "sheet",
      ok: Boolean(tab),
      label:
        tab === undefined
          ? undefined
          : tab
            ? `Ghi vào Google Sheet, tab ${tab}`
            : "Chưa có Google Sheet, chỉ lưu trong app",
      fix: tab === null && { to: "/settings" as const, text: "Cấu hình" },
    },
  ];
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-5 p-6">
      <ul className="w-full max-w-sm space-y-2.5 text-sm">
        {checks.map(({ id, ok, label, fix }) => (
          <li key={id} className="flex h-5 items-center gap-2.5">
            {label === undefined ? (
              <>
                <Skeleton className="size-4 shrink-0" />
                <Skeleton className="h-4 w-48" />
                <span className="sr-only">Đang kiểm tra</span>
              </>
            ) : ok ? (
              <CircleCheck className="size-4 shrink-0 text-brand" aria-label="Sẵn sàng" />
            ) : (
              <CircleAlert className="size-4 shrink-0 text-amber-500" aria-label="Cần xử lý" />
            )}
            <span className="min-w-0 flex-1">{label}</span>
            {fix && (
              <Link
                to={fix.to}
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {fix.text}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <Button size="lg" className="w-full max-w-sm" disabled={!canStart} onClick={onStart}>
        <Play />
        Bắt đầu điểm danh
      </Button>
    </div>
  );
}

const weekday = (date: string) =>
  new Date(`${date}T12:00:00+07:00`).toLocaleDateString("vi-VN", {
    weekday: "long",
    timeZone: "Asia/Ho_Chi_Minh",
  });

const nameOf = (members: { studentId: string; name: string }[] | undefined, studentId: string) =>
  members?.find((m) => m.studentId === studentId)?.name ?? studentId;

type Row = NonNullable<ReturnType<typeof useQuery<typeof api.attendance.byDate>>>[number];

function Summary({
  enrolled,
  today,
  tab,
}: {
  enrolled: number | undefined;
  today: Row[] | undefined;
  tab: string | null | undefined;
}) {
  const count = (status: Row["sheet"]["status"]) =>
    today?.filter((r) => r.sheet.status === status).length ?? 0;
  const failed = count("failed");
  const pending = count("pending");
  const latest = today?.[0];
  // The notes read all three queries, so the row waits for all of them rather than flashing a wrong note.
  if (enrolled === undefined || today === undefined || tab === undefined) {
    return (
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {["Có mặt", "Chưa đến", "Đã ghi Google Sheet", "Lượt gần nhất"].map((label) => (
          <Stat key={label} label={label} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Stat
        label="Có mặt"
        value={today.length}
        unit={`/ ${enrolled}`}
        note={
          enrolled
            ? `${Math.round((today.length / enrolled) * 100)}% người có Face ID`
            : "Chưa có ai đăng ký Face ID"
        }
      />
      <Stat label="Chưa đến" value={Math.max(0, enrolled - today.length)} note="Người có Face ID" />
      <Stat
        label="Đã ghi Google Sheet"
        value={count("written") + count("already")}
        unit={`/ ${today.length}`}
        note={
          tab === null ? (
            "Chưa cấu hình Google Sheet"
          ) : failed ? (
            <span className="text-destructive">
              {failed} lỗi{pending ? `, ${pending} đang ghi` : ""}
            </span>
          ) : pending ? (
            `${pending} đang ghi vào tab ${tab}`
          ) : (
            `Tab ${tab}`
          )
        }
      />
      <Stat
        label="Lượt gần nhất"
        value={latest ? clock(latest.markedAt) : "—"}
        note={latest?.name ?? "Chưa có ai"}
      />
    </div>
  );
}

/** A figure with its note; without a value it is still loading and shows skeletons of the same size. */
function Stat({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value?: string | number;
  unit?: string;
  note?: ReactNode;
}) {
  return (
    <Panel className="space-y-2 p-4" aria-busy={value === undefined}>
      <h2 className="text-xs text-muted-foreground">{label}</h2>
      {value === undefined ? (
        <>
          <Skeleton className="h-8 w-20 md:h-9" />
          <Skeleton className="h-4 w-3/4" />
        </>
      ) : (
        <>
          <p className="text-2xl font-semibold tracking-tight tabular-nums md:text-3xl">
            {value}
            {unit && (
              <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{note}</p>
        </>
      )}
    </Panel>
  );
}

type Absent = { studentId: string; name: string };

function Roster({ today, absent }: { today: Row[] | undefined; absent: Absent[] | undefined }) {
  const [view, setView] = useState<"present" | "absent">("present");
  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Hôm nay"
        description={view === "present" ? "Mới nhất ở trên cùng." : "Xếp theo tên."}
        action={
          <Segmented
            label="Danh sách hôm nay"
            options={[
              { id: "present", label: "Có mặt", count: today?.length },
              { id: "absent", label: "Chưa đến", count: absent?.length },
            ]}
            value={view}
            onChange={setView}
          />
        }
      />
      <div className="relative min-h-72 flex-1">
        <div className="inset-0 overflow-auto p-4 pt-2 xl:absolute">
          {(view === "present" ? today : absent) === undefined ? (
            <SkeletonRows className="pt-2" />
          ) : view === "present" ? (
            today?.length ? (
              <TodayTable rows={today} />
            ) : (
              <EmptyState
                title="Chưa có ai điểm danh"
                description="Người được nhận diện sẽ xuất hiện ở đây."
              />
            )
          ) : absent?.length ? (
            <AbsentTable rows={absent} />
          ) : (
            <EmptyState
              title="Đã đủ mọi người"
              description="Mọi người có Face ID đều đã điểm danh."
            />
          )}
        </div>
      </div>
    </Panel>
  );
}

function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  );
}

function AbsentTable({ rows }: { rows: Absent[] }) {
  return (
    <Table aria-label="Chưa điểm danh">
      <TableHeader>
        <TableRow>
          <TableHead>Họ tên</TableHead>
          <TableHead className="text-right">MSSV</TableHead>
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

function TodayTable({ rows }: { rows: Row[] }) {
  const { role } = useStaff();
  const retry = useMutation(api.attendance.retrySheet);
  return (
    <Table aria-label="Có mặt hôm nay">
      <TableHeader>
        <TableRow>
          <TableHead>Họ tên</TableHead>
          <TableHead className="hidden sm:table-cell">MSSV</TableHead>
          <TableHead className="text-right">Giờ</TableHead>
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
                "duration-500 animate-in fade-in slide-in-from-top-2 motion-reduce:animate-none",
            )}
          >
            <TableCell className="min-w-36 font-medium whitespace-normal">
              {row.name}
              {row.sheet.status === "failed" && (
                <span className="mt-0.5 block text-xs font-normal text-destructive">
                  {row.sheet.error}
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
                    aria-label={`Ghi lại ${row.studentId}`}
                    title="Ghi lại vào Google Sheet"
                    onClick={() => retry({ id: row.id as Id<"attendance"> })}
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

function SheetBadge({ sheet }: { sheet: Row["sheet"] }) {
  switch (sheet.status) {
    case "pending":
      return (
        <Badge variant="secondary" title={sheet.lastError}>
          {sheet.attempts ? `Đang thử lại (${sheet.attempts})` : "Đang ghi"}
        </Badge>
      );
    case "written":
      return <Badge variant="outline">Đã ghi {sheet.cell}</Badge>;
    case "already":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          Đã có {sheet.cell}
        </Badge>
      );
    case "failed":
      return <Badge variant="destructive">Chưa ghi</Badge>;
  }
}
