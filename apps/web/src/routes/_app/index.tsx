import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { Id } from "@tku-face-id/backend/convex/_generated/dataModel";
import { clubDate, sheetHeaderDate } from "@tku-face-id/backend/convex/lib/clubDate";
import { Badge } from "@tku-face-id/ui/components/badge";
import { Button } from "@tku-face-id/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@tku-face-id/ui/components/card";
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
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { CameraView, type FaceOverlay } from "@/components/camera-view";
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
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Buổi tập {sheetHeaderDate(date)}</p>
          <h1 className="text-2xl font-bold tracking-tight">Điểm danh</h1>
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
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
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
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Face ID đã đăng ký" value={enrolled?.length ?? "…"} />
            <Stat label="Có mặt hôm nay" value={today?.length ?? "…"} />
            <Stat
              label="Google Sheet"
              value={sheet === undefined ? "…" : (sheet?.tab ?? "Chưa cấu hình")}
            />
          </div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Có mặt hôm nay</CardTitle>
          </CardHeader>
          <CardContent>{today?.length ? <TodayTable rows={today} /> : <NoOneYet />}</CardContent>
        </Card>
      </div>
    </div>
  );
}

const nameOf = (members: { studentId: string; name: string }[] | undefined, studentId: string) =>
  members?.find((m) => m.studentId === studentId)?.name ?? studentId;

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate text-xl font-semibold">{value}</p>
    </div>
  );
}

function NoOneYet() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Chưa có ai điểm danh</EmptyTitle>
        <EmptyDescription>Người được nhận diện sẽ xuất hiện ở đây.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type Row = NonNullable<ReturnType<typeof useQuery<typeof api.attendance.byDate>>>[number];

function TodayTable({ rows }: { rows: Row[] }) {
  const { role } = useStaff();
  const retry = useMutation(api.attendance.retrySheet);
  return (
    <Table aria-label="Có mặt hôm nay">
      <TableHeader>
        <TableRow>
          <TableHead>Họ tên</TableHead>
          <TableHead>MSSV</TableHead>
          <TableHead>Giờ</TableHead>
          <TableHead>Google Sheet</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">{row.name}</TableCell>
            <TableCell>{row.studentId}</TableCell>
            <TableCell>
              {new Date(row.markedAt).toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </TableCell>
            <TableCell>
              <SheetBadge sheet={row.sheet} />
              {row.sheet.status === "failed" && role === "manager" && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Ghi lại ${row.studentId}`}
                  onClick={() => retry({ id: row.id as Id<"attendance"> })}
                >
                  <RotateCw className="size-3" />
                </Button>
              )}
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
      return <Badge>Đã ghi {sheet.cell}</Badge>;
    case "already":
      return <Badge variant="outline">Đã có {sheet.cell}</Badge>;
    case "failed":
      return (
        <>
          <Badge variant="destructive">Chưa ghi</Badge>
          <p className="mt-1 max-w-56 text-xs whitespace-normal text-muted-foreground">
            {sheet.error}
          </p>
        </>
      );
  }
}
