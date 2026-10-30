import { useCallback, useEffect, useRef, useState } from "react";

import { createFaceEngine, type FaceEngine } from "./engine";
import type { Frame } from "./types";
import { YUNET_INPUT } from "./yunet";

let engine: Promise<FaceEngine> | null = null;

/** Loads both ONNX models once per page; a failed load is retried on the next call. */
export function loadFaceEngine(): Promise<FaceEngine> {
  engine ??= (async () => {
    const fetchModel = async (file: string) => {
      const response = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
      if (!response.ok)
        throw new Error(`Không tải được model AI ${file} (HTTP ${response.status}).`);
      return new Uint8Array(await response.arrayBuffer());
    };
    const [yunet, sface] = await Promise.all([
      fetchModel("face_detection_yunet_2023mar.onnx"),
      fetchModel("face_recognition_sface_2021dec.onnx"),
    ]);
    return createFaceEngine({ yunet, sface });
  })().catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

export type CameraStatus =
  | { state: "off" }
  | { state: "starting" }
  | { state: "live" }
  | { state: "error"; message: string };

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError")
    return "Chưa được cấp quyền dùng camera. Cho phép camera rồi thử lại.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Không tìm thấy camera đã chọn. Kiểm tra trong Cài đặt.";
  if (name === "NotReadableError") return "Camera đang được ứng dụng khác sử dụng.";
  return error instanceof Error ? error.message : String(error);
}

/**
 * Owns the webcam stream while `active`. Frames are mirrored, like the legacy app, because stored
 * embeddings (including imported ones) were computed from mirrored frames, and scaled to fit YuNet's input.
 */
export function useFaceCamera(cameraId: string | null, active: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<CameraStatus>({ state: "off" });

  useEffect(() => {
    if (!active) return setStatus({ state: "off" });
    let stream: MediaStream | null = null;
    let cancelled = false;
    setStatus({ state: "starting" });
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          deviceId: cameraId ? { exact: cameraId } : undefined,
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      })
      .then(async (media) => {
        stream = media;
        if (cancelled) return media.getTracks().forEach((t) => t.stop());
        const video = videoRef.current!;
        video.srcObject = media;
        await video.play();
        if (!cancelled) setStatus({ state: "live" });
      })
      .catch((error) => !cancelled && setStatus({ state: "error", message: cameraError(error) }));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [active, cameraId]);

  const captureFrame = useCallback((): Frame | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return null;
    const scale = Math.min(1, YUNET_INPUT / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    const canvas = (canvasRef.current ??= document.createElement("canvas"));
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.setTransform(-1, 0, 0, 1, width, 0);
    context.drawImage(video, 0, 0, width, height);
    return context.getImageData(0, 0, width, height);
  }, []);

  return { videoRef, status, captureFrame };
}

/** Runs `step` on a fixed cadence while active, never overlapping two inferences. */
export function useFrameLoop(active: boolean, fps: number, step: () => Promise<void>) {
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const period = 1000 / fps;
    const tick = async () => {
      const started = performance.now();
      try {
        await stepRef.current();
      } finally {
        if (!stopped) timer = setTimeout(tick, Math.max(0, period - (performance.now() - started)));
      }
    };
    timer = setTimeout(tick, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, fps]);
}
