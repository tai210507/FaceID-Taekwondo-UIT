import { describe, expect, test } from "vite-plus/test";

import { FaceIndex, normalize } from "./match";

const axis = (i: number, tilt = 0) => {
  const v = Array.from({ length: 128 }, () => 0);
  v[i] = 1;
  v[127] = tilt;
  return v;
};

describe("FaceIndex", () => {
  const index = new FaceIndex([
    { studentId: "A1", name: "An", embeddings: [axis(0), axis(1)] },
    { studentId: "B2", name: "Binh", embeddings: [axis(2)] },
  ]);

  test("matches the person whose best sample is closest", () => {
    expect(index.match(Float32Array.from(axis(1, 0.2)))).toMatchObject({
      studentId: "A1",
      name: "An",
    });
  });

  test("rejects a face below the threshold", () => {
    expect(index.match(Float32Array.from(axis(5)))).toBeNull();
  });

  test("rejects a face that does not lead the runner-up by the margin", () => {
    const between = axis(0);
    between[2] = 1;
    expect(index.match(Float32Array.from(between), 0.5, 0.05)).toBeNull();
  });

  test("ignores malformed stored samples", () => {
    const broken = new FaceIndex([
      { studentId: "C3", name: "Chi", embeddings: [[1, 2, 3], axis(4).map(() => NaN)] },
    ]);
    expect(broken.size).toBe(0);
  });
});

test("normalize rejects wrong-length, non-finite, and zero vectors", () => {
  expect(normalize([1, 2])).toBeNull();
  expect(normalize(axis(0).map((v, i) => (i === 3 ? Infinity : v)))).toBeNull();
  expect(normalize(Array.from({ length: 128 }, () => 0))).toBeNull();
});
