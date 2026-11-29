import { useEffect, useRef, useState } from "react";

import { createFaceWorker, type FaceWorker } from "./face-worker";
import type { Face, FaceOverlay, Frame } from "./types";
import { useFaceCamera, useFrameLoop, type CameraStatus } from "./use-face-camera";

type FrameSize = Pick<Frame, "width" | "height">;

export type FrameHandler = (args: {
  frame: FrameSize;
  faces: Face[];
  embed: FaceWorker["embed"];
  captureSnapshot: () => string | null;
}) => Promise<FaceOverlay[]>;

type InferenceStatus =
  | { kind: "loading" }
  | { kind: "ready"; worker: FaceWorker }
  | { kind: "failed"; message: string };

function inferenceFailure(error: unknown): InferenceStatus {
  return { kind: "failed", message: error instanceof Error ? error.message : String(error) };
}

/**
 * Camera + model + detection loop shared by registration and attendance. Each tick captures a mirrored frame,
 * detects faces, and lets `onFrame` decide what the faces mean and how to label them.
 */
export function useFaceSession({
  active,
  cameraId,
  fps,
  onFrame,
}: {
  active: boolean;
  cameraId: string | null;
  fps: number;
  onFrame: FrameHandler;
}) {
  const camera = useFaceCamera(cameraId, active);
  const workerRef = useRef<FaceWorker | null>(null);
  const [inference, setInference] = useState<InferenceStatus>({ kind: "loading" });
  const [overlays, setOverlays] = useState<FaceOverlay[]>([]);
  const [frameSize, setFrameSize] = useState<FrameSize | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const workerActive = active && camera.status.state !== "error";
  useEffect(() => {
    setInference({ kind: "loading" });
    if (!workerActive) return;

    let worker: FaceWorker | undefined;
    const load = async () => {
      try {
        worker = createFaceWorker();
        workerRef.current = worker;
        await worker.load();
        if (workerRef.current === worker) setInference({ kind: "ready", worker });
      } catch (error) {
        if (worker && workerRef.current !== worker) return;
        worker?.stop();
        workerRef.current = null;
        setInference(inferenceFailure(error));
      }
    };
    void load();

    return () => {
      workerRef.current = null;
      worker?.stop();
    };
  }, [workerActive, cameraId]);

  useEffect(() => {
    if (!active) setOverlays([]);
  }, [active]);

  const worker = inference.kind === "ready" ? inference.worker : null;
  const running = active && camera.status.state === "live" && worker !== null;
  useFrameLoop(running, fps, async () => {
    if (!running || !worker || workerRef.current !== worker) return;

    try {
      const frame = camera.captureFrame();
      if (!frame) return;

      const faces = await worker.detect(frame);
      if (workerRef.current !== worker) return;

      const size = { width: frame.width, height: frame.height };
      const next = await onFrameRef.current({
        frame: size,
        faces,
        embed: worker.embed,
        captureSnapshot: camera.captureSnapshot,
      });
      if (workerRef.current !== worker) return;

      setFrameSize((s) => (s?.width === size.width && s.height === size.height ? s : size));
      setOverlays(next);
    } catch (error) {
      if (workerRef.current !== worker) return;
      workerRef.current = null;
      worker.stop();
      setInference(inferenceFailure(error));
    }
  });

  let status: CameraStatus = camera.status;
  if (!active) status = { state: "off" };
  else if (workerActive && inference.kind === "failed") {
    status = { state: "error", message: inference.message };
  } else if (camera.status.state === "live" && !worker) {
    status = { state: "starting" };
  }

  return { videoRef: camera.videoRef, status, overlays, frameSize, running };
}

export type FaceSession = ReturnType<typeof useFaceSession>;
