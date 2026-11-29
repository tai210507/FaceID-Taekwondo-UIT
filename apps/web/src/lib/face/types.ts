export type Point = readonly [x: number, y: number];

/** One detected face in frame pixel coordinates, in YuNet's landmark order. */
export interface Face {
  box: { x: number; y: number; width: number; height: number };
  landmarks: readonly [
    rightEye: Point,
    leftEye: Point,
    nose: Point,
    rightMouth: Point,
    leftMouth: Point,
  ];
  score: number;
}

/** A 128-float SFace feature vector. */
export type Embedding = Float32Array;

/** The subset of the DOM's ImageData the pipeline reads: RGBA, row-major. */
export interface Frame {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export const EMBEDDING_SIZE = 128;

/** A detected face with the label and colour the camera view draws around it. */
export type FaceOverlay = { face: Face; label: string; tone: "match" | "unknown" | "neutral" };
