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
      if (!response.ok) {
        console.error(`Failed to load model ${file} (HTTP ${response.status})`);
        throw new Error("camera.model_load_failed");
      }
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
  if (name === "NotAllowedError") return "camera.permission_denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "camera.not_found";
  if (name === "NotReadableError") return "camera.in_use";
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
  // Bumped to open the camera again after it was unplugged or failed to start.
  const [attempt, setAttempt] = useState(0);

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
        // Fires when the camera is unplugged or the OS takes it back, never for this hook's own stop().
        media.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (!cancelled) setStatus({ state: "error", message: "camera.disconnected" });
        });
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
  }, [active, cameraId, attempt]);

  // A camera plugged back in, or a new one, gets another try without staff reloading the page.
  const failed = active && status.state === "error";
  useEffect(() => {
    if (!failed) return;
    const retry = () => setAttempt((n) => n + 1);
    navigator.mediaDevices.addEventListener("devicechange", retry);
    return () => navigator.mediaDevices.removeEventListener("devicechange", retry);
  }, [failed]);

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
