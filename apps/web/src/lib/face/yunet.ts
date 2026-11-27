import type { Face, Frame, Point } from "./types";

// Ports OpenCV's FaceDetectorYN (objdetect/src/face_detect.cpp) for face_detection_yunet_2023mar.
// The ONNX export has a fixed 640x640 input, so frames are zero-padded to it the way OpenCV pads to a
// multiple of 32. Thresholds match the legacy app's FaceDetectorYN.create(..., 0.9, 0.3, 5000).
export const YUNET_INPUT = 640;
export const SCORE_THRESHOLD = 0.75;
export const NMS_THRESHOLD = 0.3;
const TOP_K = 5000;
const STRIDES = [8, 16, 32] as const;

/** BGR planar float32 tensor data of the frame, zero-padded to 640x640. */
export function yunetInput(frame: Frame): Float32Array {
  if (frame.width > YUNET_INPUT || frame.height > YUNET_INPUT) {
    throw new Error(
      `frame ${frame.width}x${frame.height} exceeds ${YUNET_INPUT}px; downscale before detecting`
    );
  }
  const plane = YUNET_INPUT * YUNET_INPUT;
  const out = new Float32Array(3 * plane);
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const src = (y * frame.width + x) * 4;
      const dst = y * YUNET_INPUT + x;
      out[dst] = frame.data[src + 2]!;
      out[plane + dst] = frame.data[src + 1]!;
      out[2 * plane + dst] = frame.data[src]!;
    }
  }
  return out;
}

export type YunetOutputs = Record<
  `${"cls" | "obj" | "bbox" | "kps"}_${(typeof STRIDES)[number]}`,
  Float32Array
>;

export function decodeYunet(outputs: YunetOutputs): Face[] {
  const candidates: Face[] = [];
  for (const stride of STRIDES) {
    const cols = YUNET_INPUT / stride;
    const cls = outputs[`cls_${stride}`];
    const obj = outputs[`obj_${stride}`];
    const bbox = outputs[`bbox_${stride}`];
    const kps = outputs[`kps_${stride}`];
    for (let idx = 0; idx < cls.length; idx++) {
      const score = Math.sqrt(clamp01(cls[idx]!) * clamp01(obj[idx]!));
      if (score < SCORE_THRESHOLD) continue;
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cx = (c + bbox[idx * 4]!) * stride;
      const cy = (r + bbox[idx * 4 + 1]!) * stride;
      const width = Math.exp(bbox[idx * 4 + 2]!) * stride;
      const height = Math.exp(bbox[idx * 4 + 3]!) * stride;
      const point = (n: number): Point => [
        (kps[idx * 10 + 2 * n]! + c) * stride,
        (kps[idx * 10 + 2 * n + 1]! + r) * stride,
      ];
      candidates.push({
        box: { x: cx - width / 2, y: cy - height / 2, width, height },
        landmarks: [point(0), point(1), point(2), point(3), point(4)],
        score,
      });
    }
  }
  return nms(candidates);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// cv::dnn::NMSBoxes over the integer-truncated Rect2i boxes OpenCV builds before suppression.
function nms(faces: Face[]): Face[] {
  const order = faces
    .map((face, index) => ({ face, index }))
    .filter(({ face }) => face.score > SCORE_THRESHOLD)
    .sort((a, b) => b.face.score - a.face.score || a.index - b.index)
    .slice(0, TOP_K)
    .map(({ face }) => face);
  const kept: Face[] = [];
  for (const face of order) {
    if (kept.every((k) => iou(intRect(k), intRect(face)) <= NMS_THRESHOLD)) kept.push(face);
  }
  return kept;
}

type Rect = { x: number; y: number; w: number; h: number };
const intRect = ({ box }: Face): Rect => ({
  x: Math.trunc(box.x),
  y: Math.trunc(box.y),
  w: Math.trunc(box.width),
  h: Math.trunc(box.height),
});

function iou(a: Rect, b: Rect) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const inter = w > 0 && h > 0 ? w * h : 0;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}
