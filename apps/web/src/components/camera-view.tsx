import { cn } from "@tku-face-id/ui/lib/utils";
import { Camera, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";

import type { CameraStatus } from "@/face/use-face-camera";
import type { Face } from "@/face/types";

export type FaceOverlay = { face: Face; label: string; tone: "match" | "unknown" | "neutral" };

const TONES = { match: "#22c55e", unknown: "#ef4444", neutral: "#38bdf8" } as const;

/**
 * Mirrored live video with face boxes drawn in frame coordinates. The overlay canvas has the captured frame's
 * size and the same object-contain fit as the video, so boxes land on the faces at any element size.
 */
export function CameraView({
  videoRef,
  status,
  overlays,
  frameSize,
  idleText,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  overlays: FaceOverlay[];
  frameSize: { width: number; height: number } | null;
  idleText: string;
}) {
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas || !frameSize) return;
    canvas.width = frameSize.width;
    canvas.height = frameSize.height;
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
  return (
    <div
      className="relative aspect-4/3 w-full overflow-hidden rounded-lg border bg-black"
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
      <ul aria-label="Khuôn mặt đang thấy" aria-live="polite" className="sr-only">
        {overlays.map(({ label }, i) => (
          <li key={i}>{label}</li>
        ))}
      </ul>
      {!live && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/80">
          {status.state === "starting" ? (
            <LoaderCircle className="size-8 animate-spin" />
          ) : status.state === "error" ? (
            <TriangleAlert className="size-8 text-amber-400" />
          ) : (
            <Camera className="size-8" />
          )}
          <p role="status">
            {status.state === "starting"
              ? "Đang mở camera..."
              : status.state === "error"
                ? status.message
                : idleText}
          </p>
        </div>
      )}
    </div>
  );
}
