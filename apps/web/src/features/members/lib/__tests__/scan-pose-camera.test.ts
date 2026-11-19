import { expect, test } from "vite-plus/test";

import type { Face, Point } from "@/lib/face/types";

import {
  facePose,
  meanPose,
  POSE_FRAMES,
  scanCue,
  scanHint,
  type FacePose,
} from "../scan-guidance";

const frame = { width: 640, height: 480 };
const focal = 0.75 * frame.width;

// An average face's five landmarks in mm around the nose tip: x right, y down, z toward the camera.
const MODEL = [
  [-32, -35, -30],
  [32, -35, -30],
  [0, 0, 0],
  [-25, 32, -20],
  [25, 32, -20],
] as const;

// Seeded, so a failing run replays.
const noise = (seed: number) => {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
};

type View = { dx?: number; dy?: number; pitch?: number; depth?: number; jitter?: () => number };

// The face `depth` mm away, its centre `dx`, `dy` frame fractions off centre, the head pitched `pitch` rad (down is
// +), each landmark jittered by `jitter` px.
const viewed = ({ dx = 0, dy = 0, pitch = 0, depth = 450, jitter = () => 0 }: View): Face => {
  const shiftX = (dx * frame.width * depth) / focal;
  const shiftY = (dy * frame.height * depth) / focal;

  const landmarks = MODEL.map(([x, y, z]): Point => {
    const camY = shiftY + y * Math.cos(pitch) + z * Math.sin(pitch);
    const camZ = depth - (-y * Math.sin(pitch) + z * Math.cos(pitch));
    return [
      frame.width / 2 + (focal * (shiftX + x)) / camZ + jitter(),
      frame.height / 2 + (focal * camY) / camZ + jitter(),
    ];
  });

  const xs = landmarks.map(([x]) => x);
  const ys = landmarks.map(([, y]) => y);
  const width = (Math.max(...xs) - Math.min(...xs)) * 2.2;
  const centreX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const centreY = (Math.max(...ys) + Math.min(...ys)) / 2;

  return {
    box: { x: centreX - width / 2, y: centreY - width / 2, width, height: width },
    landmarks: [landmarks[0]!, landmarks[1]!, landmarks[2]!, landmarks[3]!, landmarks[4]!],
    score: 0.95,
  };
};

const held = (view: View, target: "left" | "right" | "up" | "down", base: FacePose) => {
  const f = viewed(view);
  return scanCue(scanHint([f], frame), Array(POSE_FRAMES).fill(facePose(f, frame)), target, base);
};

const base = facePose(viewed({}), frame);
const edges = [
  { dx: 0, dy: -0.15 },
  { dx: 0, dy: 0.15 },
  { dx: -0.15, dy: 0 },
  { dx: 0.15, dy: 0 },
];
const nod = (10 * Math.PI) / 180;

test("a face-on head held anywhere in the frame reaches no turn", () => {
  for (const edge of edges) {
    for (const target of ["left", "right", "up", "down"] as const) {
      expect(held(edge, target, base)).not.toBe("hold");
    }
  }
});

test("a 10° nod reaches up or down anywhere in the frame and at any distance", () => {
  for (const view of [...edges, { depth: 380 }, { depth: 470 }]) {
    expect(held({ ...view, pitch: nod }, "down", base)).toBe("hold");
    expect(held({ ...view, pitch: -nod }, "up", base)).toBe("hold");
  }
});

// Runs the scan's frame loop: a sample is taken after `HOLD_FRAMES` holds in a row.
const takes = (frames: Face[], target: "up" | "down", base: FacePose) => {
  const HOLD_FRAMES = 2;
  let recent: FacePose[] = [];
  let holds = 0;

  for (const f of frames) {
    recent = [...recent, facePose(f, frame)].slice(-POSE_FRAMES);
    holds = scanCue(scanHint([f], frame), recent, target, base) === "hold" ? holds + 1 : 0;
    if (holds >= HOLD_FRAMES) return true;
  }

  return false;
};

test("landmark jitter neither fakes a nod nor blocks a real one", () => {
  // 1.5 px of jitter on a face 470 mm away, where the eyes are 65 px apart.
  for (let seed = 1; seed <= 100; seed++) {
    const jitter = noise(seed);
    const at = (pitch: number) => viewed({ pitch, depth: 470, jitter: () => 1.5 * jitter() });
    const frames = (pitch: number, count: number) => Array.from({ length: count }, () => at(pitch));
    const start = meanPose(frames(0, POSE_FRAMES).map((f) => facePose(f, frame)));

    expect(takes(frames(0, 80), "up", start)).toBe(false);
    expect(takes(frames(0, 80), "down", start)).toBe(false);
    expect(takes(frames(nod, 20), "down", start)).toBe(true);
    expect(takes(frames(-nod, 20), "up", start)).toBe(true);
  }
});
