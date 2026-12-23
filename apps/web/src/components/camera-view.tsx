import { cn } from "@workspace/ui/lib/utils";
import { Camera, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import type { CameraStatus } from "@/lib/face/use-face-camera";
import type { FaceSession } from "@/lib/face/use-face-session";
import { isMessageKey, T } from "@/lib/i18n";

const TONES = { match: "#22c55e", unknown: "#ef4444", neutral: "#38bdf8" } as const;

/**
 * Mirrored live video with face boxes drawn in frame coordinates. The overlay canvas has the captured frame's
 * size and the same object-contain fit as the video, so boxes land on the faces at any element size.
 */
export function CameraView({
  session: { videoRef, status, overlays, frameSize },
  idle,
}: {
  session: FaceSession;
  /** Fills the view while the camera is off, such as a readiness check. */
  idle?: ReactNode;
}) {
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const t = useTranslations("general");

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas || !frameSize) return;
    if (canvas.width !== frameSize.width) canvas.width = frameSize.width;
    if (canvas.height !== frameSize.height) canvas.height = frameSize.height;

    const context = canvas.getContext("2d")!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 2;
    context.font = "600 14px system-ui, sans-serif";
    for (const { face, label, tone } of overlays) {
      const { x, y, width, height } = face.box;
      context.strokeStyle = context.fillStyle = TONES[tone];
      context.strokeRect(x, y, width, height);
      const textWidth = context.measureText(label).width + 10;
      context.fillRect(x - 1, Math.max(0, y - 22), textWidth, 22);
      context.fillStyle = "#fff";
      context.fillText(label, x + 4, Math.max(16, y - 6));
    }
  }, [overlays, frameSize]);

  const live = status.state === "live";
  let cover: ReactNode = null;

  if (status.state === "off" && idle) {
    cover = <div className="absolute inset-0 overflow-auto">{idle}</div>;
  } else if (status.state !== "live") cover = <StatusMessage status={status} />;

  return (
    <div
      className={cn(
        "aspect-video w-full",
        status.state === "off" ? "before:bg-muted/40" : "before:bg-black"
      )}
      data-frame
      aria-label="Camera"
    >
      <video
        ref={videoRef}
        muted
        playsInline
        className={cn("size-full -scale-x-100 object-contain", !live && "invisible")}
      />
      <canvas
        ref={overlayRef}
        className={cn("absolute inset-0 size-full object-contain", !live && "hidden")}
      />
      {/* The canvas labels are pixels; this list gives screen readers the same faces. */}
      <ul aria-label={t("camera.faces_in_view")} aria-live="polite" className="sr-only">
        {overlays.map(({ label }, i) => (
          <li key={i}>{label}</li>
        ))}
      </ul>
      {cover}
    </div>
  );
}

type IdleStatus = Exclude<CameraStatus, { state: "live" }>;

const STATUS_ICON: Record<IdleStatus["state"], ReactNode> = {
  off: <Camera className="size-8" />,
  starting: <LoaderCircle className="size-8 animate-spin" />,
  error: <TriangleAlert className="size-8 text-amber-400" />,
};

/** What covers the video while it is not live: an icon, and for a start or a failure, a sentence. */
function StatusMessage({ status }: { status: IdleStatus }) {
  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm",
        status.state === "off" ? "text-muted-foreground" : "text-white/80"
      )}
    >
      {STATUS_ICON[status.state]}
      <p role="status">
        <CameraStatusText status={status} />
      </p>
    </div>
  );
}

export function CameraStatusText({ status }: { status: IdleStatus }) {
  if (status.state === "starting") return <T k="camera.opening" />;
  if (status.state === "off") return null;
  // Known camera failures arrive as message keys; anything else is the browser's own text.
  return isMessageKey(status.message) ? <T k={status.message} /> : status.message;
}
