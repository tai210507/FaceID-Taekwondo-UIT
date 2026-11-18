import { expect, test } from "vite-plus/test";

import type { Face, Point } from "@/lib/face/types";

import { facePose, scanCue } from "../scan-guidance";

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

const base = facePose(face());

test("face-on is held only when the nose is between the eyes", () => {
  expect(scanCue([face()], frame, "straight", null)).toBe("hold");
  expect(scanCue([face(30)], frame, "straight", null)).toBe("turn");
});

test("each turn is reached only in its own direction", () => {
  const turned = { left: face(-25), right: face(25), up: face(0, -10), down: face(0, 10) };

  for (const [pose, f] of Object.entries(turned)) {
    for (const target of ["left", "right", "up", "down"] as const) {
      expect(scanCue([f], frame, target, base)).toBe(target === pose ? "hold" : "turn");
    }
  }
});

test("position problems come before the angle", () => {
  expect(scanCue([], frame, "left", base)).toBe("no_face");
});
