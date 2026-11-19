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

// A centred 200 px face whose nose sits `dx`, `dy` px away from where it is face-on.
const face = (dx = 0, dy = 0): Face => {
  const p = (x: number, y: number): Point => [x, y];
  return {
    box: { x: 220, y: 140, width: 200, height: 200 },
    landmarks: [p(280, 200), p(360, 200), p(320 + dx, 240 + dy), p(290, 280), p(350, 280)],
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

test("a tilt does not count while the head is turned", () => {
  // 15 px of nose travel is about 0.19 eye widths, a slight turn.
  expect(cue([face(15, -10)], "up")).toBe("face_camera");
  expect(cue([face(-15, 10)], "down")).toBe("face_camera");
  expect(cue([face(5, -10)], "up")).toBe("hold");
});

test("position problems come before the angle", () => {
  expect(cue([], "left")).toBe("no_face");
});

test("one frame at the angle is not enough to judge it", () => {
  expect(scanCue("ready", [facePose(face(0, 10), frame)], "down", base)).toBe("turn");
});
