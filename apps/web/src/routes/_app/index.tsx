import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { Id } from "@tku-face-id/backend/convex/_generated/dataModel";
import { clubDate, sheetHeaderDate } from "@tku-face-id/backend/convex/lib/clubDate";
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
import { useMutation, useQuery } from "convex/react";
import { Play, RotateCw, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ArrivalChart, clock } from "@/components/arrival-chart";
import { CameraView, type FaceOverlay } from "@/components/camera-view";
import { Panel, PanelHeader } from "@/components/panel";
import { FaceIndex } from "@/face/match";
import { initialTracker, releaseRequest, trackFrame } from "@/face/tracker";
import { useFaceSession } from "@/face/use-face-session";
import { useDeviceSettings } from "@/lib/device-settings";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/")({ component: AttendancePage });

const RETRY_AFTER_MS = 20_000;

function useClubDate() {
  const [date, setDate] = useState(clubDate);
  useEffect(() => {
    const timer = setInterval(() => setDate(clubDate()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return date;
}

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
      enrolled
        ?.filter((m) => !present.has(m.studentId))
        .sort((a, b) => a.name.localeCompare(b.name, "vi")),
    [enrolled, present],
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
        <Button
          size="lg"
          variant={active ? "outline" : "default"}
          disabled={!active && (noMembers || !index)}
          onClick={() => setActive((a) => !a)}
        >
          {active ? <Square className="size-4" /> : <Play className="size-4" />}
          {active ? "Dừng điểm danh" : "Bắt đầu điểm danh"}
        </Button>
      </header>

      <Summary
        enrolled={enrolled?.length}
        today={today}
        tab={sheet === undefined ? undefined : (sheet?.tab ?? null)}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <PanelHeader
            title="Camera"
            description={
              session.status.state === "live"
                ? `Đang nhận diện, ${settings.aiFps} khung/giây`
                : "Camera đang tắt"
            }
            action={
              session.status.state === "live" && (
                <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <span className="size-1.5 animate-pulse bg-current" aria-hidden />
                  Trực tiếp
                </span>
              )
            }
          />
          <div className="p-4">
            <CameraView
              videoRef={session.videoRef}
              status={session.status}
              overlays={session.overlays}
              frameSize={session.frameSize}
              idleText={
                noMembers
                  ? "Chưa có Face ID. Hãy đăng ký khuôn mặt ở trang Người tập."
                  : "Bấm Bắt đầu điểm danh để mở camera."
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
        <div className="p-4">{today && <ArrivalChart arrivals={today} />}</div>
      </Panel>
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
  const presentCount = today?.length;
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Stat
        label="Có mặt"
        value={presentCount ?? "…"}
        unit={enrolled === undefined ? undefined : `/ ${enrolled}`}
        note={
          enrolled
            ? `${Math.round(((presentCount ?? 0) / enrolled) * 100)}% người có Face ID`
            : "Chưa có ai đăng ký Face ID"
        }
      />
      <Stat
        label="Chưa đến"
        value={
          enrolled === undefined || presentCount === undefined
            ? "…"
            : Math.max(0, enrolled - presentCount)
        }
        note="Người có Face ID"
      />
      <Stat
        label="Đã ghi Google Sheet"
        value={today ? count("written") + count("already") : "…"}
        unit={today && `/ ${today.length}`}
        note={
          tab === null ? (
            "Chưa cấu hình Google Sheet"
          ) : failed ? (
            <span className="text-destructive">
              {failed} lỗi{pending ? `, ${pending} đang ghi` : ""}
            </span>
          ) : pending ? (
            `${pending} đang ghi vào tab ${tab ?? "…"}`
          ) : (
            `Tab ${tab ?? "…"}`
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

function Stat({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value: string | number;
  unit?: string;
  note: ReactNode;
}) {
  return (
    <Panel className="space-y-2 p-4">
      <h2 className="text-xs text-muted-foreground">{label}</h2>
      <p className="text-2xl font-semibold tracking-tight tabular-nums md:text-3xl">
        {value}
        {unit && <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>}
      </p>
      <p className="truncate text-xs text-muted-foreground">{note}</p>
    </Panel>
  );
}

type Absent = { studentId: string; name: string };

const ROSTER_TABS = [
  { id: "present", label: "Có mặt" },
  { id: "absent", label: "Chưa đến" },
] as const;

function Roster({ today, absent }: { today: Row[] | undefined; absent: Absent[] | undefined }) {
  const [view, setView] = useState<(typeof ROSTER_TABS)[number]["id"]>("present");
  const counts = { present: today?.length, absent: absent?.length };
  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Hôm nay"
        description={view === "present" ? "Mới nhất ở trên cùng." : "Xếp theo tên."}
        action={
          <div className="flex border" role="group" aria-label="Danh sách hôm nay">
            {ROSTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={view === tab.id}
                onClick={() => setView(tab.id)}
                className="h-7 px-2.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring aria-pressed:bg-muted aria-pressed:text-foreground"
              >
                {tab.label} <span className="tabular-nums">{counts[tab.id] ?? "…"}</span>
              </button>
            ))}
          </div>
        }
      />
      <div className="relative min-h-72 flex-1">
        <div className="inset-0 overflow-auto p-4 pt-2 xl:absolute">
          {view === "present" ? (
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
              title={absent ? "Đã đủ mọi người" : "Đang tải..."}
              description={absent ? "Mọi người có Face ID đều đã điểm danh." : undefined}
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
          <TableRow key={row.id}>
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
