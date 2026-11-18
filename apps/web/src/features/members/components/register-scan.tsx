import { cn } from "@workspace/ui/lib/utils";
import { LoaderCircle, TriangleAlert } from "lucide-react";

import { CameraStatusText } from "@/components/camera-view";
import type { FaceSession } from "@/lib/face/use-face-session";

import type { ScanPose } from "../lib/scan-guidance";

export type ScanOutcome = "scanning" | "saving" | "success" | "failure";

type Direction = Exclude<ScanPose, "straight">;

// SVG angles (0 is to the right, y grows down). The video is mirrored, so "left" is the screen's left too.
const ARCS: { direction: Direction; angle: number }[] = [
  { direction: "up", angle: -90 },
  { direction: "right", angle: 0 },
  { direction: "down", angle: 90 },
  { direction: "left", angle: 180 },
];
const RADIUS = 40;
const HALF_SPAN = 36;

const point = (degrees: number) => {
  const rad = (degrees * Math.PI) / 180;
  return `${50 + RADIUS * Math.cos(rad)} ${50 + RADIUS * Math.sin(rad)}`;
};
const arcPath = (angle: number) =>
  `M ${point(angle - HALF_SPAN)} A ${RADIUS} ${RADIUS} 0 0 1 ${point(angle + HALF_SPAN)}`;

const DRAW =
  "[stroke-dasharray:1] motion-safe:animate-[scan-draw_500ms_cubic-bezier(0.23,1,0.32,1)_both]";

// Muted until captured. The angle being asked for is a brighter white, and turns primary while it is held.
function angleClass(
  angle: ScanPose,
  pose: ScanPose | null,
  captured: ReadonlySet<ScanPose>,
  holding: boolean
) {
  if (captured.has(angle) || (angle === pose && holding)) return "stroke-primary";
  if (angle === pose) return "stroke-white/70";

  return "stroke-white/25";
}

/**
 * The enrolment camera: live video inside a ring of five angles. The four outer arcs are the turns and the thin
 * inner circle is face-on; each lights up once captured. Once the scan ends, the last frame blurs behind a
 * drawn check or cross.
 */
export function RegisterScan({
  session: { videoRef, status },
  pose,
  captured,
  holding,
  outcome,
  snapshot,
}: {
  session: Pick<FaceSession, "videoRef" | "status">;
  /** The angle asked for now, or null once every angle is captured. */
  pose: ScanPose | null;
  captured: ReadonlySet<ScanPose>;
  /** The face is at the asked-for angle and the sample is about to be taken. */
  holding: boolean;
  outcome: ScanOutcome;
  /** The last captured frame, already mirrored, shown once the camera stops. */
  snapshot: string | null;
}) {
  const scanning = outcome === "scanning";
  const ended = outcome === "success" || outcome === "failure";

  return (
    <div className="relative mx-auto aspect-square w-full max-w-80 overflow-hidden rounded-[2rem] bg-zinc-900">
      <video
        ref={videoRef}
        muted
        playsInline
        className={cn(
          "size-full -scale-x-100 object-cover",
          (!scanning || status.state !== "live") && "invisible"
        )}
      />
      {snapshot && !scanning && (
        <img
          src={snapshot}
          alt=""
          className={cn(
            "absolute inset-0 size-full object-cover transition-[filter,scale] duration-500 ease-out motion-reduce:transition-none",
            ended && "scale-105 blur-md starting:scale-100 starting:blur-none"
          )}
        />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(circle_closest-side,transparent_74%,rgb(0_0_0/0.4)_75%)]" />

      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={cn(
          "absolute inset-0 size-full",
          outcome === "failure" && "motion-safe:animate-[scan-shake_320ms_ease-out_550ms]"
        )}
      >
        <g
          fill="none"
          strokeLinecap="round"
          className={cn(
            "transition-opacity duration-200 ease-out",
            ended && "opacity-0",
            outcome === "saving" && "motion-safe:animate-pulse"
          )}
        >
          <circle
            cx="50"
            cy="50"
            r="35"
            strokeWidth="1"
            className={cn(
              "transition-[stroke] duration-300 ease-out",
              outcome === "saving"
                ? "stroke-primary"
                : angleClass("straight", pose, captured, holding)
            )}
          />
          {ARCS.map(({ direction, angle }) => (
            <path
              key={direction}
              d={arcPath(angle)}
              strokeWidth="3.5"
              className={cn(
                "transition-[stroke] duration-300 ease-out",
                outcome === "saving"
                  ? "stroke-primary"
                  : angleClass(direction, pose, captured, holding)
              )}
            />
          ))}
        </g>

        {outcome === "success" && (
          <g className="stroke-primary" fill="none" strokeWidth="3" strokeLinecap="round">
            <circle
              cx="50"
              cy="50"
              r="24"
              pathLength="1"
              transform="rotate(-90 50 50)"
              className={DRAW}
            />
            <path
              d="M39 51 l7.5 7.5 L62 42"
              pathLength="1"
              strokeLinejoin="round"
              className={cn(DRAW, "[animation-delay:250ms]")}
            />
          </g>
        )}
        {outcome === "failure" && (
          <g className="stroke-red-400" fill="none" strokeWidth="3" strokeLinecap="round">
            <circle
              cx="50"
              cy="50"
              r="24"
              pathLength="1"
              transform="rotate(-90 50 50)"
              className={DRAW}
            />
            <path
              d="M41 41 L59 59"
              pathLength="1"
              className={cn(DRAW, "[animation-delay:250ms]")}
            />
            <path
              d="M59 41 L41 59"
              pathLength="1"
              className={cn(DRAW, "[animation-delay:350ms]")}
            />
          </g>
        )}
      </svg>

      {scanning && status.state !== "live" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-sm text-white/80">
          {status.state === "error" ? (
            <TriangleAlert className="size-8 text-amber-400" />
          ) : (
            <LoaderCircle className="size-8 animate-spin" />
          )}
          <p role="status">
            <CameraStatusText status={status} />
          </p>
        </div>
      )}
    </div>
  );
}
