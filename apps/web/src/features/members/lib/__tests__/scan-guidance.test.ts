import { expect, test } from "vite-plus/test";

import type { Face } from "@/lib/face/types";

import { scanHint } from "../scan-guidance";

const frame = { width: 640, height: 480 };

const face = (x: number, y: number, width: number, height = width): Face => ({
  box: { x, y, width, height },
  landmarks: [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  score: 0.9,
});

test("asks for exactly one face", () => {
  expect(scanHint([], frame)).toBe("no_face");
  expect(scanHint([face(100, 100, 200), face(300, 100, 200)], frame)).toBe("many_faces");
});

test("asks the member to fix their distance", () => {
  expect(scanHint([face(300, 220, 60)], frame)).toBe("closer");
  expect(scanHint([face(50, 0, 500)], frame)).toBe("farther");
});

test("asks the member to move into the middle", () => {
  expect(scanHint([face(0, 140, 200)], frame)).toBe("center");
});

test("is ready for a centred face of a usable size", () => {
  expect(scanHint([face(220, 140, 200)], frame)).toBe("ready");
});
