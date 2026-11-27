import type { Face } from "@/lib/face/types";

/** The angles a scan captures, in order, one sample each. */
export const SCAN_POSES = ["straight", "left", "right", "up", "down"] as const;

export type ScanPose = (typeof SCAN_POSES)[number];

export type ScanHint = "no_face" | "many_faces" | "closer" | "farther" | "center" | "ready";

// Fractions of the frame width, of the box's longer side: a turned head narrows the box but keeps its height.
const MIN_SIZE = 0.2;
const MAX_SIZE = 0.65;
const MAX_OFFSET = 0.22;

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

// A webcam spans about 70° across, so its focal length is about 0.75 frame widths.
const FOCAL = 0.75;
// How far each ratio moves per radian of head turn. Pitch uses a small position correction because YuNet's
// 2D landmark pitch shifts much less with frame height than a rigid 3D model, so a larger term erases real down nods.
const YAW_PER_RAD = 0.5;
const PITCH_PER_RAD = 0.05;

/**
 * Head angle relative to the camera, so the same head reads the same anywhere in the frame. An off-centre face is
 * seen from the side or from below, which shifts the ratios just as turning the head by that angle would.
 */
export function facePose(
  { box, landmarks: [rightEye, leftEye, nose, rightMouth, leftMouth] }: Face,
  frame: { width: number; height: number }
): FacePose {
  const eyeX = (rightEye[0] + leftEye[0]) / 2;
  const eyeY = (rightEye[1] + leftEye[1]) / 2;
  const mouthX = (rightMouth[0] + leftMouth[0]) / 2;
  const mouthY = (rightMouth[1] + leftMouth[1]) / 2;
  const ex = leftEye[0] - rightEye[0];
  const ey = leftEye[1] - rightEye[1];
  const eyeWidth = Math.hypot(ex, ey);

  // Project onto the eye-line basis so natural head roll does not leak into yaw or pitch.
  const ux = ex / eyeWidth;
  const uy = ey / eyeWidth;
  const noseX = (nose[0] - eyeX) * ux + (nose[1] - eyeY) * uy;
  const noseY = -(nose[0] - eyeX) * uy + (nose[1] - eyeY) * ux;
  const mouthSpan = -(mouthX - eyeX) * uy + (mouthY - eyeY) * ux;

  const focal = FOCAL * frame.width;
  const sideways = Math.atan((box.x + box.width / 2 - frame.width / 2) / focal);
  const below = Math.atan((box.y + box.height / 2 - frame.height / 2) / focal);

  return {
    yaw: noseX / eyeWidth - YAW_PER_RAD * sideways,
    pitch: noseY / mouthSpan - PITCH_PER_RAD * below,
  };
}

// One frame's landmarks jitter by about as much as a small nod, so angles are judged on the mean of this many.
export const POSE_FRAMES = 12;

/** The average pose of the given frames. */
export function meanPose(poses: readonly FacePose[]): FacePose {
  const sum = poses.reduce((a, p) => ({ yaw: a.yaw + p.yaw, pitch: a.pitch + p.pitch }), {
    yaw: 0,
    pitch: 0,
  });
  return { yaw: sum.yaw / poses.length, pitch: sum.pitch / poses.length };
}

// Keep STRAIGHT_YAW <= TILT_MAX_YAW so a head facing straight at the camera never trips face_camera during tilts.
const STRAIGHT_YAW = 0.12;
const TURN_YAW = 0.15;
const TILT_UP = 0.035;
const TILT_DOWN = 0.03;
const TILT_MAX_YAW = TURN_YAW;

export type ScanCue = Exclude<ScanHint, "ready"> | "turn" | "hold" | "face_camera";

/**
 * What to tell the member for this frame: fix their position, keep turning toward `pose`, or hold still because
 * the angle is right. `recent` holds the poses of the latest in-place frames, this one last. `base` is the face-on
 * sample's pose, required for every pose after "straight".
 */
export function scanCue(
  hint: ScanHint,
  recent: readonly FacePose[],
  pose: ScanPose,
  base: FacePose | null
): ScanCue {
  if (hint !== "ready") return hint;
  if (recent.length < POSE_FRAMES) return "turn";

  const { yaw, pitch } = meanPose(recent.slice(-POSE_FRAMES));
  if (pose === "straight" || !base) return Math.abs(yaw) < STRAIGHT_YAW ? "hold" : "turn";

  const tilting = pose === "up" || pose === "down";
  if (tilting && Math.abs(yaw - base.yaw) > TILT_MAX_YAW) return "face_camera";

  // Frames are mirrored, so a turn to the member's left moves the nose toward the frame's left.
  const reached: Record<Exclude<ScanPose, "straight">, boolean> = {
    left: yaw - base.yaw < -TURN_YAW,
    right: yaw - base.yaw > TURN_YAW,
    up: pitch - base.pitch < -TILT_UP,
    down: pitch - base.pitch > TILT_DOWN,
  };

  return reached[pose] ? "hold" : "turn";
}
