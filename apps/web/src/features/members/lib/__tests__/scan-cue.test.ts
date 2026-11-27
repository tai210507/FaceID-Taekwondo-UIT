import { expect, test } from "vite-plus/test";

import type { Face, Point } from "@/lib/face/types";

import {
  facePose,
  POSE_FRAMES,
  scanCue,
  scanHint,
  type FacePose,
  type ScanPose,
} from "../scan-guidance";

const frame = { width: 640, height: 480 };

// A centred 200 px face whose nose sits `dx`, `dy` px away from where it is face-on, rolled by `roll` rad.
const face = (dx = 0, dy = 0, roll = 0): Face => {
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const p = (x: number, y: number): Point => [320 + x * cos - y * sin, 200 + x * sin + y * cos];
  return {
    box: { x: 220, y: 140, width: 200, height: 200 },
    landmarks: [p(-40, 0), p(40, 0), p(dx, 40 + dy), p(-30, 80), p(30, 80)],
    score: 0.95,
  };
};

const base = facePose(face(), frame);

// The cue once the same face has been held for a full averaging window.
const cue = (faces: Face[], pose: ScanPose, from: FacePose | null = base) =>
  scanCue(
    scanHint(faces, frame),
    faces.length === 1 ? Array<FacePose>(POSE_FRAMES).fill(facePose(faces[0]!, frame)) : [],
    pose,
    from
  );

test("face-on is held only when the nose is between the eyes", () => {
  expect(cue([face()], "straight", null)).toBe("hold");
  expect(cue([face(30)], "straight", null)).toBe("turn");
});

test("each turn is reached only in its own direction", () => {
  const turned = { left: face(-25), right: face(25), up: face(0, -10), down: face(0, 10) };

  for (const [pose, f] of Object.entries(turned)) {
    for (const target of ["left", "right", "up", "down"] as const) {
      expect(cue([f], target) === "hold").toBe(target === pose);
    }
  }
});

test("a nod passes for up and down, but face-on jitter does not", () => {
  // The test face's eye-to-mouth span is 80 px, so 5 px of nose travel is 0.06 of pitch and 1.5 px is under 0.02.
  expect(cue([face(0, -5)], "up")).toBe("hold");
  expect(cue([face(0, 5)], "down")).toBe("hold");
  expect(cue([face(0, -1.5)], "up")).toBe("turn");
  expect(cue([face(0, 1.5)], "down")).toBe("turn");
});

test("a tilt does not count while the head is turned, but allows natural yaw and head roll", () => {
  // 15 px of nose travel is about 0.19 eye widths, a clear turn; 10 px (0.125) is slight natural drift.
  expect(cue([face(15, -10)], "up")).toBe("face_camera");
  expect(cue([face(-15, 10)], "down")).toBe("face_camera");
  expect(cue([face(10, -10)], "up")).toBe("hold");
  expect(cue([face(-10, 10)], "down")).toBe("hold");
  // A 12° head roll while facing the camera must not trigger face_camera.
  const roll = (12 * Math.PI) / 180;
  expect(cue([face(0, -10, roll)], "up")).toBe("hold");
  expect(cue([face(0, 10, -roll)], "down")).toBe("hold");
});

test("facing straight while tilting is accepted even when the straight sample was slightly off-centre", () => {
  // Any pose accepted as "straight" must still allow a centred head to tilt up or down.
  const slightlyTurned = face(9, 0);
  expect(cue([slightlyTurned], "straight", null)).toBe("hold");
  const offBase = facePose(slightlyTurned, frame);
  expect(cue([face(0, -10)], "up", offBase)).toBe("hold");
  expect(cue([face(0, 10)], "down", offBase)).toBe("hold");
});

test("position problems come before the angle", () => {
  expect(cue([], "left")).toBe("no_face");
});

test("one frame at the angle is not enough to judge it", () => {
  expect(scanCue("ready", [facePose(face(0, 10), frame)], "down", base)).toBe("turn");
});
