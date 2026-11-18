import type { Face } from "@/lib/face/types";

/** The angles a scan captures, in order, one sample each. */
export const SCAN_POSES = ["straight", "left", "right", "up", "down"] as const;

export type ScanPose = (typeof SCAN_POSES)[number];

export type ScanHint = "no_face" | "many_faces" | "closer" | "farther" | "center" | "ready";

// Fractions of the frame width, of the box's longer side: a turned head narrows the box but keeps its height.
const MIN_SIZE = 0.2;
const MAX_SIZE = 0.65;
const MAX_OFFSET = 0.18;

/** What the person in front of the camera should change before a sample is taken, or "ready". */
export function scanHint(
  faces: readonly Face[],
  frame: { width: number; height: number }
): ScanHint {
  if (faces.length === 0) return "no_face";
  if (faces.length > 1) return "many_faces";

  const { x, y, width, height } = faces[0]!.box;
  const size = Math.max(width, height) / frame.width;

  if (size < MIN_SIZE) return "closer";
  if (size > MAX_SIZE) return "farther";

  const dx = (x + width / 2) / frame.width - 0.5;
  const dy = (y + height / 2) / frame.height - 0.5;

  if (Math.abs(dx) > MAX_OFFSET || Math.abs(dy) > MAX_OFFSET) return "center";

  return "ready";
}

/** Head angle from the landmarks: the nose's offset from the eye line, in eye widths and eye-to-mouth spans. */
export type FacePose = { yaw: number; pitch: number };

export function facePose({ landmarks: [rightEye, leftEye, nose, rightMouth, leftMouth] }: Face) {
  const eyeX = (rightEye[0] + leftEye[0]) / 2;
  const eyeY = (rightEye[1] + leftEye[1]) / 2;
  const mouthY = (rightMouth[1] + leftMouth[1]) / 2;
  const eyeWidth = Math.hypot(leftEye[0] - rightEye[0], leftEye[1] - rightEye[1]);

  return { yaw: (nose[0] - eyeX) / eyeWidth, pitch: (nose[1] - eyeY) / (mouthY - eyeY) };
}

// Tuned for a slight turn (about 15 degrees). Turns are measured from the member's own face-on sample, since
// faces and cameras differ in where the nose sits at rest.
const STRAIGHT_YAW = 0.2;
const TURN_YAW = 0.2;
// Pitch is uneven: tilting up moves the ratio sooner than tilting down, so up needs the larger step.
const TILT_UP = 0.065;
const TILT_DOWN = 0.045;

export type ScanCue = Exclude<ScanHint, "ready"> | "turn" | "hold";

/**
 * What to tell the member for this frame: fix their position, keep turning toward `pose`, or hold still because
 * the angle is right. `base` is the face-on sample's pose, required for every pose after "straight".
 */
export function scanCue(
  faces: readonly Face[],
  frame: { width: number; height: number },
  pose: ScanPose,
  base: FacePose | null
): ScanCue {
  const hint = scanHint(faces, frame);
  if (hint !== "ready") return hint;

  const { yaw, pitch } = facePose(faces[0]!);
  if (pose === "straight" || !base) return Math.abs(yaw) < STRAIGHT_YAW ? "hold" : "turn";

  // Frames are mirrored, so a turn to the member's left moves the nose toward the frame's left.
  const reached: Record<Exclude<ScanPose, "straight">, boolean> = {
    left: yaw - base.yaw < -TURN_YAW,
    right: yaw - base.yaw > TURN_YAW,
    up: pitch - base.pitch < -TILT_UP,
    down: pitch - base.pitch > TILT_DOWN,
  };

  return reached[pose] ? "hold" : "turn";
}
