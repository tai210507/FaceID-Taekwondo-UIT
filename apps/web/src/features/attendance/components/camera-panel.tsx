import { Link } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { CircleAlert, CircleCheck, Play, Square } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { useEnrolledMembers } from "@/services/members/hooks";
import { useCurrentSheet } from "@/services/sheets/hooks";
import { useAutoMark } from "@/features/attendance/lib/use-auto-mark";
import { CameraView } from "@/components/camera-view";
import { Panel, PanelHeader } from "@/components/panel";
import { FaceIndex } from "@/lib/face/match";
import type { FaceOverlay } from "@/lib/face/types";
import { useFaceSession } from "@/lib/face/use-face-session";
import { useArrivalTimes } from "@/services/attendance/hooks";
import { useDeviceSettings } from "@/lib/device-settings";
import { T } from "@/lib/i18n";

/** The attendance camera: recognizes enrolled faces in view and marks them present. `paused` frees the camera. */
export function CameraPanel({ paused = false }: { paused?: boolean }) {
  const t = useTranslations("general");
  const [settings] = useDeviceSettings();
  const [active, setActive] = useState(false);
  const enrolled = useEnrolledMembers();
  const presentAt = useArrivalTimes();
  const index = useMemo(() => enrolled && new FaceIndex(enrolled), [enrolled]);
  const markSeen = useAutoMark(enrolled, settings.framesRequired);

  const session = useFaceSession({
    active: active && !paused,
    cameraId: settings.cameraId,
    fps: settings.aiFps,
    onFrame: async ({ frame, faces, engine }) => {
      const overlays: FaceOverlay[] = [];
      const seen = new Set<string>();
      for (const face of faces) {
        const match = index?.match(
          await engine.embed(frame, face),
          settings.threshold,
          settings.margin
        );
        if (!match) {
          overlays.push({ face, label: t("attendance_page.unknown_face"), tone: "unknown" });
          continue;
        }
        seen.add(match.studentId);
        const done = presentAt.has(match.studentId);
        overlays.push({
          face,
          label: `${match.studentId} · ${done ? "OK" : match.score.toFixed(2)}`,
          tone: "match",
        });
      }
      markSeen(seen);
      return overlays;
    },
  });

  const live = session.status.state === "live";

  return (
    <Panel>
      <PanelHeader
        title="Camera"
        description={
          live ? (
            <T k="attendance_page.recognizing" values={{ fps: settings.aiFps }} />
          ) : (
            <T k="attendance_page.camera_off" />
          )
        }
        action={
          active && (
            <div className="flex items-center gap-3">
              {live && (
                <span className="flex items-center gap-1.5 text-xs text-brand">
                  <span
                    className="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none"
                    aria-hidden
                  />
                  <T k="attendance_page.live" />
                </span>
              )}
              <Button variant="outline" onClick={() => setActive(false)}>
                <Square data-icon="inline-start" />
                <T k="attendance_page.stop" />
              </Button>
            </div>
          )
        }
      />

      <div className="p-4">
        <CameraView
          session={session}
          idle={
            <Readiness
              enrolled={enrolled?.length}
              cameraChosen={settings.cameraId !== null}
              canStart={Boolean(enrolled?.length)}
              onStart={() => setActive(true)}
            />
          }
        />
      </div>
    </Panel>
  );
}

type Fix = { to: "/members" | "/settings"; text: ReactNode };

/** One thing attendance depends on. A check whose query has not answered yet is loading. */
type Check = { state: "loading" } | { state: "ok" | "attention"; label: ReactNode; fix?: Fix };

function membersCheck(enrolled: number | undefined): Check {
  if (enrolled === undefined) return { state: "loading" };

  if (enrolled === 0) {
    return {
      state: "attention",
      label: <T k="no_face_ids" />,
      fix: { to: "/members", text: <T k="attendance_page.register" /> },
    };
  }

  return { state: "ok", label: <T k="attendance_page.faces_ready" values={{ n: enrolled }} /> };
}

function cameraCheck(cameraChosen: boolean): Check {
  return {
    state: "ok",
    label: (
      <T k={cameraChosen ? "attendance_page.camera_chosen" : "attendance_page.camera_default"} />
    ),
    fix: { to: "/settings", text: <T k="attendance_page.change" /> },
  };
}

function sheetCheck(tab: string | null | undefined): Check {
  if (tab === undefined) return { state: "loading" };

  if (!tab) {
    return {
      state: "attention",
      label: <T k="attendance_page.no_sheet" />,
      fix: { to: "/settings", text: <T k="attendance_page.set_up" /> },
    };
  }

  return { state: "ok", label: <T k="attendance_page.sheet_target" values={{ tab }} /> };
}

/** What the camera panel shows before a session: the three things attendance depends on, then the start button. */
function Readiness({
  enrolled,
  cameraChosen,
  canStart,
  onStart,
}: {
  enrolled: number | undefined;
  cameraChosen: boolean;
  canStart: boolean;
  onStart: () => void;
}) {
  const sheet = useCurrentSheet();

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-5 p-6">
      <ul className="w-full max-w-sm space-y-2.5 text-sm">
        <CheckRow check={membersCheck(enrolled)} />
        <CheckRow check={cameraCheck(cameraChosen)} />
        <CheckRow check={sheetCheck(sheet && sheet.tab)} />
      </ul>
      <Button size="lg" className="w-full max-w-sm" disabled={!canStart} onClick={onStart}>
        <Play />
        <T k="attendance_page.start" />
      </Button>
    </div>
  );
}

function CheckRow({ check }: { check: Check }) {
  const t = useTranslations("general");

  if (check.state === "loading") {
    return (
      <li className="flex h-5 items-center gap-2.5">
        <Skeleton className="size-4 shrink-0" />
        <Skeleton className="h-4 w-48" />
        <span className="sr-only">
          <T k="checking" />
        </span>
      </li>
    );
  }

  return (
    <li className="flex h-5 items-center gap-2.5">
      {check.state === "ok" ? (
        <CircleCheck
          className="size-4 shrink-0 text-brand"
          aria-label={t("attendance_page.ready")}
        />
      ) : (
        <CircleAlert
          className="size-4 shrink-0 text-amber-500"
          aria-label={t("attendance_page.needs_attention")}
        />
      )}
      <span className="min-w-0 flex-1">{check.label}</span>
      {check.fix && (
        <Link
          to={check.fix.to}
          className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {check.fix.text}
        </Link>
      )}
    </li>
  );
}
