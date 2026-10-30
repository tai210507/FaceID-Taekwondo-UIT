import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, test } from "vite-plus/test";

import { createFaceEngine } from "../engine";
import { cosine } from "../match";
import type { Face, Frame } from "../types";

// Reference data comes from make_reference.py (OpenCV, the legacy pipeline). It is generated, not committed,
// because the fixtures are photos of real people. Point FACE_PARITY_DIR elsewhere to use another set.
const root = resolve(import.meta.dirname, "../../../../..");
const dir = process.env.FACE_PARITY_DIR ?? join(root, ".verify/parity");
const models = join(root, "apps/web/public/models");

type Reference = {
  cases: {
    name: string;
    width: number;
    height: number;
    faces: { face: number[]; embedding: number[] }[];
  }[];
};

const toFrame = (rgb: Buffer, width: number, height: number): Frame => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgb[i * 3]!;
    data[i * 4 + 1] = rgb[i * 3 + 1]!;
    data[i * 4 + 2] = rgb[i * 3 + 2]!;
    data[i * 4 + 3] = 255;
  }
  return { data, width, height };
};

const iou = (a: Face["box"], b: number[]) => {
  const w = Math.min(a.x + a.width, b[0]! + b[2]!) - Math.max(a.x, b[0]!);
  const h = Math.min(a.y + a.height, b[1]! + b[3]!) - Math.max(a.y, b[1]!);
  const inter = Math.max(0, w) * Math.max(0, h);
  return inter / (a.width * a.height + b[2]! * b[3]! - inter);
};

describe.skipIf(!existsSync(join(dir, "reference.json")))(
  "TS face pipeline matches OpenCV (legacy app)",
  async () => {
    const reference: Reference = JSON.parse(readFileSync(join(dir, "reference.json"), "utf8"));
    const engine = await createFaceEngine({
      yunet: readFileSync(join(models, "face_detection_yunet_2023mar.onnx")),
      sface: readFileSync(join(models, "face_recognition_sface_2021dec.onnx")),
    });

    test.each(reference.cases)("$name", async ({ name, width, height, faces: expected }) => {
      const frame = toFrame(readFileSync(join(dir, `${name}.rgb`)), width, height);
      const faces = await engine.detect(frame);
      expect(faces.length, "same number of faces as OpenCV").toBe(expected.length);
      for (const [i, face] of faces.entries()) {
        const ref = expected[i]!;
        expect(iou(face.box, ref.face), "box IoU").toBeGreaterThan(0.95);
        face.landmarks.forEach(([x, y], n) => {
          expect(
            Math.hypot(x - ref.face[4 + 2 * n]!, y - ref.face[5 + 2 * n]!),
            `landmark ${n} px error`,
          ).toBeLessThan(1.5);
        });
        const embedding = await engine.embed(frame, face);
        expect(cosine(embedding, ref.embedding), "embedding cosine vs OpenCV").toBeGreaterThan(
          0.99,
        );
      }
    });
  },
);
