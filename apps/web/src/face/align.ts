import type { Face, Frame } from "./types";

export const ALIGNED_SIZE = 112;

// SFace's canonical landmark positions in the 112x112 crop (objdetect/src/face_recognize.cpp).
const REFERENCE = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
] as const;

/** Least-squares similarity transform (rotation, uniform scale, translation) from landmarks to REFERENCE, as a 2x3 row-major matrix. */
export function similarityTransform(face: Face): number[] {
  const n = REFERENCE.length;
  let sx = 0,
    sy = 0,
    dx = 0,
    dy = 0;
  for (let i = 0; i < n; i++) {
    sx += face.landmarks[i]![0];
    sy += face.landmarks[i]![1];
    dx += REFERENCE[i]![0];
    dy += REFERENCE[i]![1];
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;
  let dot = 0,
    cross = 0,
    norm = 0;
  for (let i = 0; i < n; i++) {
    const px = face.landmarks[i]![0] - sx,
      py = face.landmarks[i]![1] - sy;
    const qx = REFERENCE[i]![0] - dx,
      qy = REFERENCE[i]![1] - dy;
    dot += px * qx + py * qy;
    cross += px * qy - py * qx;
    norm += px * px + py * py;
  }
  const a = dot / norm,
    b = cross / norm;
  return [a, -b, dx - (a * sx - b * sy), b, a, dy - (b * sx + a * sy)];
}

/**
 * cv::warpAffine(INTER_LINEAR, BORDER_CONSTANT 0) of the frame into the 112x112 aligned crop, returned as
 * packed RGB. Reproduces OpenCV's fixed-point coordinate rounding (AB_BITS=10, INTER_BITS=5) so crops match
 * the legacy app's alignCrop to within a gray level.
 */
export function alignCrop(frame: Frame, face: Face): Uint8Array {
  const [a, b, c, d, e, f] = similarityTransform(face);
  const det = a! * e! - b! * d!;
  const m = [e! / det, -b! / det, 0, -d! / det, a! / det, 0];
  m[2] = -(m[0]! * c! + m[1]! * f!);
  m[5] = -(m[3]! * c! + m[4]! * f!);

  const AB_SCALE = 1024,
    TAB = 32,
    ROUND = AB_SCALE / TAB / 2;
  const out = new Uint8Array(ALIGNED_SIZE * ALIGNED_SIZE * 3);
  const sample = (x: number, y: number, ch: number) =>
    x >= 0 && y >= 0 && x < frame.width && y < frame.height
      ? frame.data[(y * frame.width + x) * 4 + ch]!
      : 0;
  for (let y = 0; y < ALIGNED_SIZE; y++) {
    const x0 = Math.round((m[1]! * y + m[2]!) * AB_SCALE) + ROUND;
    const y0 = Math.round((m[4]! * y + m[5]!) * AB_SCALE) + ROUND;
    for (let x = 0; x < ALIGNED_SIZE; x++) {
      const X = (x0 + Math.round(m[0]! * x * AB_SCALE)) >> 5;
      const Y = (y0 + Math.round(m[3]! * x * AB_SCALE)) >> 5;
      const ix = X >> 5,
        iy = Y >> 5;
      const fx = (X & (TAB - 1)) / TAB,
        fy = (Y & (TAB - 1)) / TAB;
      const w00 = Math.round((1 - fx) * (1 - fy) * 32768),
        w01 = Math.round(fx * (1 - fy) * 32768);
      const w10 = Math.round((1 - fx) * fy * 32768),
        w11 = 32768 - w00 - w01 - w10;
      for (let ch = 0; ch < 3; ch++) {
        const v =
          sample(ix, iy, ch) * w00 +
          sample(ix + 1, iy, ch) * w01 +
          sample(ix, iy + 1, ch) * w10 +
          sample(ix + 1, iy + 1, ch) * w11;
        out[(y * ALIGNED_SIZE + x) * 3 + ch] = Math.min(255, Math.max(0, (v + 16384) >> 15));
      }
    }
  }
  return out;
}

/** RGB planar float32 tensor data for SFace (blobFromImage with swapRB=true on a BGR crop). */
export function sfaceInput(crop: Uint8Array): Float32Array {
  const plane = ALIGNED_SIZE * ALIGNED_SIZE;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    out[i] = crop[i * 3]!;
    out[plane + i] = crop[i * 3 + 1]!;
    out[2 * plane + i] = crop[i * 3 + 2]!;
  }
  return out;
}
